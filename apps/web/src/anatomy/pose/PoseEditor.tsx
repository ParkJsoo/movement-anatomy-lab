import { useEffect, useMemo, useReducer, useRef, useState, type PointerEvent } from 'react';
import { ArrowLeft, CircleHelp, Expand, Focus, Minus, Plus, Redo2, RotateCcw, Save, Undo2, FolderOpen, X, Lock, LockOpen, Move, Settings2 } from 'lucide-react';
import { Box3, Vector2, Vector3, type OrthographicCamera } from 'three';
import { AtlasView } from '../AtlasView';
import { displayName, type Surface } from '../atlas';
import type { MotionFocus } from '../fullBody/types';
import { byId, jointCenter, joints, opposite, segmentFor, segmentMatrix, pelvis, travel, type Joint } from './skeleton';
import { decode, encode, history, initial, poseKey } from './history';
import { reachChain } from './reach';
import { rail } from '../fullBody/rail';
import { bodyRise, canHang, changeBar, controlled, poseScene, pullForRise, setBar, shaft } from './bar';
import { ground } from './equipment';
import { heelTravel, lower, maxLift } from './floor';
import { ends, liftHeels, setFloor, moveEnd, neutral, offsetOf, rotate, toggleLock, toggleSupport, translate } from './support';
import '../atlas.css';
import '../bodyHome.css';
import './pose.css';

const groups=[...new Set(joints.map(j=>j.group))];
const handles=joints.filter(j=>['neck','chest','pelvis','shoulder','elbow','wrist','hip','knee','ankle'].includes(j.part));
const views=['앞면','옆면','뒷면'] as const;
const goal=(j:Joint)=>!!reachChain(j);
const full:MotionFocus={center:[0,775,68],span:1900,widthRatio:.46};
const hands=ends.slice(0,2), feet=ends.slice(2);
type Projection={scale:number; project:(p:Vector3)=>Vector2; right:Vector3; up:Vector3};
type Drag=Projection & {id:number; rise:number; offset:Vector3; start:Vector2; target:Vector2; value:number};

