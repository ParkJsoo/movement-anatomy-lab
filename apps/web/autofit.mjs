import { gzipSync } from 'node:zlib';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { build, runnerImport } from 'vite';
import files from './static-files.json' with { type:'json' };

const root = import.meta.dirname;
const load = async name=>(await runnerImport(join(root,name+'.ts'),{configFile:false,envDir:false})).module;
const { referenceFile } = await load('buildPolicy');
const { audit, include, depths, limits, summary } = await load('src/authoring/audit');
const { coordinate } = await load('src/authoring/group');
const { optimize } = await load('src/authoring/sequence');
const { balance, sampleDepths } = await load('src/authoring/balance');
const { refine, validateVolume } = await load('src/authoring/resolve');
const { training, initialGrid } = await load('src/authoring/fit');
const { probes, hangingTriceps } = await load('src/authoring/links');
const { pullRadii } = await load('src/anatomy/fullBody/pullMuscles');
const { benchRadii } = await load('src/anatomy/fullBody/benchMuscles');
const models = {}, atlas = [], reports = [];
for (const name of ['anatomy/body.glb','anatomy/body-extra.glb']) {
  const bytes = referenceFile(join(root,'public'),name,files[name]);
  models[name] = files[name];
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'');
  scene.traverse(m=>{ if (m.isMesh && include(m)) atlas.push(m); });
}
const base = join(root,'../../.local');
mkdirSync(base,{recursive:true});
const dir = mkdtempSync(join(base,'autofit-'));
console.log(dir);
for (const exercise of ['pull-up','bench-press']) {
  console.time(exercise);
  const current = exercise==='pull-up' ? pullRadii : benchRadii;
  const initial = audit(exercise,atlas);
  const rawStats = summary(initial);
  console.log('Checking local corrections for',rawStats.newFlags.length,'new flags');
  const local = refine(initial,current,atlas);
  console.log('Sampling penetration and checking neighbouring surfaces');
  sampleDepths(local,atlas);
  const balanced = balance(local,atlas);
  console.log('Optimizing peak penetration over the movement');
  const interval = optimize(balanced,atlas);
  console.log('Checking simultaneous adjustments with neighbouring muscles');
  const report = coordinate(interval,atlas);
  console.log('Accepted groups',report.groups.length,'skipped',report.skipped);
  console.log('Accepted interval adjustments',report.steps.length);
  console.log('Adjusted muscle pairs',report.pairs.length,'rejected',report.rejected.length);
  const stats = summary(report);
  const validation = {
    before:validateVolume(exercise,atlas),
    raw:validateVolume(exercise,atlas,initial.radii),
    local:validateVolume(exercise,atlas,local.radii,local.patches),
    balanced:validateVolume(exercise,atlas,balanced.radii,balanced.patches),
    after:validateVolume(exercise,atlas,report.radii,report.patches),
  };
  const peaks = Object.fromEntries(Object.entries(validation).map(([key,v])=>[key,v.peak]));
  const links = exercise==='pull-up' ? {...probes,FJ1479:[hangingTriceps,probes.FJ1479[1]]} : probes;
  writeFileSync(join(dir,exercise+'.json'),JSON.stringify({
    models,training,initialGrid,depths,limits,links,current,rawStats,stats,validation,...report,
  }));
  reports.push({...report,peaks,traces:report.traces.filter(t=>t.kind==='volume' ||
    [...t.before,...t.raw,...t.local,...t.balanced,...t.after].some(r=>r.value>=limits[t.kind]))});
  console.log('Maximum validation error',peaks,'new flags',stats.newFlags.length);
  if (validation.after.peak>=limits.volume || stats.newFlags.length) process.exitCode=1;
  console.timeEnd(exercise);
}

// Single-file offline review. Embed only the checked subset, with exact
// Float32 positions and original vertex order. Never write into public/.
const src = join(root,'src/authoring');
const bundle = await build({
  configFile:false,envDir:false,publicDir:false,logLevel:'error',
  build:{write:false,lib:{entry:join(src,'review.ts'),formats:['iife'],name:'FitReview'}},
});
const [chunk] = bundle[0].output;
const encode = array=>Buffer.from(array.buffer,array.byteOffset,array.byteLength).toString('base64');
const data = gzipSync(JSON.stringify({
  license:readFileSync(join(root,'node_modules/three/LICENSE'),'utf8'),
  reports,atlas:atlas.map(({name,userData,geometry})=>({
    name,userData,positions:encode(geometry.attributes.position.array),
    indices:encode(Uint32Array.from(geometry.index.array)),
  })),
})).toString('base64');
const html = readFileSync(join(src,'review.html'),'utf8');
writeFileSync(join(dir,'index.html'),html.replace('<!--bundle-->',()=>
  '<script type="application/octet-stream" id="data">'+data+'</script><script>'+chunk.code+'</script>'));
