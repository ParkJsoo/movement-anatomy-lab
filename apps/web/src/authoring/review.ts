import {
  AmbientLight, Box3, BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, SphereGeometry,
  Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cycle, phaseAt } from '../anatomy/fullBody/cycle';
import { depths, limits, type Kind } from './audit';
import type { Refined } from './resolve';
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
const methods=['before','raw','after'] as const;
type Method=typeof methods[number];
type Report=Refined & {peaks:Record<Method,number>};
type Trace=Report['traces'][number];
type Data = {atlas:Packed[];reports:Report[];license:string};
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

  let report:Report, models:Record<Method,ReturnType<typeof rig>>;
  let method:Method='after', rows:Trace[]=[], trace:Trace;
  let phase=0, frame=0;
  const priority:Kind[]=['bone','muscle','fold','gap','stretch','collapse','volume'];
  const highlight = (t:Trace,i:number)=>t.raw[i].value>=limits[t.kind] && t.before[i].value<limits[t.kind];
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
      if (mesh.name===trace.id || trace.kind==='muscle') bounds.expandByObject(mesh,true);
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
    field('flag').classList.toggle('warning',!frame && trace.after[index].value>=limits[trace.kind]);
    if (!frame) {
      const pos = trace[method][index].pointMm;
      if (pos) {
        pin.position.fromArray(pos).multiplyScalar(.001);
        pin.visible=true;
        field('marker').textContent='●  '+labels[trace.kind]+' · 표본 위치';
      }
      const a=trace.before[index].value,b=trace.after[index].value,c=trace.raw[index].value;
      field('reading').textContent='기존 '+format(trace.kind,a)+' → 두께만 '+format(trace.kind,c)+' → 최종 '+format(trace.kind,b);
      const limit=limits[trace.kind];
      field('flag').textContent=b>=limit ? a>=limit?'기존과 보정 모두 검토':'보정 후 새로 검토'
        : c>=limit?'최종 후보에서 기준 미만':a>=limit?'기존 경고 해소':'기준 미만';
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
    const values=filter.value==='new'?trace.raw:trace.after;
    const peak = indices.reduce((best,i)=>values[i].value>values[best].value?i:best);
    const count = trace.after.filter(r=>r.value>=limits[trace.kind]).length;
    field('description').textContent='최종 후보에서 '+depths.length+'개 자세 중 '+count+'개 검토 · 두께 보정 때 생긴 경고 '+entries(trace).length+'건';
    field('peak').textContent=filter.value==='new'?'두께 경고로':'최종 최댓값';
    stop(peak,reset);
  }
  function list() {
    rows=report.traces.filter(t=>{
      if (filter.value==='new') return depths.some((_,i)=>highlight(t,i));
      if (filter.value==='volume') return t.kind==='volume';
      return (filter.value==='all' || filter.value===t.kind) &&
        [...t.before,...t.raw,...t.after].some(v=>v.value>=limits[t.kind]);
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
    models={before:rig(exercise,source),raw:rig(exercise,source,report.rawRadii),
      after:rig(exercise,source,report.radii,report.patches)};
    const {peaks,traces}=report;
    const flags=(key:Method)=>traces.reduce((sum,t)=>sum+t[key].filter((v,i)=>
      v.value>=limits[t.kind] && t.before[i].value<limits[t.kind]).length,0);
    const pull=exercise==='pull-up';
    button('pull',pull);button('bench',!pull);
    field('hint').textContent=pull?'매달림 0% → 턱이 봉 위로 100%':'팔 펴기 0% → 가슴 앞 100%';
    field('title').textContent='21개 부위 · 좌우 각각 검사';
    field('stats').textContent='검증 64개 자세의 최대 부피 오차 · 기존 '+percent(peaks.before)+
      ' → 두께만 '+percent(peaks.raw)+' → 최종 '+percent(peaks.after);
    field('changes').textContent='145개 자세의 신규 경고 · 두께만 '+flags('raw')+'건 → 최종 '+flags('after')+'건';
    filter.length=3;
    for (const kind of priority) {
      if (kind!=='volume' && traces.some(t=>t.kind===kind)) filter.add(new Option(labels[kind],kind));
    }
    filter.value=flags('raw')?'new':'volume';
    list();
  }
  for (const key of methods) field(key).onclick=()=>{
    for (const mesh of models[method].meshes) mesh.removeFromParent();
    method=key;
    for (const mode of methods) button(mode,mode===key);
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
  for (const mode of methods) button(mode,mode===method);
  change('pull-up');
}
load().then(review).catch(error=>{
  field('title').textContent='검수 화면을 열지 못했습니다. WebGL 2 지원과 파일을 확인하세요.';
  console.error(error);
});
