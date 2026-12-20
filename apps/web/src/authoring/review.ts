import {
  AmbientLight, Box3, BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide,
  Line, LineBasicMaterial, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, SphereGeometry,
  Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cycle, phaseAt } from '../anatomy/fullBody/cycle';
import { depths, limits, type Kind } from './audit';
import type { optimizeMovement } from './sweep';
import type { delivery } from './delivery';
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
const methods=['before','raw','local','balanced','prior','after'] as const;
type Method=typeof methods[number];
type Report=ReturnType<typeof optimizeMovement> & {
  peaks:Record<Exclude<Method,'prior'>,number>;
  queue:ReturnType<typeof delivery>['queue'];
};
const stops:Record<string,string>={
  'below-threshold':'관통 추정치가 1 mm 미만',budget:'이동량 한도',peak:'전체 구간 개선 기준 미달',
  flag:'새 경고 발생',fold:'자기 교차 증가',unsampled:'측정점 소실',deeper:'일부 자세의 관통 증가',
  sum:'관통 깊이 합계 증가',faces:'교차 면 쌍 합계 증가',neighbour:'주변 구조 검사 미통과',
  'insufficient-neighbours':'함께 조정할 주변 부위가 2개 미만',audit:'전체 재검사 미통과',
  'audit-peak':'145개 자세 개선 기준 미달',target:'개선 기준 미달','no-candidate':'더 개선할 후보 없음',
};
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
  // Draw the witness after translucent neighbours, including in close-up.
  const overlay={transparent:true,depthTest:false,depthWrite:false};
  const pin = new Mesh(new SphereGeometry(.002,16,16),new MeshBasicMaterial({color:0xffdd65,...overlay}));
  const segment=new Line(new BufferGeometry().setFromPoints([new Vector3(),new Vector3()]),
    new LineBasicMaterial({color:0xffdd65,...overlay}));
  const tip=new Mesh(pin.geometry,new MeshBasicMaterial({color:0xffffff,...overlay}));
  tip.renderOrder=7;
  scene.add(tip);
  segment.frustumCulled=false;
  segment.renderOrder=6;
  scene.add(segment);
  pin.renderOrder=5;
  scene.add(camera,new AmbientLight(0xffffff,1.25),pin);
  const primary = new MeshStandardMaterial({color:0xd87764,side:DoubleSide});
  const secondary = new MeshStandardMaterial({color:0x52bfc9,side:DoubleSide});
  const neighbour = new MeshStandardMaterial({color:0xb9a2f5,side:DoubleSide,transparent:true,opacity:.55,depthWrite:false});
  let detail=false,focused=false;
  function draw() {
    if (!detail && pin.visible) {
      // Keep a three-pixel radius when framing several long muscles.
      const height=2*camera.position.distanceTo(pin.position)*Math.tan(camera.fov*Math.PI/360);
      pin.scale.setScalar(Math.max(1,3*height/(Math.max(1,canvas.clientHeight)*pin.geometry.parameters.radius)));
    }
    renderer.render(scene,camera);
  }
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

  let report:Report, models:Record<Method|'preSweep',ReturnType<typeof rig>>;
  let method:Method='after', rows:Trace[]=[], trace:Trace;
  let phase=0, frame=0;
  const shapeFor=(t:Trace)=>report.shapes.find(g=>g.pairs.some(p=>t.id===p.id&&t.other===p.other));
  const comparing=()=>filter.value==='shape';
  const zoom=field('zoom') as HTMLButtonElement;
  const priority:Kind[]=['bone','muscle','fold','gap','stretch','collapse','volume'];
  const highlight = (t:Trace,i:number)=>t.raw[i].value>=limits[t.kind] && t.before[i].value<limits[t.kind];
  const entries = (t:Trace)=>depths.map((_,i)=>i).filter(i=>highlight(t,i));
  function name(id:string) {
    const {side,label} = report.structures[id];
    return (side==='left'?'왼쪽 ':side==='right'?'오른쪽 ':'')+label;
  }
  const focus = new Vector3();
  const pairing=(t:Trace)=>report.pairs.find(p=>p.id===t.id && p.other===t.other);
  const group=(t:Trace)=>report.groups.find(g=>g.id===t.id && g.other===t.other);
  const residual=(t:Trace)=>report.residual.find(s=>s.id===t.id && s.other===t.other && s.extra.length);
  const sequence=(t:Trace)=>!!residual(t)||!!group(t)||report.steps.some(s=>s.id===t.id && s.other===t.other);
  let neighbours:string[]=[];
  function toggleNeighbours(ids:string[]) {
    neighbours=ids;
    button('neighbours',!!ids.length);
    field('neighbours').textContent=ids.length?'주변 근육 숨기기':'주변 근육 보기';
    field('legend').textContent='산호색 · '+name(trace.id)+(trace.other?'　청록색 · '+name(trace.other):'')+
      (ids.length?'　보라색 · '+ids.map(id=>report.structures[id].label).join(', '):'');
  }
  let grid=depths;
  const curve=(t:Trace)=>report.curves.find(c=>c.id===t.id && c.other===t.other)!;
  const sweeping=()=>filter.value==='sweep';
  const fineView=()=>sweeping()||filter.value==='sequence';
  const activeModel=()=>models[sweeping() && method==='balanced'?'preSweep':method];
  const referenceCurve=(t:Trace)=>sweeping()?curve(t).preSweep:curve(t).balanced;
  const baseline=()=>fineView()?'balanced':'local';
  const baselineLabel=()=>sweeping()?'최대 관통 보정 전':comparing()?'형태 최적화 전':baseline()==='balanced'?'구간 보정 전':'경고 보정';
  const peakMm=(t:Trace)=>Math.max(...(baseline()==='balanced'?referenceCurve(t):t.local).map(r=>r.pen?.mm??0));
  const length=(mm:number)=>mm<.01?'0.01 mm 미만':mm.toFixed(2)+' mm';
  const distance=(r:Trace['after'][number])=>r.pen?length(r.pen.mm):r.value?'내부 정점 없음':'교차 없음';
  function profile() {
    const active=fineView();
    field('profile').hidden=!active;
    if (!active) return;
    field('lineLabel').textContent='┄ '+baselineLabel();
    const maximum=peakMm(trace);
    field('scale').textContent='최대 '+length(maximum);
    for (const mode of ['balanced','after'] as const) {
      let connected=false;
      const path=trace[mode].map((r,i)=>{
        if (r.value && !r.pen) { connected=false; return ''; }
        const move=connected?'L':'M';
        connected=true;
        return move+(grid[i]*600)+','+(76-72*(r.pen?.mm??0)/maximum);
      }).join('');
      field(mode+'Path').setAttribute('d',path);
    }
  }
  function show(index:number,reset=false) {
    const model = activeModel();
    model.apply(phase);
    const bounds = new Box3();
    for (const mesh of model.meshes) {
      const visible = mesh.name===trace.id || mesh.name===trace.other;
      if (!visible && !neighbours.includes(mesh.name)) continue;
      mesh.material=!visible ? neighbour : mesh.name===trace.id ? primary : secondary;
      if (!mesh.parent) scene.add(mesh);
      if (mesh.name===trace.id || trace.kind==='muscle') bounds.expandByObject(mesh,true);
    }
    const center = bounds.getCenter(new Vector3());
    const current=trace[method]![index];
    const sample=current.pen;
    zoom.disabled=!!frame || !sample;
    if (zoom.disabled || reset) detail=false;
    button('zoom',detail);
    if (detail && sample) {
      const start=new Vector3().fromArray(sample.insideMm),end=new Vector3().fromArray(sample.nearestMm);
      center.addVectors(start,end).multiplyScalar(.0005);
      const axis=end.sub(start).normalize();
      const eye=Math.abs(axis.z)<.9 ? new Vector3(0,0,1) : new Vector3(1,0,0);
      eye.addScaledVector(axis,-axis.dot(eye)).normalize();
      // Keep even sub-millimetre segments visible, with the two ends
      // distinct. A fixed near plane would clip these close-ups.
      const range=sample.mm*.012/Math.min(camera.aspect,1);
      camera.near=range/100;
      camera.updateProjectionMatrix();
      camera.position.copy(center).addScaledVector(eye,range);
      focused=true;
    } else if (reset || focused) {
      focused=false;
      camera.near=.001;
      camera.updateProjectionMatrix();
      const span = bounds.getSize(new Vector3()).length();
      camera.position.copy(center).addScaledVector(new Vector3(.3,.15,1),span*1.6/Math.min(camera.aspect,1));
    } else camera.position.add(center).sub(focus);
    focus.copy(center);
    controls.target.copy(center);
    pin.visible=false;
    segment.visible=false;
    tip.visible=false;
    pin.scale.setScalar(1);
    field('penetration').textContent='';
    field('marker').textContent='';
    field('depth').textContent=(cycle(phase)*100).toFixed(1)+'%';
    seek.value=String(index);
    if (!field('profile').hidden) {
      const x=String(cycle(phase)*600);
      field('cursor').setAttribute('x1',x);
      field('cursor').setAttribute('x2',x);
    }
    field('flag').classList.toggle('warning',!frame && trace.after[index].value>=limits[trace.kind]);
    if (!frame) {
      const {pointMm,pen}=current;
      const pos=pen?.insideMm??pointMm;
      if (pos) {
        pin.position.fromArray(pos).multiplyScalar(.001);
        pin.visible=true;
        field('marker').textContent='●  '+labels[trace.kind]+' · 표본 위치';
      }
      if (pen) {
        const end=new Vector3().fromArray(pen.nearestMm).multiplyScalar(.001);
        // Keep the line vertices local to avoid rounding both ends to
        // the same Float32 atlas coordinate at very small separations.
        segment.position.copy(pin.position);
        segment.geometry.setFromPoints([new Vector3(),end.clone().sub(pin.position)]);
        if (detail) {
          pin.scale.setScalar(pen.mm*.05);
          tip.scale.setScalar(pen.mm*.035);
          tip.position.copy(end);
          tip.visible=true;
        }
        segment.visible=true;
        field('marker').textContent='●  내부 정점에서 상대 표면까지 '+distance(current);
      }
      if (trace.kind==='bone'||trace.kind==='muscle') {
        field('penetration').textContent='관통 추정 · '+baselineLabel()+' '+distance((comparing()?trace.prior!:trace[baseline()])[index])+' → 최종 '+distance(trace.after[index]);
      }
      const b=trace.after[index].value,limit=limits[trace.kind];
      if (fineView()||comparing()) {
        const ref=comparing()?trace.prior!:trace.balanced;
        field('reading').textContent='교차 면 · '+baselineLabel()+' '+format(trace.kind,ref[index].value)+' → 최종 '+format(trace.kind,b);
        field('flag').textContent=b>=limit?'교차가 남은 자세':'교차 없음';
      } else {
        const a=trace.before[index].value,c=trace.raw[index].value;
        field('reading').textContent='기존 '+format(trace.kind,a)+' → 두께만 '+format(trace.kind,c)+' → 경고 보정 '+format(trace.kind,trace.local[index].value)+' → 구간 보정 전 '+format(trace.kind,trace.balanced[index].value)+' → 최종 '+format(trace.kind,b);
        field('flag').textContent=b>=limit ? a>=limit?'기존과 보정 모두 검토':'보정 후 새로 검토'
          : c>=limit?'최종 후보에서 기준 미만':a>=limit?'기존 경고 해소':'기준 미만';
      }
    } else {
      field('reading').textContent='정지하면 가장 가까운 표본을 표시합니다.';
      field('flag').textContent='';
    }
    controls.update();
    draw();
  }
  function nearest(d=cycle(phase)) {
    return grid.reduce((best,t,i)=>Math.abs(t-d)<Math.abs(grid[best]-d)?i:best,0);
  }
  function stop(index:number,reset=false) {
    cancelAnimationFrame(frame);
    frame=0;
    field('play').textContent='재생';
    phase=phaseAt(grid[index],phase);
    show(index,reset);
  }
  function choose(reset=true) {
    for (const model of Object.values(models)) for (const mesh of model.meshes) mesh.removeFromParent();
    const selected=rows[issue.selectedIndex];
    const item=filter.value==='queue'?report.queue.issues[issue.selectedIndex]:undefined;
    const fine=fineView();
    field('balanced').textContent=sweeping()?'최대 관통 보정 전':'구간 보정 전';
    grid=fine?report.fineGrid:depths;
    seek.max=String(grid.length-1);
    const shape=comparing()?shapeFor(selected):undefined;
    for (const key of ['before','raw','local']) field(key).hidden=fine||!!shape;
    field('balanced').hidden=!!shape;
    field('prior').hidden=!shape;
    if (field(method).hidden) method='after';
    for (const key of methods) button(key,method===key);
    trace=fine?{...selected,...curve(selected),balanced:referenceCurve(selected)}:selected;
    field('chosen').textContent=issue.selectedOptions[0].text;
    toggleNeighbours(shape?shape.extra.map(p=>p.id).filter(id=>id!==trace.id&&id!==trace.other):[]);
    field('shapePanel').hidden=!shape;
    if (shape) {
      field('shapeHeading').textContent=name(shape.hub)+' · '+percent(shape.depth);
      field('contactsList').replaceChildren(...shape.pairs.map(p=>{
        const jump=document.createElement('button'),value=document.createElement('b');
        const peer=p.id===shape.hub?p.other:p.id;
        jump.setAttribute('aria-pressed',String(trace.id===p.id && trace.other===p.other));
        value.textContent=length(p.beforeMm)+' → '+length(p.afterMm);
        jump.append(report.structures[peer].label,value);
        jump.onclick=()=>{
          issue.selectedIndex=rows.findIndex(t=>t.id===p.id && t.other===p.other);
          choose();
          field('stage').scrollIntoView({block:'start'});
        };
        return jump;
      }));
    }
    const joint=filter.value==='sequence' && group(trace);
    field('group').hidden=field('neighbours').hidden=!joint;
    if (joint) {
      const label=report.structures[joint.extra[0].id].label;
      field('jointPose').textContent='동시 보정 위치로 · '+percent(joint.extra[0].start);
      const {rounds,start,pending}=joint.history;
      field('rounds').textContent='추가 보정 '+rounds.length+'회 · 교차 면 쌍이 늘어난 항목 '+start.length+' → '+pending.length+'건';
      field('coordinated').textContent=joint.extra.length+'개 부위 동시 보정';
      field('groupPeak').textContent='최대 관통 추정 · 동시 보정 전 '+length(joint.beforeMm)+' → 동시 보정 후 '+length(joint.afterMm);
      field('contactLabel').textContent=label+'과의 교차 면 쌍 수 · 동시 보정 전 → 단독 이동 → 동시 보정';
      field('contacts').replaceChildren(...joint.contacts.map(c=>{
        const row=document.createElement('p'),values=document.createElement('b');
        values.textContent=[c.before,c.solo,c.after].join(' → ');
        row.append(report.structures[c.id].label+' · '+percent(c.depth),values);
        return row;
      }));
    }
    const relief=shape||sweeping()?undefined:residual(trace);
    field('residual').hidden=!relief;
    if (relief) {
      field('residualPeak').textContent='513개 자세의 최대 관통 · '+length(relief.beforeMm)+' → '+length(relief.afterMm);
      field('targets').replaceChildren(...relief.extra.map(p=>{
        const jump=document.createElement('button');
        jump.textContent=report.structures[p.id].label+' · '+percent(p.start)+(p.start===p.end?'':'–'+percent(p.end));
        jump.onclick=()=>{
          filter.value='sequence';
          list();
          issue.selectedIndex=rows.findIndex(s=>s.id===relief.id && s.other===relief.other);
          method='after';
          choose();
          stop(nearest(p.start),true);
          field('stage').scrollIntoView({block:'start'});
        };
        return jump;
      }));
    }
    field('type').textContent=labels[trace.kind]+'　기준 '+format(trace.kind,limits[trace.kind])+' 이상';
    const indices = filter.value==='new' ? entries(trace) : depths.map((_,i)=>i);
    field('positions').replaceChildren(...entries(trace).map(i=>{
      const jump=document.createElement('button');
      jump.textContent=percent(depths[i]);
      jump.onclick=()=>stop(i);
      return jump;
    }));
    const values=filter.value==='new'?trace.raw:trace.after;
    profile();
    const reference=trace[baseline()];
    const depthView=fineView()||filter.value==='adjusted'||filter.value==='distance';
    const peak = depthView ? reference.reduce((best,r,i)=>
      (r.pen?.mm??0)>(reference[best].pen?.mm??0)?i:best,0) : indices.reduce((best,i)=>values[i].value>values[best].value?i:best);
    const count = trace.after.filter(r=>r.value>=limits[trace.kind]).length;
    field('description').textContent='최종 후보에서 '+depths.length+'개 자세 중 '+count+'개 검토 · 두께 보정 때 생긴 경고 '+entries(trace).length+'건';
    field('peak').textContent=filter.value==='new'?'두께 경고로':'최종 최댓값';
    if (depthView) {
      field('peak').textContent=sweeping()?'보정 전 최대 관통으로':baselineLabel()+' 최대';
      const max=Math.max(...trace.after.map(r=>r.pen?.mm??0));
      field('description').textContent=(sweeping()?'선택한 한 쌍 · ':'')+grid.length+'개 자세의 최대 추정치 · '+baselineLabel()+' '+length(peakMm(trace))+
        ' → 최종 '+(max?length(max):'측정점 없음')+' · 최종 교차 '+count+'개 자세';
      field('positions').replaceChildren();
      if (max) {
        const jump=document.createElement('button');
        jump.textContent='최종 최대 관통으로';
        jump.onclick=()=>stop(trace.after.findIndex(r=>r.pen?.mm===max));
        field('positions').append(jump);
      }
    }
    if (shape) {
      field('positions').replaceChildren();
      field('peak').textContent='최적화 위치로';
      field('description').textContent=percent(shape.depth)+' 자세에서 두 쌍의 관통 추정치가 함께 줄었습니다. 보라색은 함께 조정한 세 번째 부위입니다.';
    }
    if (item) {
      field('positions').replaceChildren();
      field('peak').textContent='검토 위치로';
      const stopReason=relief||shapeFor(trace)?undefined:item.residualStop??item.groupStop??item.excluded;
      const note=stopReason?stops[stopReason]:undefined;
      field('description').textContent=[item.explanation,note,
        '145개 자세 중 '+item.poses+'개에서 기준 이상','검토 위치 '+percent(item.depth)].filter(Boolean).join(' · ');
    }
    stop(shape?.index??item?.index??peak,reset);
  }
  function list() {
    if (filter.value==='queue') {
      method='after';
      rows=report.queue.issues.map(item=>report.traces.find(t=>
        t.kind===item.kind && t.id===item.id && t.other===item.other)!);
      issue.replaceChildren(...report.queue.issues.map((item,i)=>new Option(
        (i+1)+'. '+item.label+' · '+labels[item.kind]+(item.sample.pen?' · '+length(item.sample.pen.mm):''))));
      choose();
      return;
    }
    rows=report.traces.filter(t=>{
      if (sweeping()) return t.kind==='muscle' && report.sweeps.some(s=>s.extra.length && s.id===t.id && s.other===t.other);
      if (comparing()) return !!shapeFor(t);
      if (filter.value==='sequence') return sequence(t);
      if (filter.value==='adjusted') return !!pairing(t);
      if (filter.value==='distance') return peakMm(t)>0;
      if (filter.value==='new') return depths.some((_,i)=>highlight(t,i));
      if (filter.value==='volume') return t.kind==='volume';
      return (filter.value==='all' || filter.value===t.kind) &&
        [...t.before,...t.raw,...t.after].some(v=>v.value>=limits[t.kind]);
    });
    if (!rows.length) { filter.value='volume'; list(); return; }
    rows.sort((a,b)=>priority.indexOf(a.kind)-priority.indexOf(b.kind) || name(a.id).localeCompare(name(b.id),'ko'));
    if (fineView()||filter.value==='distance'||filter.value==='adjusted') rows.sort((a,b)=>peakMm(b)-peakMm(a));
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
      local:rig(exercise,source,report.radii,report.localPatches),
      balanced:rig(exercise,source,report.radii,report.balancedPatches),
      preSweep:rig(exercise,source,report.radii,report.patches.filter(p=>!p.sweep)),
      prior:rig(exercise,source,report.radii,report.patches.filter(p=>p.radiusMm===undefined)),
      after:rig(exercise,source,report.radii,report.patches)};
    const {peaks,traces}=report;
    const flags=(key:'raw'|'after')=>traces.reduce((sum,t)=>sum+t[key].filter((v,i)=>
      v.value>=limits[t.kind] && t.before[i].value<limits[t.kind]).length,0);
    for (const r of reports) button(exercises[r.exercise].button,r.exercise===exercise);
    field('hint').textContent=exercises[exercise].hint;
    field('title').textContent='21개 부위 · 좌우 각각 검사';
    field('stats').textContent='검증 64개 자세의 최대 부피 오차 · 기존 '+percent(peaks.before)+
      ' → 두께만 '+percent(peaks.raw)+' → 최종 '+percent(peaks.after);
    field('changes').textContent='145개 자세의 신규 경고 · 두께만 '+flags('raw')+'건 → 최종 '+flags('after')+'건';
    const {issues,missing,passed}=report.queue;
    field('delivery').textContent=passed?'검수 후보 생성':'검수 후보 저장 보류';
    field('outstanding').hidden=!issues.length;
    field('outstanding').textContent='남은 항목 '+issues.length+'건 보기';
    field('missing').hidden=!missing.length;
    field('missingTitle').textContent='부착 표지 부족 · '+missing.length+'개 표면';
    field('missingList').textContent=missing.map(m=>name(m.id)).join(', ');
    filter.length=3;
    const {standard,fine}=report.maxima;
    const change=(c:typeof standard)=>c.before && c.after?c.before.mm.toFixed(3)+' mm → '+c.after.mm.toFixed(3)+' mm':'측정점 없음';
    field('peakSummary').textContent='운동 전체 최대 관통 · 근육 '+fine.pairs+'쌍';
    field('finePeak').textContent='513개 자세　'+change(fine);
    field('standardPeak').textContent='145개 자세　'+change(standard);
    const applied=report.sweeps.filter(s=>s.extra.length);
    if (applied.length) filter.add(new Option('최대 관통 보정 · '+applied.length+'쌍','sweep'));
    if (report.shapes.length) filter.add(new Option('세 부위 형태 최적화 · '+report.shapes.length+'그룹','shape'));
    if (issues.length) filter.add(new Option('남은 항목 · '+issues.length+'건','queue'));
    if (traces.some(sequence)) filter.add(new Option('전 구간 보정 · '+traces.filter(sequence).length+'쌍','sequence'));
    if (report.pairs.length) filter.add(new Option('관통 보정 적용 · '+report.pairs.length+'쌍','adjusted'));
    if (traces.some(t=>peakMm(t)>0)) filter.add(new Option('관통 추정 · 경고 보정 후 깊이순','distance'));
    for (const kind of priority) {
      if (kind!=='volume' && traces.some(t=>t.kind===kind)) filter.add(new Option(labels[kind],kind));
    }
    filter.value=applied.length?'sweep':report.shapes.length?'shape':traces.some(sequence)?'sequence':report.pairs.length?'adjusted':flags('raw')?'new':'volume';
    list();
  }
  for (const key of methods) field(key).onclick=()=>{
    for (const mesh of activeModel().meshes) mesh.removeFromParent();
    method=key;
    for (const mode of methods) button(mode,mode===key);
    stop(nearest());
  };
  for (const {exercise} of reports) {
    const tab=document.createElement('button');
    tab.id=exercises[exercise].button;
    tab.textContent=exercises[exercise].label;
    tab.onclick=()=>change(exercise);
    field('exercises').append(tab);
  }
  zoom.onclick=()=>{
    detail=!detail;
    stop(nearest());
  };
  field('jointPose').onclick=()=>{
    const joint=group(trace)!;
    toggleNeighbours(joint.contacts.map(c=>c.id));
    stop(nearest(joint.extra[0].start),true);
    field('stage').scrollIntoView({block:'start'});
  };
  field('neighbours').onclick=()=>{
    for (const mesh of activeModel().meshes) mesh.removeFromParent();
    toggleNeighbours(neighbours.length?[]:group(trace)!.contacts.map(c=>c.id));
    stop(nearest(),true);
  };
  field('reset').onclick=()=>stop(nearest(),true);
  field('outstanding').onclick=()=>{
    filter.value='queue';
    list();
    field('stage').scrollIntoView({block:'start'});
  };
  field('next').onclick=()=>{ issue.selectedIndex=(issue.selectedIndex+1)%rows.length; choose(); };
  field('peak').onclick=()=>choose(false);
  filter.onchange=list;
  issue.onchange=()=>choose();
  field('curve').onclick=event=>{
    const {left,width}=field('curve').getBoundingClientRect();
    stop(nearest((event.clientX-left)/width));
  };
  seek.oninput=()=>stop(+seek.value);
  field('play').onclick=()=>{
    if (frame) return stop(nearest());
    field('play').textContent='정지';
    const duration=exercises[report.exercise].motion.durationMs;
    const start=performance.now()-phase*duration;
    const tick = (now:number)=>{
      phase=((now-start)/duration+1)%1;
      frame=requestAnimationFrame(tick);
      show(nearest());
    };
    frame=requestAnimationFrame(tick);
  };
  for (const mode of methods) button(mode,mode===method);
  change(reports[0].exercise);
}
load().then(review).catch(error=>{
  field('title').textContent='검수 화면을 열지 못했습니다. WebGL 2 지원과 파일을 확인하세요.';
  console.error(error);
});
