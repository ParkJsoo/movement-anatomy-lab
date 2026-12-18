// Local authoring only. Exercise modules and atlas geometry are the same ones used by the viewer.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { AnimationMixer, Group, LoopOnce, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { runnerImport } from 'vite';

const root = import.meta.dirname;
const fps = 30;
const exercises = [['pull-up', 'pullUp'], ['scapular-pull-up', 'scapularPullUp']];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const parse = bytes => new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
const load = async name => (await runnerImport(join(root, 'src/anatomy/fullBody', name+'.ts'),
  { configFile: false })).module;

// These are model landmarks, not measured anatomical insertions.
const { teresLayout } = await load('teresMajor');
const { latLayout } = await load('latissimus');
const { count, endRow } = latLayout;
const footprint = Array.from({length:count},(_,i)=>endRow*count+i);
const muscles = {
  'latissimus-left':  { count: count*(endRow+1), pins: { FJ3262: footprint } },
  'latissimus-right': { count: count*(endRow+1), pins: { FJ3368: footprint } },
  FJ1507M: { count: teresLayout.count, pins: { FJ3279: teresLayout.origin, FJ3262: teresLayout.insertion } },
  FJ1507:  { count: teresLayout.count, pins: { FJ3384: teresLayout.origin, FJ3368: teresLayout.insertion } },
};
const guides = ['FJ3262','FJ3368','FJ3279','FJ3384','FJ3237','FJ3362'];

function describe(mesh) {
  const { geometry, name: id, userData: { label, side, area, layer, en } } = mesh;
  const points = geometry.attributes.position;
  const node = { id, label, side, area, layer, en, n: points.count, faces: Array.from(geometry.index.array) };
  if (layer === 'muscle') {
    if (muscles[id].count !== points.count) throw Error('Check landmarks for '+id);
    node.pins = muscles[id].pins;
    if (id.startsWith('latissimus-')) {
      node.layout = latLayout;
      node.colors = Array.from(geometry.attributes.color.array);
    }
    // Capture undeformed geometry before playback, even when vertex ids haven't changed.
    node.positions = Array.from(points.array);
  } else {
    // Rotate about a nearby point to keep position interpolation local.
    geometry.computeBoundingBox();
    const center = geometry.boundingBox.getCenter(new Vector3());
    node.center = center.toArray();
    node.positions = [];
    const v = new Vector3();
    for (let i=0; i<points.count; i++) node.positions.push(...v.fromBufferAttribute(points,i).sub(center).toArray());
  }
  return node;
}

async function sample(dir) {
  const { cycle } = await load('cycle');
  const atlas = ['body', 'body-extra'].map(name=>readFileSync(join(root,'public/anatomy',name+'.glb')));
  const clips = [], samples = [], progress = [], transforms = {};
  let nodes, first = 1;
  for (const [id, file] of exercises) {
    const motion = (await load(file)).default;
    const meshes = new Map();
    const include = obj => {
      if (!obj.isMesh || !(Object.hasOwn(muscles,obj.name) || guides.includes(obj.name)
          || /^갈비뼈\d+$/.test(obj.userData.label))) return;
      if (meshes.has(obj.name)) throw Error('Duplicate structure '+obj.name);
      meshes.set(obj.name,obj);
    };
    for (const bytes of atlas) (await parse(bytes)).scene.traverse(include);
    const group = new Group();
    motion.addSurfaces?.(group);
    group.traverse(include);
    // Binding installs the fitted teres major. Capture rest positions before posing.
    const rig = motion.bind([...meshes.values()]);
    const parts = [...meshes.values()].map(describe);
    if (parts.length !== Object.keys(muscles).length + guides.length + 24 ||
        [...Object.keys(muscles), ...guides].some(key=>!meshes.has(key)))
      throw Error('Incomplete shoulder set');
    nodes ??= parts;
    if (JSON.stringify(nodes) !== JSON.stringify(parts)) throw Error('Incompatible exercise geometry');
    const intervals = fps * motion.durationMs / 1000;
    if (!Number.isInteger(intervals) || intervals <= 0 || intervals%2) throw Error('Invalid clip length');
    clips.push({ id, first, intervals, offset: progress.length });
    first += intervals+1;
    const point = new Vector3();
    for (let i=0; i<=intervals; i++) {
      rig.apply(i/intervals);
      progress.push(cycle(i/intervals));
      for (const node of nodes) {
        const mesh = meshes.get(node.id);
        if (node.pins) {
          const xyz = new Float32Array(node.n*3);
          for (let j=0; j<node.n; j++)
            point.fromBufferAttribute(mesh.geometry.attributes.position,j).applyMatrix4(mesh.matrix).toArray(xyz,3*j);
          samples.push(Buffer.from(xyz.buffer));
        } else if (guides.includes(node.id)) {
          const position = point.fromArray(node.center).applyMatrix4(mesh.matrix);
          const rotation = new Quaternion().setFromRotationMatrix(mesh.matrix).normalize();
          (transforms[node.id] ??= []).push([...position.toArray(), ...rotation.toArray()]);
        }
      }
    }
    rig.dispose?.();
  }
  const binary = Buffer.concat(samples);
  const input = { version: 2, fps, clips, nodes, transforms, progress,
    atlasSha256: atlas.map(digest), samplesSha256: digest(binary) };
  input.geometrySignature = digest(JSON.stringify({ version: input.version, nodes }));
  input.signature = digest(JSON.stringify(input));
  writeFileSync(join(dir,'input.json'),JSON.stringify(input));
  writeFileSync(join(dir,'samples.bin'),binary);
  return input;
}

