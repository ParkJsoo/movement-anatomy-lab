import {
  AmbientLight, Box3, BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, SphereGeometry,
  Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cycle, phaseAt } from '../anatomy/fullBody/cycle';
import { depths, limits, summary, type Audit, type Kind, type Trace } from './audit';
import { exercises, rig, type Exercise } from './rig';

const field = (id:string)=>document.getElementById(id)!;
const button = (id:string,on:boolean)=>field(id).setAttribute('aria-pressed',String(on));
const filter = field('filter') as HTMLSelectElement, issue = field('issue') as HTMLSelectElement;
const seek = field('seek') as HTMLInputElement;
const percent = (x:number)=>(x*100).toFixed(2)+'%';
const labels:Record<Kind,string> = {
  volume:'부피 오차',gap:'부착 표지 간격',stretch:'모서리 늘어남',collapse:'삼각형 면적 감소',
  fold:'자기 교차',bone:'뼈와 교차',muscle:'근육 간 교차',
};
function format(k:Kind,x:number) {
  const distance=Math.abs(x-limits[k]);
  if (distance>0 && distance<.005) {
    const prefix=x<limits[k]?'＜':'＞';
    if (k==='gap' || k==='stretch') {
      const suffix=k==='gap'?' mm':'배';
      return (distance<.00005 ? prefix+limits[k] : x.toFixed(4))+suffix;
    }
    if (k==='volume' || k==='collapse')
      return (distance<.0000005 ? prefix+limits[k]*100 : (x*100).toFixed(4))+'%';
  }
  if (k==='volume' || k==='collapse') return percent(x);
  if (k==='stretch') return x.toFixed(2)+'배';
  if (k==='gap') return x.toFixed(2)+' mm';
  return x+'쌍';
}