export default function PoseEditor() {
  const [state,edit]=useReducer(history,initial);
  const [selected,pick]=useState(byId.get('right.elbow')!);
  const [coupled,setCoupled]=useState(true);
  const [mirror,setMirror]=useState(false);
  const [items,setItems]=useState<Surface[]>([]);
  const [status,setStatus]=useState<'loading'|'ready'|'failed'>('loading');
  const [focus,setFocus]=useState(full);
  const [zoom,setZoom]=useState(0);
  const [message,notify]=useState('');
  const [markers,setMarkers]=useState(true);
  const help=useRef<HTMLDialogElement>(null);
  const constraints=useRef<HTMLDialogElement>(null);
  const [moveMode,setMoveMode]=useState(false);
  const translating=selected===pelvis && moveMode;
  const {pose:angles,supports,locked,floor,bar}=state.current;
  const grounded=floor!==undefined;
  const hanging=!!bar;
  const barDriven=hanging&&controlled(selected);
  const position=hanging?shaft(angles):new Vector3();
  const equipment=useMemo(()=>{
    if (!hanging) return grounded?ground():undefined;
    const kit=rail();
    kit.bar.position.copy(position);
    return {group:kit.bar,dispose:kit.dispose};
  },[grounded,hanging,position.x,position.y,position.z]);
  const camera=useRef<MotionFocus['camera']>(undefined);
  const beforeBar=useRef<MotionFocus|undefined>(undefined);
  useEffect(()=>{
    if (hanging) {
      beforeBar.current??={...focus,camera:camera.current??focus.camera};
      setFocus({center:[position.x,position.y-870,position.z],span:2390,widthRatio:.56});
    } else if (beforeBar.current) {
      setFocus(beforeBar.current);
      beforeBar.current=undefined;
    }
  },[hanging,position.x,position.y,position.z]);
  useEffect(()=>()=>equipment?.dispose(),[equipment]);
  const pinned=(j:Joint)=>supports.some(s=>s.id===j.id);
  const driven=barDriven||(grounded&&lower(selected));
  const selectedLock=locked.includes(selected.id);
  const frozen=selectedLock||driven;
  const contacts=useRef(new Map<string,HTMLSpanElement>());
  const pins=useRef(new Map<string,HTMLButtonElement>());
  const projection=useRef<Projection|null>(null);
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
  const scene=useMemo(()=>poseScene(state.current),[state.current]);
  const {frames}=scene;
  const pose=useMemo(()=>{
    const transforms=new Map<string,ReturnType<typeof segmentMatrix>>();
    const highlighted=new Set<string>();
    for(const {item,segment} of parts) {
      transforms.set(item.id,scene.matrix(segment));
      const owner=hanging && selected.part==='wrist' && segment.joint.part.startsWith('finger')
        ?segment.joint.parent!:segment.joint;
      if (owner===selected || (mirror && owner===opposite(selected))) highlighted.add(item.id);
    }
    return {
      transforms,highlighted,dragging:busy,decoration:equipment?.group,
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
        projection.current={scale,project,right:new Vector3(1,0,0).applyQuaternion(snapshot.quaternion),
          up:new Vector3(0,1,0).applyQuaternion(snapshot.quaternion)};
        for(const {id,target} of supports) {
          const mark=contacts.current.get(id);
          if (!mark) continue;
          const {x,y}=project(target.clone().multiplyScalar(.001)).divideScalar(scale);
          mark.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)';
        }
        // On a short screen a full-size hip handle can cover the pelvis.
        const size=Math.max(hanging ? .39 : .46,Math.min(1,4.5/scale));
        for(const j of handles) {
          const el=pins.current.get(j.id);
          if(!el) continue;
          const {x,y}=project(jointCenter(j,angles).clone().applyMatrix4(frames.get(j)!)).divideScalar(scale);
          el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%) scale('+size+')';
          el.style.visibility=x<0||y<0||x>w||y>h?'hidden':'visible';
        }
      },
    };
  },[parts,angles,supports,frames,selected,mirror,ready,busy,equipment]);

  function frame(view?:typeof views[number],near=false) {
    const orient=view==='앞면'?new Vector3(0,0,1):view==='옆면'?new Vector3(-1,0,0):
      view==='뒷면'?new Vector3(0,0,-1):direction.current.clone();
    const across=new Vector3(0,1,0).cross(orient).normalize();
    const up=orient.clone().cross(across);
    const box=new Box3();
    const wholeFoot=near && grounded && selected.part==='ankle';
    // Frame the whole grip arc and reserve room for the feet on descent.
    // Keep this fit fixed while either slider moves.
    const hand=selected.part==='wrist'||selected.part.startsWith('finger');
    const samples=[scene];
    if (bar && (!near||hand)) {
      for (const grip of [0,50,100]) samples.push(poseScene({...state.current,bar:{grip,pull:0}}));
    }
    for(const {item,segment} of parts) {
      const toe=wholeFoot && segment.joint.parent?.part==='ankle' && (mirror||segment.joint.side===selected.side);
      if (near && !pose.highlighted.has(item.id) && !toe) continue;
      for(const sample of samples) {
        const p=new Vector3(...item.fit.center).multiplyScalar(.001)
          .applyMatrix4(sample.matrix(segment)).multiplyScalar(1000);
        const point=new Vector3(p.dot(across),p.dot(up),p.dot(orient));
        box.union(new Box3().setFromCenterAndSize(point,new Vector3().setScalar(item.fit.span/1.15)));
      }
    }
    if (hanging && !near) for(const side of [-1,1]) {
      const tip=position.clone().add(new Vector3(630*side,0,0));
      box.expandByPoint(new Vector3(tip.dot(across),tip.dot(up),tip.dot(orient)));
    }
    if (box.isEmpty()) return;
    if (hanging && near && hand) box.expandByScalar(20);
    if (wholeFoot) box.expandByVector(new Vector3(75,80,0));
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
    const {project}=projection.current;
    drag.current={id:e.pointerId,...projection.current,rise:bar?bodyRise(bar.pull):0,offset:offsetOf(angles),start:new Vector2(e.clientX,e.clientY),
      target:project(jointCenter(j,angles).clone().applyMatrix4(frames.get(j)!)),value:angles[j.axes[0].key]??0};
    pick(j);
    if (j===pelvis) setMoveMode(true);
    notify('');
    edit('begin');
  }
  function move(e:PointerEvent<HTMLButtonElement>,j:Joint) {
    const d=drag.current;
    if (!d || 'axis' in d || d.id!==e.pointerId) return;
    const delta=new Vector2(e.clientX,e.clientY).sub(d.start);
    if (j===pelvis) {
      if (bar) {
        const pull=pullForRise(d.rise-delta.y*d.scale);
        edit(q=>changeBar(q,'pull',pull));
        return;
      }
      const target=d.offset.clone().addScaledVector(d.right,delta.x*d.scale).addScaledVector(d.up,-delta.y*d.scale);
      edit(q=>translate(q,target.round()));
    } else if(goal(j)) {
      const target=d.target.clone().addScaledVector(delta,d.scale);
      edit(q=>moveEnd(q,j,target,d.project,mirror));
    } else {
      const value=d.value-Math.round(delta.y*.65);
      edit(q=>rotate(q,j,0,value,mirror,coupled));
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
  function modeSlider(id:string,label:string,value:number,max:number,unit:string,change:(v:number)=>void,disabled=false) {
    return <div className="pose-mode-axis">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min="0" max={max} value={Math.round(value)}
        disabled={disabled||!ready || (busy && activeAxis!==id) || locked.includes(pelvis.id)}
        onPointerDown={startAxis} onPointerUp={e=>finish(e)}
        onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}
        onChange={e=>{notify('');change(e.target.valueAsNumber);}}/>
      <output htmlFor={id}>{Math.round(value)}{unit}</output>
    </div>;
  }
  function fix(targets:Joint[]) {
    notify('');
    edit(q=>toggleSupport(q,targets));
  }
  function lock(j:Joint) {
    notify('');
    edit(q=>toggleLock(q,j));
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
  return <main className="body-home pose-editor" data-bar={hanging}>
    <header className="pose-top">
      <a href="/" aria-label="전신 탐색으로"><ArrowLeft size={20}/></a>
      <h1>관절 움직이기</h1>
      <button disabled={!state.past.length||busy} aria-label="실행 취소" onClick={()=>{edit('undo');notify('');}}><Undo2/></button>
      <button disabled={!state.future.length||busy} aria-label="다시 실행" onClick={()=>{edit('redo');notify('');}}><Redo2/></button>
      <button disabled={busy} onClick={()=>{beforeBar.current=undefined;edit(()=>neutral);setMoveMode(false);setFocus({...full});notify('');}}><RotateCcw/>초기화</button>
      <button disabled={busy} aria-label="사용 방법" onClick={()=>help.current?.showModal()}><CircleHelp/></button>
    </header>
    <div className="pose-space">
      <section className="body-stage" aria-label="움직이는 전신 골격">
        <AtlasView onCamera={view=>{camera.current=view;}} pose={pose} focus={focus} visible={visible} selected={null}
          onLoad={setItems} onStatus={next=>{
            setStatus(next);
            if(next!=='ready') {drag.current=null;setActiveAxis(undefined);edit('cancel');}
          }} zoomStep={zoom} onSelect={item=>{
            const part=segmentFor(item);
            if (part && !busy) {pick(part.joint);notify('');}
          }}/>
        {ready && <>
          <div className="pose-pins" hidden={!markers}>
            {supports.map(({id})=><span className="pose-contact" key={id} aria-hidden="true"
              ref={el=>{if(el)contacts.current.set(id,el);else contacts.current.delete(id);}}/>)}
            {handles.map(j=><button key={j.id} ref={el=>{if(el)pins.current.set(j.id,el);else pins.current.delete(j.id);}}
              aria-label={displayName(j)+' 조작'} title={displayName(j)} aria-pressed={selected===j}
              className={goal(j)?'pose-goal':j===pelvis?'pose-pelvis':''}
              data-fixed={pinned(j)} data-locked={locked.includes(j.id)} onPointerDown={e=>start(e,j)} onPointerMove={e=>move(e,j)}
              onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}
              onClick={()=>{if(!busy) {pick(j);if(j===pelvis) setMoveMode(true);}}} onKeyDown={e=>{
                if (!busy && ['ArrowUp','ArrowDown'].includes(e.key)) {
                  e.preventDefault();pick(j);
                  const step=e.key==='ArrowUp'?5:-5;
                  if (j===pelvis) {
                    setMoveMode(true);
                    if (bar) edit(q=>changeBar(q,'pull',Math.max(0,Math.min(100,bar.pull+step))));
                    else edit(q=>translate(q,offsetOf(q.pose).add(new Vector3(0,step,0))));
                  } else edit(q=>rotate(q,j,0,(q.pose[j.axes[0].key]??0)+step,mirror,coupled));
                }
              }}/>)}
          </div>
          {state.limited && <p className="pose-limit" role="status">잠금·지지점 또는 관절 범위를 확인하세요</p>}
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
      <div className="pose-modes">
        <div className="pose-switch">
          <button disabled={busy||!ready||hanging} aria-pressed={grounded} onClick={()=>{
            notify('');edit(setFloor);
          }}>발바닥 밀착</button>
          <button disabled={busy||!ready} aria-pressed={hanging} onClick={()=>{
            if (!hanging&&!canHang(state.current)) {
              notify('바닥·지지점과 상체 잠금을 풀고 골반과 몸통의 기울기를 초기화하세요.');
              constraints.current?.showModal();
              return;
            }
            notify('');edit(setBar);
          }}>{hanging?'철봉 놓기':'철봉 잡기'}</button>
        </div>
        {bar && <>
          {modeSlider('grip','손가락 쥐기',bar.grip,100,'%',v=>edit(s=>changeBar(s,'grip',v)),bar.pull>0)}
          {modeSlider('pull','몸 올리기',bar.pull,100,'%',v=>edit(s=>changeBar(s,'pull',v)),bar.grip<100)}
          <p className="pose-bar-tip">{bar.grip<100?'손을 끝까지 쥐면 몸을 올릴 수 있어요.':
            bar.pull?'몸을 내리면 손가락을 펼 수 있어요.':'골반을 위로 끌어 보세요.'}</p>
        </>}
        {grounded && <>
          {modeSlider('sit','앉기',Math.max(0,Math.min(300,heelTravel(floor).y-(angles['offset.y']??0))),300,' mm',
            depth=>edit(s=>translate(s,heelTravel(floor).add(new Vector3(s.pose['offset.x']??0,-depth,-.96*depth)))))}
          {modeSlider('raise','뒤꿈치 들기',floor,maxLift,'°',lift=>edit(s=>liftHeels(s,lift)))}
        </>}
      </div>
      {!hanging && <div className="pose-actions" role="group" aria-label="골반과 지지점">
        <button disabled={!ready||busy} aria-label={translating?'골반 회전':'골반 이동'} onClick={()=>{
          pick(pelvis);setMoveMode(!translating);notify('');
        }}><Move/>{translating?'골반 회전':'골반 이동'}</button>
        {[hands,feet].map((pair,i)=><button key={i} disabled={!ready||busy||(i===1&&grounded)}
          aria-pressed={pair.every(pinned)|| (pair.some(pinned)?'mixed':false)}
          onClick={()=>fix(pair)}>{i?'양발':'양손'} 고정</button>)}
        <button aria-label="개별 고정 설정" title="개별 고정 설정" disabled={!ready||busy}
          onClick={()=>constraints.current?.showModal()}><Settings2/>{locked.length||''}</button>
      </div>}
      {!barDriven && <div className="pose-title"><h2>{selected.group}</h2>
        <button disabled={busy||!ready||frozen} onClick={()=>{
          notify('');
          edit(q=>translating?translate(q,new Vector3()):rotate(q,selected,'reset',0,mirror,coupled));
        }}>{translating?'이동 초기화':'관절 초기화'}</button>
      </div>}
      <div className="pose-pick">
        <select aria-label="관절 선택" value={selected.id} disabled={busy||!ready}
          onChange={e=>{pick(byId.get(e.target.value)!);setMoveMode(false);notify('');}}>
          {groups.map(group=><optgroup key={group} label={group}>
            {joints.filter(j=>j.group===group).map(j=><option key={j.id} value={j.id}>{displayName(j)}{locked.includes(j.id)?' · 잠금':''}</option>)}
          </optgroup>)}
        </select>
        <button className="pose-lock" aria-label="선택 관절 잠금" title={selectedLock?'잠금 해제':'관절 각도 잠금'}
          disabled={busy||!ready||barDriven} aria-pressed={selectedLock} onClick={()=>lock(selected)}>{selectedLock?<Lock/>:<LockOpen/>}</button>
        <label><input type="checkbox" checked={mirror} disabled={busy||!ready}
          onChange={e=>setMirror(e.target.checked)}/>좌우 연동</label>
      </div>
      {barDriven ? <div className="pose-axes pose-driven">
        손목을 선택하고 확대하면 손가락이 봉을 감싸는 모습을 볼 수 있어요.
      </div> : <div className="pose-axes">
        {(translating?travel:selected.axes).map((axis,i)=>{
          const value=Math.round(angles[axis.key]??0);
          return <div className="pose-axis" key={axis.key}>
            <label htmlFor={axis.key}>{axis.label}</label>
            <input type="range" id={axis.key} min={axis.min} max={axis.max} value={value}
              disabled={frozen||!ready || (busy && activeAxis!==axis.key)} aria-valuetext={value+(translating?'mm':'도')}
              onPointerDown={startAxis} onPointerUp={e=>finish(e)}
              onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}
              onChange={e=>{
                const v=e.target.valueAsNumber;notify('');
                edit(q=>translating?translate(q,offsetOf(q.pose).setComponent(i,v)):rotate(q,selected,i,v,mirror,coupled));
              }}/>
            <output htmlFor={axis.key}>{value}{translating?' mm':'°'}</output>
          </div>;
        })}
        {chain ? <p className="pose-chain">
          {chain.base.label} 벌림 {Math.round(angles[chain.base.axes[0].key]??0)}° · 굽힘 {Math.round(angles[chain.base.axes[1].key]??0)}° · {chain.bend.label} {Math.round(angles[chain.bend.axes[0].key]??0)}°
        </p> : selected.axes.length===1 && <p className="pose-hint">
          {bar?'철봉을 잡은 채 다리를 움직일 수 있어요.':grounded?'옆면에서 앉기와 뒤꿈치 들기를 조절하세요.':'양발을 고정하고 골반의 마름모를 끌어 보세요.'}
          <br/>자물쇠를 누르면 선택한 관절의 각도가 잠겨요.</p>}
      </div>}
      {!hanging && selected.part==='shoulder' && <label className="pose-rhythm">
        <input type="checkbox" checked={coupled} disabled={busy||!ready} onChange={e=>setCoupled(e.target.checked)}/>
        벌릴 때 빗장뼈·어깨뼈와 회전 연동
      </label>}
      {!hanging && <div className="pose-tips">
        <strong>{grounded?'발바닥과 뒤꿈치':'발을 딛고 앉아 보세요'}</strong>
        <p>{grounded?'옆면에서 앉기와 뒤꿈치 들기를 조절하세요. 다리는 바닥에 맞춰 움직입니다.':'발바닥 밀착은 발 전체를 바닥에 맞춥니다. 양발 고정은 현재 앞발 한 점씩만 고정합니다.'}</p>
        <p>손목과 발목의 큰 점은 팔과 다리, 작은 점은 각도를 바꿔요. 자물쇠는 선택한 관절의 각도를 잠가요.</p>
      </div>}
      <div className="pose-save">
        <button disabled={!ready||busy} onClick={save}><Save/>자세 저장</button>
        <button disabled={!ready||busy} onClick={restore}><FolderOpen/>불러오기</button>
      </div>
      <p className="pose-notice" role="status">{message||(bar?'철봉 놓기를 누르면 이전 상체 자세로 돌아갑니다.':driven?'발바닥 밀착을 풀면 다리를 개별 조절할 수 있어요.':frozen?'선택한 관절이 잠겼어요. 자물쇠를 눌러 해제하세요.'
        :supports.length?'손바닥·앞발의 한 점을 고정해요. 뒤꿈치는 들릴 수 있어요.'
        :'각도는 모형 조작용이며 실제 가동 범위와 다를 수 있어요.')}</p>
    </aside>
    <dialog ref={constraints} className="body-sheet pose-settings" aria-label="개별 고정 설정">
      <header><h2>개별 고정 설정</h2><button aria-label="닫기" onClick={()=>constraints.current?.close()}><X/></button></header>
      {!canHang(state.current)&&<p role="status">철봉을 잡으려면 바닥·지지점과 상체 잠금을 풀고 골반·허리·등의 기울기를 초기화하세요.</p>}
      <p>손바닥과 앞발의 한 점을 현재 위치에 고정합니다. 각 손발의 방향은 바뀔 수 있습니다.</p>
      <div>{ends.map((j,i)=><button key={j.id} disabled={grounded&&lower(j)} aria-pressed={pinned(j)}
        onClick={()=>fix([j])}>{['오른손','왼손','오른발','왼발'][i]} 고정</button>)}</div>
      <h3>잠근 관절 {locked.length}개</h3>
      <p>잠근 관절은 각도를 유지하며 몸과 함께 움직입니다. 아래에서 개별 잠금을 해제할 수 있어요.</p>
      <div>{locked.map(id=><button key={id} onClick={()=>lock(byId.get(id)!)}>
        <LockOpen/>{displayName(byId.get(id)!)} 해제</button>)}</div>
      <button disabled={!locked.length&&!supports.length&&!grounded} onClick={()=>{
        notify('');edit(q=>({...q,locked:[],supports:[],floor:undefined}));
      }}>모든 고정과 잠금 해제</button>
    </dialog>
    <dialog ref={help} className="body-sheet">
      <header><h2>관절 움직이기</h2><button aria-label="닫기" onClick={()=>help.current?.close()}><X/></button></header>
      <p>뼈나 관절점을 누르거나 목록에서 부위를 고르세요. 작은 점을 위아래로 끌면 첫 번째 각도가 바뀝니다. 슬라이더는 방향키로도 조절할 수 있어요.</p>
      <p>골반의 마름모를 끌면 화면 방향으로 전신이 이동합니다. 골반 이동에서 좌우·높이·앞뒤를 mm로 바꾸고 골반 회전에서 기울기를 바꿀 수 있어요.</p>
      <p>철봉 잡기는 두 팔을 들어 봉에 맞춥니다. 손가락을 쥐고 몸을 올리면 어깨와 팔꿈치가 함께 움직입니다. 철봉을 놓으면 이전 상체 자세로 돌아갑니다.</p>
      <p>발바닥 밀착은 양발을 모형의 바닥 기준에 맞춥니다. 양발 고정은 먼저 풀어 주세요. 앉기를 조절하면 골반이 뒤로 내려갑니다. 뒤꿈치를 들면 발가락이 반대로 굽혀지고 몸이 따라 올라갑니다.</p>
      <p>양손 또는 양발 고정은 현재 위치에 지지점을 둡니다. 설정에서 한쪽씩 고정하거나 풀 수 있어요. 잠금은 해당 관절의 각도를 유지합니다. 골반을 잠그면 이동도 멈춥니다.</p>
      <p>손목과 발목의 큰 점을 끌면 팔이나 다리가 함께 움직입니다. 화면을 기준으로 가까운 자세를 찾으므로 옆면도 확인해 보세요. 양쪽이 겹치면 관절점을 끄고 목록에서 고르세요.</p>
      <p>좌우 연동은 다음에 바꾸는 각도를 반대쪽에도 적용합니다. 자세 저장은 이 브라우저의 저장 한 칸을 덮어씁니다.</p>
      <p>골격만 움직이는 근사 모형입니다. 척추와 발가락 등은 묶어서 움직입니다. 관절 접촉, 균형, 바닥 충돌과 조직 변형은 계산하지 않아 뼈가 겹치거나 벌어질 수 있습니다.</p>
      <p>BodyParts3D, © The Database Center for Life Science · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. 기존 전신 모형의 뼈와 원반을 관절별로 회전합니다.</p>
    </dialog>
  </main>;
}