async function verify(dir, { nodes, clips, fps, transforms, signature }) {
  const bytes = readFileSync(join(dir,'muscles.glb'));
  const { scene, animations } = await parse(bytes);
  const report = JSON.parse(readFileSync(join(dir,'report.json'),'utf8'));
  const evaluated = new Float32Array(new Uint8Array(readFileSync(join(dir,'evaluated.bin'))).buffer);
  let cursor = 0;
  if (animations.length !== clips.length || report.signature !== signature) throw Error('Bundle mismatch');
  const point = new Vector3(), expected = new Vector3(), rotation = new Quaternion();
  for (const { id, intervals, offset } of clips) {
    const clip = animations.find(a=>a.name===id);
    if (!clip || Math.abs(clip.duration-intervals/fps)>1e-5) throw Error('Missing or truncated '+id);
    const mixer = new AnimationMixer(scene);
    const action = mixer.clipAction(clip);
    action.clampWhenFinished = true;
    action.setLoop(LoopOnce,1).play();
    let worst = 0, guideError = 0;
    for (let i=0; i<=intervals; i++) {
      mixer.setTime(i/intervals*clip.duration);
      scene.updateMatrixWorld(true);
      for (const node of nodes) {
        const mesh = scene.getObjectByName(node.id);
        if (mesh?.geometry.attributes.position.count !== node.n) throw Error('Missing geometry '+node.id);
        if (node.pins) {
          for (let j=0; j<node.n; j++) {
            mesh.getVertexPosition(j,point).applyMatrix4(mesh.matrixWorld);
            worst = Math.max(worst,point.distanceTo(expected.fromArray(evaluated,cursor))*1000);
            cursor += 3;
          }
        } else {
          const pose = transforms[node.id]?.[offset+i];
          const center = expected.fromArray(pose ?? node.center);
          if (pose) rotation.fromArray(pose,3);
          else rotation.identity();
          const radius = mesh.geometry.boundingSphere.radius + mesh.geometry.boundingSphere.center.length();
          guideError = Math.max(guideError,1000*(mesh.position.distanceTo(center)+radius*mesh.quaternion.clone()
            .normalize().angleTo(rotation)));
        }
      }
    }
    if (!(worst < 0.1 && guideError < 0.01)) throw Error('Playback mismatch '+id+' '+worst+' '+guideError);
    Object.assign(report.clips[id], { glbMaxMm: worst, guideBoundMm: guideError });
    mixer.stopAllAction();
  }
  if (cursor !== evaluated.length) throw Error('Sample count mismatch');
  report.glbSha256 = digest(bytes);
  writeFileSync(join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');
}

const [command, target, source, ...extra] = process.argv.slice(2);
if (!target || extra.length || !['build','export'].includes(command) ||
    (source === undefined ? command === 'export' : !source.endsWith('.blend')))
  throw Error('Usage: node apps/web/author-muscles.mjs build NEW_DIR [EDITED.blend] | export NEW_DIR EDITED.blend');
const out = resolve(target);
if (existsSync(out)) throw Error('Choose a new output directory');
mkdirSync(dirname(out),{recursive:true});
const temp = mkdtempSync(join(dirname(out),'.muscles-'));
try {
  const input = await sample(temp);
  const args = ['--background','--factory-startup','--disable-autoexec','--python-exit-code','1',
    '--python',resolve(root,'../../authoring/muscle_scene.py'),'--',temp,command];
  if (source) args.push(resolve(source));
  const run = spawnSync(process.env.BLENDER_BIN || 'blender',args,{stdio:'inherit'});
  if (run.error) throw run.error;
  if (run.status !== 0) throw Error('Blender authoring failed');
  await verify(temp,input);
  for (const file of ['input.json','samples.bin','evaluated.bin']) rmSync(join(temp,file));
  if (existsSync(out)) throw Error('Output directory taken');
  renameSync(temp,out);
  console.log('Verified',input.clips.map(c=>c.id).join(', '));
} finally {
  rmSync(temp,{recursive:true,force:true});
}
