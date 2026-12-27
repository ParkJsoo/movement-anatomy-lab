import { useMemo, useReducer, useRef, useState, type PointerEvent } from 'react';
import { ArrowLeft, CircleHelp, Expand, Focus, Minus, Plus, Redo2, RotateCcw, Save, Undo2, FolderOpen, X } from 'lucide-react';
import { Box3, Vector2, Vector3, type OrthographicCamera } from 'three';
import { AtlasView } from '../AtlasView';
import { displayName, type Surface } from '../atlas';
import type { MotionFocus } from '../fullBody/types';
import { byId, joints, opposite, segmentFor, segmentMatrix, setAngle, solvePose, type Joint } from './skeleton';
import { decode, encode, history, initial, poseKey } from './history';
import { reach, reachChain } from './reach';
import '../atlas.css';
import '../bodyHome.css';
import './pose.css';

const groups=[...new Set(joints.map(j=>j.group))];
const handles=joints.filter(j=>['neck','chest','pelvis','shoulder','elbow','wrist','hip','knee','ankle'].includes(j.part));
const views=['앞면','옆면','뒷면'] as const;
const goal=(j:Joint)=>!!reachChain(j);
const full:MotionFocus={center:[0,775,68],span:1900,widthRatio:.46};
type Drag={id:number; start:Vector2; target:Vector2; project:(p:Vector3)=>Vector2; scale:number; value:number};

