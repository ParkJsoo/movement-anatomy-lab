import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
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
const { optimizeMovement } = await load('src/authoring/sweep');
const { reshape } = await load('src/authoring/shape');
const { relieve } = await load('src/authoring/residual');
const { coordinate } = await load('src/authoring/group');
const { optimize } = await load('src/authoring/sequence');
const { balance, sampleDepths } = await load('src/authoring/balance');
const { refine, validateVolume } = await load('src/authoring/resolve');
const { training, initialGrid } = await load('src/authoring/fit');
const { exercises, batchOptions } = await load('src/authoring/rig');
const { selected, reviewHtml } = batchOptions(isMainThread ? process.argv.slice(2) : [workerData]);
const models = {}, atlas = [], reports = [];
for (const name of ['anatomy/body.glb','anatomy/body-extra.glb']) {
  const bytes = referenceFile(join(root,'public'),name,files[name]);
  models[name] = files[name];
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'');
  scene.traverse(m=>{ if (m.isMesh && include(m)) atlas.push(m); });
}

if (!isMainThread) {
  const [exercise]=selected;
  console.time(exercise);
  const {current,links} = exercises[exercise];
  const initial = audit(exercise,atlas);
  const rawStats = summary(initial);
  console.log(exercise,'Checking local corrections for',rawStats.newFlags.length,'new flags');
  const local = refine(initial,current,atlas);
  console.log(exercise,'Sampling penetration and checking neighbouring surfaces');
  sampleDepths(local,atlas);
  const balanced = balance(local,atlas);
  console.log(exercise,'Optimizing peak penetration over the movement');
  const interval = optimize(balanced,atlas);
  console.log(exercise,'Checking simultaneous adjustments with neighbouring muscles');
  const coordinated = coordinate(interval,atlas);
  console.log(exercise,'Checking residual penetration including fixed neighbours');
  const relieved = relieve(coordinated,atlas);
  console.log(exercise,'Optimizing shared contact surfaces');
  const shaped = reshape(relieved,atlas);
  console.log(exercise,'Optimizing and checking movement-wide muscle peaks');
  const report = optimizeMovement(shaped,atlas);
  console.log(exercise,'Maximum estimated muscle penetration',report.maxima);
  console.log(exercise,'Accepted three-surface groups',report.shapes.length);
  console.log(exercise,'Adjusted residual pairs',report.residual.filter(s=>s.extra.length).length);
  console.log(exercise,'Accepted groups',report.groups.length,'skipped',report.skipped);
  console.log(exercise,'Accepted interval adjustments',report.steps.length);
  console.log(exercise,'Adjusted muscle pairs',report.pairs.length,'rejected',report.rejected.length);
  const stats = summary(report);
  const validation = {
    before:validateVolume(exercise,atlas),
    raw:validateVolume(exercise,atlas,initial.radii),
    local:validateVolume(exercise,atlas,local.radii,local.patches),
    balanced:validateVolume(exercise,atlas,balanced.radii,balanced.patches),
    after:validateVolume(exercise,atlas,report.radii,report.patches),
  };
  console.timeEnd(exercise);
  parentPort.postMessage(JSON.stringify({training,initialGrid,depths,limits,links,current,rawStats,
    stats,validation,...report}));
} else {
  await batch();
}

function calculate(exercise) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:exercise});
    let result;
    worker.once('message',data=>{result=data;});
    worker.once('error',reject);
    worker.once('exit',code=>{
      if (code || !result) reject(Error('Incomplete calculation for '+exercise));
      else resolve(result);
    });
  });
}

async function batch() {
  const base = join(root,'../../.local');
  mkdirSync(base,{recursive:true});
  const dir = mkdtempSync(join(base,'autofit-'));
  console.log(dir);
  // Limit simultaneous atlas copies. Keep the user's selection order.
  for (let i=0;i<selected.length;i+=2) {
    const results=await Promise.all(selected.slice(i,i+2).map(calculate));
    for (const result of results) {
      const {training,initialGrid,depths,limits,links,current,rawStats,stats,validation,...report}=JSON.parse(result);
      const {exercise}=report;
      const peaks=Object.fromEntries(Object.entries(validation).map(([key,v])=>[key,v.peak]));
      const {delivery}=await load('src/authoring/delivery');
      const {queue,candidate}=delivery(report,models,stats,validation.after);
      writeFileSync(join(dir,exercise+'.json'),JSON.stringify({
        models,training,initialGrid,depths,limits,links,current,rawStats,stats,validation,...report,
      }));
      writeFileSync(join(dir,exercise+'.review.json'),JSON.stringify(queue,null,2));
      if (candidate) writeFileSync(join(dir,exercise+'.candidate.json'),JSON.stringify(candidate,null,2));
      else process.exitCode=1;
      if (reviewHtml) reports.push({...report,peaks,queue,traces:report.traces.filter(t=>t.kind==='volume' ||
        [...t.before,...t.raw,...t.local,...t.balanced,...t.after].some(r=>r.value>=limits[t.kind]))});
      console.log(exercise,'maximum validation error',peaks,'new flags',stats.newFlags.length);
    }
  }
  if (reviewHtml) await review(dir);
}

async function review(dir) {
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
}