type Packed = {name:string;userData:Mesh['userData'];positions:string;indices:string};
type Data = {atlas:Packed[];reports:Audit[];license:string};
function unpack(data:string) {
  return Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer;
}
async function load():Promise<Data> {
  const stream = new Blob([unpack(field('data').textContent!)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

function review({atlas,reports,license}:Data) {
  field('license').textContent=license;
  const source = atlas.map(({positions,indices,userData,name})=>{
    const geometry = new BufferGeometry();
    geometry.setAttribute('position',new BufferAttribute(new Float32Array(unpack(positions)),3));
    geometry.setIndex(new BufferAttribute(new Uint32Array(unpack(indices)),1));
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry);
    mesh.name=name;
    mesh.userData=userData;
    return mesh;
  });
  const canvas = document.querySelector('canvas')!;
  const renderer = new WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  renderer.setClearColor(0x142730);
  const scene = new Scene(), camera = new PerspectiveCamera(34,1,.001,6);
  const controls = new OrbitControls(camera,canvas);
  controls.enablePan=false;
  const light = new DirectionalLight(0xffffff,2.3);
  light.position.set(2,3,4);
  camera.add(light);
  const pin = new Mesh(new SphereGeometry(.002,16,16),new MeshBasicMaterial({color:0xffdd65,depthTest:false}));
  pin.renderOrder=5;
  scene.add(camera,new AmbientLight(0xffffff,1.25),pin);
  const primary = new MeshStandardMaterial({color:0xd87764,side:DoubleSide});
  const secondary = new MeshStandardMaterial({color:0x52bfc9,side:DoubleSide});
  const draw = ()=>renderer.render(scene,camera);
  controls.addEventListener('change',draw);
  function resize() {
    const {clientWidth:w,clientHeight:h} = canvas;
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let report:Audit, models:Record<'before'|'after',ReturnType<typeof rig>>;
  let method:'before'|'after'='after', rows:Trace[]=[], trace:Trace;
  let phase=0, frame=0;
  const priority:Kind[]=['bone','muscle','fold','gap','stretch','collapse','volume'];
  const highlight = (t:Trace,i:number)=>t.after[i].value>=limits[t.kind] && t.before[i].value<limits[t.kind];
  const entries = (t:Trace)=>depths.map((_,i)=>i).filter(i=>highlight(t,i));
  function name(id:string) {
    const {side,label} = report.structures[id];
    return (side==='left'?'왼쪽 ':side==='right'?'오른쪽 ':'')+label;
  }
  const focus = new Vector3();
  function show(index:number,reset=false) {
    const model = models[method];
    model.apply(phase);
    const bounds = new Box3();
    for (const mesh of model.meshes) {
      const visible = mesh.name===trace.id || mesh.name===trace.other;
      if (!visible) continue;
      mesh.material=mesh.name===trace.id ? primary : secondary;
      if (!mesh.parent) scene.add(mesh);
      if (mesh.name===trace.id) bounds.setFromObject(mesh,true);
    }
    const center = bounds.getCenter(new Vector3());
    if (reset) {
      const span = bounds.getSize(new Vector3()).length();
      camera.position.copy(center).addScaledVector(new Vector3(.3,.15,1),span*1.85/Math.min(camera.aspect,1));
    } else camera.position.add(center).sub(focus);
    focus.copy(center);
    controls.target.copy(center);
    pin.visible=false;
    field('marker').textContent='';
    field('depth').textContent=(cycle(phase)*100).toFixed(1)+'%';
    seek.value=String(index);
    if (!frame) {
      const pos = trace[method][index].pointMm;
      if (pos) {
        pin.position.fromArray(pos).multiplyScalar(.001);
        pin.visible=true;
        field('marker').textContent='●  '+labels[trace.kind]+' · 표본 위치';
      }
      const a=trace.before[index].value,b=trace.after[index].value;
      field('reading').textContent='기존 '+format(trace.kind,a)+' → 보정 '+format(trace.kind,b);
      const limit=limits[trace.kind];
      field('flag').textContent=b>=limit ? a>=limit?'기존과 보정 모두 검토':'보정 후 새로 검토'
        : a>=limit?'보정 후 기준 미만':'기준 미만';
    } else {
      field('reading').textContent='정지하면 가장 가까운 표본을 표시합니다.';
      field('flag').textContent='';
    }
    controls.update();
    draw();
  }
  function nearest() {
    const d=cycle(phase);
    return depths.reduce((best,t,i)=>Math.abs(t-d)<Math.abs(depths[best]-d)?i:best,0);
  }
  function stop(index:number,reset=false) {
    cancelAnimationFrame(frame);
    frame=0;
    field('play').textContent='재생';
    phase=phaseAt(depths[index],phase);
    show(index,reset);
  }
  function choose(reset=true) {
    for (const model of Object.values(models)) for (const mesh of model.meshes) mesh.removeFromParent();
    trace=rows[issue.selectedIndex];
    field('chosen').textContent=issue.selectedOptions[0].text;
    field('legend').textContent='산호색 · '+name(trace.id)+(trace.other?'　청록색 · '+name(trace.other):'');
    field('type').textContent=labels[trace.kind]+'　기준 '+format(trace.kind,limits[trace.kind])+' 이상';
    const indices = filter.value==='new' ? entries(trace) : depths.map((_,i)=>i);
    field('positions').replaceChildren(...entries(trace).map(i=>{
      const jump=document.createElement('button');
      jump.textContent=percent(depths[i]);
      jump.onclick=()=>stop(i);
      return jump;
    }));
    const peak = indices.reduce((best,i)=>trace.after[i].value>trace.after[best].value?i:best);
    const count = trace.after.filter(r=>r.value>=limits[trace.kind]).length;
    field('description').textContent='보정 후 73개 자세 중 '+count+'개 검토 · 새로 기준을 넘은 자세 '+entries(trace).length+'개';
    field('peak').textContent=filter.value==='new'?'새 문제 자세로':'보정 최댓값';
    stop(peak,reset);
  }
  function list() {
    rows=report.traces.filter(t=>{
      if (filter.value==='new') return depths.some((_,i)=>highlight(t,i));
      if (filter.value==='volume') return t.kind==='volume';
      return (filter.value==='all' || filter.value===t.kind) &&
        [...t.before,...t.after].some(v=>v.value>=limits[t.kind]);
    });
    if (!rows.length) { filter.value='volume'; list(); return; }
    rows.sort((a,b)=>priority.indexOf(a.kind)-priority.indexOf(b.kind) || name(a.id).localeCompare(name(b.id),'ko'));
    issue.replaceChildren(...rows.map(t=>new Option(name(t.id)+' · '+labels[t.kind]+
      (t.other?' / '+report.structures[t.other].label:''))));
    choose();
  }
  function change(exercise:Exercise) {
    if (models) for (const m of Object.values(models)) {
      m.dispose();
      for (const mesh of m.meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); }
    }
    report=reports.find(r=>r.exercise===exercise)!;
    models={before:rig(exercise,source),after:rig(exercise,source,report.radii)};
    const {holdoutPeak,newFlags,counts}=summary(report);
    const pull=exercise==='pull-up';
    button('pull',pull);button('bench',!pull);
    field('hint').textContent=pull?'매달림 0% → 턱이 봉 위로 100%':'팔 펴기 0% → 가슴 앞 100%';
    field('title').textContent='21개 부위 · 좌우 각각 검사';
    field('stats').textContent='검증 자세 64개에서 최대 부피 오차 '+percent(holdoutPeak.before)+' → '+percent(holdoutPeak.after)+
      ' · 새 검토 건수 '+newFlags.length+'건';
    filter.length=3;
    for (const {kind,before,after} of counts) {
      if (kind!=='volume' && (before || after)) filter.add(new Option(labels[kind as Kind],kind));
    }
    filter.value=newFlags.length?'new':'volume';
    list();
  }
  for (const key of ['before','after'] as const) field(key).onclick=()=>{
    method=key;
    for (const mesh of models[key==='before'?'after':'before'].meshes) mesh.removeFromParent();
    button('after',key==='after');button('before',key==='before');
    stop(nearest());
  };
  field('pull').onclick=()=>change('pull-up');
  field('bench').onclick=()=>change('bench-press');
  field('reset').onclick=()=>stop(nearest(),true);
  field('next').onclick=()=>{ issue.selectedIndex=(issue.selectedIndex+1)%rows.length; choose(); };
  field('peak').onclick=()=>choose(false);
  filter.onchange=list;
  issue.onchange=()=>choose();
  seek.max=String(depths.length-1);
  seek.oninput=()=>stop(+seek.value);
  field('play').onclick=()=>{
    if (frame) return stop(nearest());
    field('play').textContent='정지';
    const duration=exercises[report.exercise].durationMs;
    const start=performance.now()-phase*duration;
    const tick = (now:number)=>{
      phase=((now-start)/duration+1)%1;
      frame=requestAnimationFrame(tick);
      show(nearest());
    };
    frame=requestAnimationFrame(tick);
  };
  button('after',true);
  change('pull-up');
}
load().then(review).catch(error=>{
  field('title').textContent='검수 화면을 열지 못했습니다. WebGL 2 지원과 파일을 확인하세요.';
  console.error(error);
});