export default function PoseEditor() {
  const [state,edit]=useReducer(history,initial);
  const [selected,pick]=useState(byId.get('right.elbow')!);
  const [mirror,setMirror]=useState(false);
  const [items,setItems]=useState<Surface[]>([]);
  const [status,setStatus]=useState<'loading'|'ready'|'failed'>('loading');
  const [focus,setFocus]=useState(full);
  const [zoom,setZoom]=useState(0);
  const [message,notify]=useState('');
  const [markers,setMarkers]=useState(true);
  const help=useRef<HTMLDialogElement>(null);
  const pins=useRef(new Map<string,HTMLButtonElement>());
  const projection=useRef<Pick<Drag,'project'|'scale'>|null>(null);
  const direction=useRef(new Vector3(0,0,1));
  const drag=useRef<Drag|{id:number; axis:string}|null>(null);
  const [activeAxis,setActiveAxis]=useState<string>();
  const chain=reachChain(selected);
  const busy=!!state.origin;
  const ready=status==='ready';
  const parts=useMemo(()=>items.flatMap(item=>{
    const segment=segmentFor(item);
    return segment?[{item,segment}]:[];
  }),[items]);
  const visible=useMemo(()=>new Set(parts.map(p=>p.item.id)),[parts]);
  const frames=useMemo(()=>solvePose(state.current),[state.current]);
  const pose=useMemo(()=>{
    const transforms=new Map<string,ReturnType<typeof segmentMatrix>>();
    const highlighted=new Set<string>();
    for(const {item,segment} of parts) {
      transforms.set(item.id,segmentMatrix(segment,state.current,frames));
      if (segment.joint===selected || (mirror && segment.joint===opposite(selected))) highlighted.add(item.id);
    }
    return {
      transforms,highlighted,dragging:busy,
      place(camera:OrthographicCamera,w:number,h:number) {
        if (!ready) return;
        const snapshot=camera.clone();
        const scale=(camera.top-camera.bottom)/camera.zoom/h;
        direction.current.set(0,0,1).applyQuaternion(camera.quaternion);
        // Use a fixed projection in mm throughout each gesture, independent of zoom.
        function project(point:Vector3) {
          const p=point.clone().multiplyScalar(1000).project(snapshot);
          return new Vector2((1+p.x)*w/2,(1-p.y)*h/2).multiplyScalar(scale);
        }
        projection.current={scale,project};
        // On a short screen a full-size hip handle can cover the pelvis.
        const size=Math.max(.46,Math.min(1,4.5/scale));
        for(const j of handles) {
          const el=pins.current.get(j.id);
          if(!el) continue;
          const {x,y}=project(j.center.clone().applyMatrix4(frames.get(j)!)).divideScalar(scale);
          el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%) scale('+size+')';
          el.style.visibility=x<0||y<0||x>w||y>h?'hidden':'visible';
        }
      },
    };
  },[parts,state.current,frames,selected,mirror,ready,busy]);

  function frame(view?:typeof views[number],near=false) {
    const orient=view==='앞면'?new Vector3(0,0,1):view==='옆면'?new Vector3(-1,0,0):
      view==='뒷면'?new Vector3(0,0,-1):direction.current.clone();
    const across=new Vector3(0,1,0).cross(orient).normalize();
    const up=orient.clone().cross(across);
    const box=new Box3();
    for(const {item} of parts) {
      if (near && !pose.highlighted.has(item.id)) continue;
      const p=new Vector3(...item.fit.center).multiplyScalar(.001)
        .applyMatrix4(pose.transforms.get(item.id)!).multiplyScalar(1000);
      // Fit the projected bounding spheres, even in an oblique view.
      const point=new Vector3(p.dot(across),p.dot(up),p.dot(orient));
      box.union(new Box3().setFromCenterAndSize(point,new Vector3().setScalar(item.fit.span/1.15)));
    }
    if (box.isEmpty()) return;
    const mid=box.getCenter(new Vector3());
    const center=across.multiplyScalar(mid.x).addScaledVector(up,mid.y).addScaledVector(orient,mid.z);
    const extent=box.getSize(new Vector3());
    const span=Math.max(near?160:600,extent.y*1.1);
    setFocus({span,widthRatio:extent.x*1.12/span,center:center.toArray(),
      camera:{target:center.toArray(),position:orient.multiplyScalar(3400).add(center).toArray(),zoom:1}});
  }
  function start(e:PointerEvent<HTMLButtonElement>,j:Joint) {
    if(!projection.current || !e.isPrimary || e.button!==0 || busy || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const {scale,project}=projection.current;
    drag.current={id:e.pointerId,scale,project,start:new Vector2(e.clientX,e.clientY),
      target:project(j.center.clone().applyMatrix4(frames.get(j)!)),value:state.current[j.axes[0].key]??0};
    pick(j);
    notify('');
    edit('begin');
  }
  function move(e:PointerEvent<HTMLButtonElement>,j:Joint) {
    const d=drag.current;
    if (!d || 'axis' in d || d.id!==e.pointerId) return;
    const delta=new Vector2(e.clientX,e.clientY).sub(d.start);
    if(goal(j)) {
      const target=d.target.clone().addScaledVector(delta,d.scale);
      edit(q=>reach(q,j,target,d.project,mirror));
    } else {
      const value=d.value-Math.round(delta.y*.65);
      edit(q=>setAngle(q,j,0,value,mirror));
    }
  }
  function startAxis(e:PointerEvent<HTMLInputElement>) {
    if (!e.isPrimary || e.button!==0 || busy || drag.current) {
      e.preventDefault();
      return;
    }
    const axis=e.currentTarget.id;
    drag.current={id:e.pointerId,axis};
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveAxis(axis);
    edit('begin');
  }
  function finish(e:PointerEvent<HTMLButtonElement|HTMLInputElement>,cancel=false) {
    const d=drag.current;
    if (d?.id!==e.pointerId || ('axis' in d && d.axis!==e.currentTarget.id)) return;
    setActiveAxis(undefined);
    drag.current=null;
    edit(cancel?'cancel':'end');
  }
  function save() {
    try { localStorage.setItem(poseKey,encode(state.current)); notify('이 브라우저에 자세를 저장했어요.'); }
    catch { notify('브라우저에서 저장을 허용하지 않았어요.'); }
  }
  function restore() {
    try {
      const raw=localStorage.getItem(poseKey);
      if (!raw) return notify('저장한 자세가 없어요.');
      const saved=decode(raw);
      edit(()=>saved);
      notify('저장한 자세를 불러왔어요.');
    } catch { notify('저장된 자세를 읽을 수 없어 현재 자세를 유지했어요.'); }
  }
  return <main className="body-home pose-editor">
    <header className="pose-top">
      <a href="/" aria-label="전신 탐색으로"><ArrowLeft size={20}/></a>
      <h1>관절 움직이기</h1>
      <button disabled={!state.past.length||busy} aria-label="실행 취소" onClick={()=>{edit('undo');notify('');}}><Undo2/></button>
      <button disabled={!state.future.length||busy} aria-label="다시 실행" onClick={()=>{edit('redo');notify('');}}><Redo2/></button>
      <button disabled={busy} onClick={()=>{edit(()=>({}));setFocus({...full});notify('');}}><RotateCcw/>초기화</button>
      <button disabled={busy} aria-label="사용 방법" onClick={()=>help.current?.showModal()}><CircleHelp/></button>
    </header>
    <div className="pose-space">
      <section className="body-stage" aria-label="움직이는 전신 골격">
        <AtlasView pose={pose} focus={focus} visible={visible} selected={null}
          onLoad={setItems} onStatus={next=>{
            setStatus(next);
            if(next!=='ready') {drag.current=null;setActiveAxis(undefined);edit('cancel');}
          }} zoomStep={zoom} onSelect={item=>{
            const part=segmentFor(item);
            if (part && !busy) {pick(part.joint);notify('');}
          }}/>
        {ready && <>
          <div className="pose-pins" hidden={!markers}>
            {handles.map(j=><button key={j.id} ref={el=>{if(el)pins.current.set(j.id,el);else pins.current.delete(j.id);}}
              aria-label={displayName(j)+' 조작'} title={displayName(j)} aria-pressed={selected===j}
              className={goal(j)?'pose-goal':''} onPointerDown={e=>start(e,j)} onPointerMove={e=>move(e,j)}
              onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}
              onClick={()=>{if(!busy) pick(j);}} onKeyDown={e=>{
                if (!busy && ['ArrowUp','ArrowDown'].includes(e.key)) {
                  e.preventDefault();pick(j);
                  edit(q=>setAngle(q,j,0,(q[j.axes[0].key]??0)+(e.key==='ArrowUp'?5:-5),mirror));
                }
              }}/>)}
          </div>
          <div className="body-zoom">
            <button aria-label="확대" disabled={busy} onClick={()=>setZoom(n=>n+1)}><Plus/></button>
            <button aria-label="축소" disabled={busy} onClick={()=>setZoom(n=>n-1)}><Minus/></button>
            <button aria-label="전신 맞춤" disabled={busy} onClick={()=>frame()}><Expand/></button>
          </div>
        </>}
      </section>
      <div role="group" aria-label="시점과 관절 표시" className="pose-views">
        {views.map(v=><button key={v} disabled={!ready||busy} onClick={()=>frame(v)}>{v}</button>)}
        <button aria-pressed={markers} disabled={!ready||busy} onClick={()=>setMarkers(!markers)}>관절점</button>
        <button disabled={!ready||busy} onClick={()=>frame(undefined,true)}><Focus/>선택 확대</button>
      </div>
    </div>
    <aside aria-label="관절 각도 조절">
      <div className="pose-title"><h2>{selected.group}</h2>
        <button disabled={busy||!ready} onClick={()=>{
          notify('');
          edit(p=>selected.axes.reduce((q,_,i)=>setAngle(q,selected,i,0,mirror),p));
        }}>관절 초기화</button>
      </div>
      <div className="pose-pick">
        <select aria-label="관절 선택" value={selected.id} disabled={busy||!ready}
          onChange={e=>{pick(byId.get(e.target.value)!);notify('');}}>
          {groups.map(group=><optgroup key={group} label={group}>
            {joints.filter(j=>j.group===group).map(j=><option key={j.id} value={j.id}>{displayName(j)}</option>)}
          </optgroup>)}
        </select>
        <label><input type="checkbox" checked={mirror} disabled={busy||!ready}
          onChange={e=>setMirror(e.target.checked)}/>좌우 연동</label>
      </div>
      <div className="pose-axes">
        {selected.axes.map((axis,i)=>{
          const value=state.current[axis.key]??0;
          return <div className="pose-axis" key={axis.key}>
            <label htmlFor={axis.key}>{axis.label}</label>
            <input type="range" id={axis.key} min={axis.min} max={axis.max} value={value}
              disabled={!ready || (busy && activeAxis!==axis.key)} aria-valuetext={value+'도'}
              onPointerDown={startAxis} onPointerUp={e=>finish(e)}
              onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}
              onChange={e=>{const v=e.target.valueAsNumber;notify('');edit(q=>setAngle(q,selected,i,v,mirror));}}/>
            <output htmlFor={axis.key}>{value}°</output>
          </div>;
        })}
        {chain ? <p className="pose-chain">
          {chain.base.label} 벌림 {state.current[chain.base.axes[0].key]??0}° · 굽힘 {state.current[chain.base.axes[1].key]??0}° · {chain.bend.label} {state.current[chain.bend.axes[0].key]??0}°
        </p> : selected.axes.length===1 && <p className="pose-hint">손목·발목의 큰 점을 끌어 보세요.<br/>작은 점은 위아래로 끌어 각도를 바꿔요.</p>}
      </div>
      <div className="pose-tips">
        <strong>골격을 직접 움직여 보세요</strong>
        <p>손목과 발목의 큰 점을 원하는 곳으로 끌어 보세요. 작은 점은 위아래로 움직이면 각도가 바뀝니다.</p>
        <p>뼈를 눌러 관절을 고르고 빈 곳을 끌어 시점을 돌릴 수 있어요.</p>
      </div>
      <div className="pose-save">
        <button disabled={!ready||busy} onClick={save}><Save/>자세 저장</button>
        <button disabled={!ready||busy} onClick={restore}><FolderOpen/>불러오기</button>
      </div>
      <p className="pose-notice" role="status">{message||'각도는 모형 조작용이며 실제 가동 범위와 다를 수 있어요.'}</p>
    </aside>
    <dialog ref={help} className="body-sheet">
      <header><h2>관절 움직이기</h2><button aria-label="닫기" onClick={()=>help.current?.close()}><X/></button></header>
      <p>뼈나 관절점을 누르거나 목록에서 부위를 고르세요. 작은 점을 위아래로 끌면 첫 번째 각도가 바뀝니다. 슬라이더는 방향키로도 조절할 수 있어요.</p>
      <p>손목과 발목의 큰 점을 끌면 팔이나 다리가 함께 움직입니다. 화면을 기준으로 가까운 자세를 찾으므로 옆면도 확인해 보세요. 양쪽이 겹치면 관절점을 끄고 목록에서 고르세요.</p>
      <p>좌우 연동은 다음에 바꾸는 각도를 반대쪽에도 적용합니다. 자세 저장은 이 브라우저의 저장 한 칸을 덮어씁니다.</p>
      <p>골격만 움직이는 근사 모형입니다. 척추와 발가락 등은 묶어서 움직입니다. 관절 접촉, 균형, 지지점과 조직 변형은 계산하지 않아 뼈가 겹치거나 벌어질 수 있습니다.</p>
      <p>BodyParts3D, © The Database Center for Life Science · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. 기존 전신 모형의 뼈와 원반을 관절별로 회전합니다.</p>
    </dialog>
  </main>;
}
