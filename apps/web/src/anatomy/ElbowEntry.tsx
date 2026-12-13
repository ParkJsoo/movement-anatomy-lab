import { wristParts, type Part } from './wristParts';
import { wristPath, type WristPath } from './wristPath';
import { createWristPose, supportsWrist } from './wristPose';
import { renderFailure, type RenderFailure } from './webgl';
import { RenderRecovery } from './RenderRecovery';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Hand, Minus, Plus, RotateCcw } from 'lucide-react';
import { createElbowPose, supportsElbow, supportsNeutral, type ElbowPose } from './elbowPose';
import { elbowViewport, type Direction, type JointView, type Overlay, type View } from './elbowViewport';
import { loadMotion, type MotionClip, type Study } from './motion';
import { atlasFor } from './structureLinks';
import './elbow.css';

const biceps = '팔꿈치를 굽히는 데 관여해요. 아래팔을 뒤치는 데도 쓰이지만 여기서는 손 방향별로 따로 만든 자세를 비교해요.';
const elbowParts:Part[] = [
  ['FJ1478','위팔두갈래근 긴갈래','flex',biceps,'biceps-brachii'],
  ['FJ1512','위팔두갈래근 짧은갈래','flex',biceps,'biceps-brachii'],
  ['FJ1486','위팔근','flex','위팔뼈와 자뼈 사이에 있어요. 아래팔을 어느 쪽으로 돌려도 팔꿈치를 굽히는 데 관여해요.','brachialis'],
  ['FJ1487','위팔노근','flex','위팔에서 노뼈 쪽으로 이어져 팔꿈치를 굽히는 데 관여해요.','brachioradialis'],
  ['FJ1477','위팔세갈래근 가쪽갈래','extend','위팔 뒤에서 자뼈 쪽으로 이어져 굽힌 팔꿈치를 펴는 데 관여해요.','triceps-brachii'],
  ['FJ3391','자뼈',null,'새끼손가락 쪽 아래팔뼈예요. 위팔뼈는 고정되고 자뼈와 노뼈가 함께 움직여요.'],
  ['FJ3349','노뼈',null,'엄지손가락 쪽 아래팔뼈예요. 이 모형에서는 자뼈와 함께 움직여요.'],
] as const;
const name = (d: Direction) => d === 'flex' ? '굽히기' : '펴기';
const directions:Direction[] = ['extend','flex'];
const shown = (degrees:number) => {
  if (degrees > 1e-8 && degrees < .05) return '0.1° 미만';
  if (degrees < 75-1e-8 && degrees >= 74.95) return '74.9° 초과';
  return '+' + Number(degrees.toFixed(1)) + '°';
};
function wristAmount(d:number) {
  if (Math.abs(d)<1e-8) return '0°';
  const amount = Math.abs(d);
  return amount<.05 ? '0.1° 미만' : amount<25.95 ? Number(amount.toFixed(1))+'°' :
    amount<26-1e-8 ? '25.9° 초과' : '26°';
}

export function elbowSelection(study:Study, ids:string[]) {
  return elbowParts.find(([id])=>ids.includes(id) && atlasFor(study.clips[0],id) === id)?.[0];
}

type Model = {asset:Pick<MotionClip,'structures'>; pose:ElbowPose|WristPath; index:0|1};
type Cache = { current?: {study:Study; url?:URL; models:Partial<Record<0|1,Model>>} };
interface Entry {
  study:Study; url?:URL; clip?:MotionClip; second?:MotionClip; frame?:number; selected?:string | null;
  pause?:()=>void; onReturn?:()=>void; other?:boolean; autoOpen?:boolean;
}
export function JointEntry(props:Entry) {
  const cache = useRef<Cache['current']>(undefined);
  // A native fullscreen exit must not recreate the portal and reset the pose.
  const [mount,setMount] = useState<Element|null>(()=>props.autoOpen ? document.body : null);
  const hand=supportsWrist(props.study);
  if ((!hand && !supportsElbow(props.study)) || !props.url) return null;
  const joint=hand?'손목':'팔꿈치';
  return <>
    <button className="elbow-entry" aria-haspopup="dialog" onClick={() => {props.pause?.(); setMount(document.fullscreenElement ?? document.body);}}>
      <Hand size={17} aria-hidden />{joint} 직접 움직이기
    </button>
    {mount && createPortal(<JointDialog {...props} cache={cache} close={()=>{setMount(null); props.onReturn?.();}} />, mount)}
  </>;
}

function JointDialog({study,clip,url,frame=0,selected,close,other,cache,second}:Entry & {close:()=>void; cache:Cache}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error,setError] = useState('');
  const [attempt,retry] = useState(0);
  const hand=supportsWrist(study);
  const joint=hand?'손목':'팔꿈치';
  const both = !hand && supportsNeutral(study);
  const [target,request] = useState<0|1>(other && both ? 1 : 0);
  const [model,setModel] = useState<Model>();
  const pending = model?.index !== target;
  function choose(index:0|1) {
    if (target===index && error) retry(n=>n+1);
    setError('');
    request(index);
  }
  useLayoutEffect(()=>{
    const node = dialog.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  useEffect(()=>{
    const controller = new AbortController();
    const signal = controller.signal;
    async function prepare() {
      // Retain only the checked poses and topology while this entry is mounted.
      if (cache.current?.study !== study || cache.current.url !== url)
        cache.current = {study,url,models:{}};
      const models = cache.current.models;
      const found = models[target];
      if (found) { setModel(found); return; }
      if (hand) {
        // Motion playback uses both verified clips. A direct link verifies
        // both before enabling drag across their shared neutral surface.
        const [flex,extend]=await Promise.all([
          clip ?? loadMotion(study.clips[0],url!,signal),
          second ?? loadMotion(study.clips[1],url!,signal),
        ]);
        if (signal.aborted) return;
        const pose=wristPath(createWristPose(flex),createWristPose(extend));
        const ready:Model={asset:{structures:flex.structures},pose,index:0};
        models[0]=ready;
        setModel(ready);
        return;
      }
      const asset = (target ? second : clip) ?? await loadMotion(study.clips[target],url!,signal);
      if (signal.aborted) return;
      const ready = {asset:{structures:asset.structures},pose:createElbowPose(asset),index:target};
      models[target] = ready;
      setModel(ready);
    }
    prepare().catch(e=>{
      if (!signal.aborted) setError(e instanceof Error ? e.message : '자료를 열 수 없습니다.');
      controller.abort();
    });
    return ()=>controller.abort();
  },[clip,second,study,url,attempt,target,hand]);
  function leave() {
    // Consume a direct link synchronously, before search can unmount the entry.
    dialog.current?.close();
    close();
  }
  return <dialog ref={dialog} className="elbow-dialog" aria-label={joint+' 직접 움직이기'}
    onCancel={e=>{e.preventDefault();leave();}}>
    <header>
      <div><h2>오른쪽 {joint}</h2>{!both && <span>{hand?'굽힘과 폄':'손바닥 위'}</span>}</div>
      <button onClick={leave}><ArrowLeft size={17}/>원래 장면으로</button>
    </header>
    {both && <div className="hand-options" role="group" aria-label="같은 굽힘에서 손 방향 비교">
      {([0,1] as const).map(i=><button key={i} aria-pressed={model?.index===i} onClick={()=>choose(i)}>
        {i ? '엄지 위에 가까움' : '손바닥 위'}</button>)}
      <small>굽힘은 유지하고 손 방향만 바꿔 봐요. 두 자세 사이의 회전은 생략했어요.</small>
    </div>}
    {other && !both && !hand && <p className="elbow-other">직접 조작은 손바닥 위 조건으로 열었어요. 돌아가면 원래 손 방향과 자세가 복원돼요.</p>}
    {error ? <div className="joint-progress" role="alert"><p>{error}</p>
      <button onClick={()=>{setError(''); retry(n=>n+1);}}>자료 다시 불러오기</button>
      {model && <button onClick={()=>choose(model.index)}>전환 취소</button>}</div> :
      pending && <div className="joint-progress" role="status">오른쪽 {joint}의 뼈와 근육을 불러오는 중…
        {model && <button onClick={()=>choose(model.index)}>전환 취소</button>}</div>}
    {model && <JointStudio {...model} initial={model.pose.angleAt(frame,other ? 1 : 0)} selected={selected} />}
    <footer>{study.attributions.map(a=><span key={a.source}><a href={a.source} target="_blank" rel="noreferrer">{a.credit}</a>
      {' · '}<a href={a.licenseUrl} target="_blank" rel="noreferrer">{a.license}</a> </span>)}· 모형의 뼈 회전과 근육 표면을 각도에 맞춰 재구성했습니다.</footer>
  </dialog>;
}

type StudioProps = Model & {initial:number; selected?:string|null};
function JointStudio({asset,pose,initial,selected,index}:StudioProps) {
  const hand='handleAt' in pose;
  const parts=useMemo(()=>hand ? wristParts(asset) : elbowParts,[asset,hand]);
  const min=hand ? -pose.limit : 0, max=hand ? pose.limit : 75;
  const joint=hand?'손목':'팔꿈치';
  const [degrees,change] = useState(initial);
  const movement=hand && degrees<0 ? '폄' : hand && !degrees ? '중립' : '굽힘';
  const amount=hand ? wristAmount(degrees) : shown(degrees);
  const [id,setId] = useState(selected ?? '');
  const [fade,setFade] = useState(false);
  const [preview,show] = useState<Direction|null>(null);
  const [hover,setHover] = useState<Direction|null>(null);
  const [hint,setHint] = useState(false);
  const [overlay,setOverlay] = useState<Overlay>();
  const [error,setError] = useState<RenderFailure|null>(null);
  const [cpu,setCpu] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const camera = useRef<JointView>(undefined);
  const runtime = useRef<ReturnType<typeof elbowViewport> | null>(null);
  const [part,,direction,note,reference] = parts.find(([key])=>key===id) ?? parts[0];
  const pick = (next:string)=>{ setId(next); show(null); setHint(false); };
  const marker = useId();
  const controls = useRef<HTMLDivElement>(null);
  function reveal() {
    const dialog=controls.current?.closest('dialog');
    if (dialog && dialog.scrollTop>0) dialog.scrollTop=0;
  }
  function selectPart(next:string) {
    pick(next);
    reveal();
  }
  const state = {degrees,id:part,fade,preview:hover ?? preview};
  useLayoutEffect(()=>{
    if (error) return;
    try {
      const instance = elbowViewport(host.current!,asset,pose,state,{
        change:value=>{show(null);change(value);},pick,hint:()=>setHint(true), overlay:setOverlay,lost:()=>{ setOverlay(undefined); setError('lost'); },
      },camera.current,index);
      setCpu(instance.cpu);
      runtime.current = instance;
      return ()=>{ camera.current=instance.snapshot(); instance.dispose(); runtime.current=null; };
    } catch (e) { setError(renderFailure(e)); }
  },[asset,pose,error,index]);
  useLayoutEffect(()=>{ runtime.current?.update(state); },[degrees,part,preview,fade,hover]);
  function view(preset:View) {
    setHint(false); show(null); runtime.current?.view(preset);
  }
  function adjust(by:number) {
    show(null);
    change(value=>Math.min(max,Math.max(min,Math.round(value*10+by*10)/10)));
  }
  if (error) return <div role="alert" className="elbow-message">
    <RenderRecovery reason={error} retry={()=>setError(null)} />
    <p>원래 장면은 그대로 유지됩니다.</p>
  </div>;
  return <div className="elbow-grid" data-joint={hand?"wrist":"elbow"} ref={controls}>
    <div className="elbow-work">
      <div className="elbow-figure">
        <div className="elbow-stage" ref={host} data-ready={!!overlay}>
          {overlay && <>
            <svg aria-hidden className="elbow-arcs">
              {!overlay.flat && <>
                <path d={overlay.track} fill="none" stroke="#416a6788" strokeDasharray="3 5" strokeWidth="1.6"/>
                {directions.map(d=>{
                  if ((d==='flex' && degrees>=max-1e-8) || (d==='extend' && degrees<=min+1e-8)) return null;
                  const active=d===direction;
                  const color=active?'#007465':'#496960';
                  const key=marker+d;
                  return <g key={d} data-direction={d}>
                    <defs><marker id={key} viewBox="0 0 10 10" markerWidth={active?15:11} markerHeight={active?15:11}
                      markerUnits="userSpaceOnUse" orient="auto" refX="9" refY="5"><path d="M0 0L10 5L0 10Z" fill={color}/></marker></defs>
                    <path d={overlay[d]} fill="none" strokeWidth={active?4.5:2} stroke={color} markerEnd={'url(#'+key+')'}/>
                  </g>;
                })}
              </>}
              <circle cx={overlay.pivot.x} cy={overlay.pivot.y} r="4" fill="#284c43" stroke="white" strokeWidth="2"/>
            </svg>
            <div data-wrist="" data-bone={hand && !direction} role="slider" aria-label={hand?'손을 끌어 손목 굽힘과 폄 조절':'손목을 끌어 팔꿈치 굽힘 조절'} tabIndex={0}
              aria-valuenow={+degrees.toFixed(2)} aria-valuemin={min} aria-valuemax={max} aria-valuetext={movement+' '+amount}
              style={{left:overlay.wrist.x,top:overlay.wrist.y}} onKeyDown={event=>{
                const step=event.shiftKey?5:1;
                const by:Record<string,number>={ArrowRight:step,ArrowUp:step,ArrowLeft:-step,ArrowDown:-step,Home:min-max,End:max-min};
                if (Object.hasOwn(by,event.key)) { event.preventDefault(); adjust(by[event.key]); }
              }}><Hand size={20} aria-hidden /></div>
          </>}
        </div>
        <div className="elbow-degree"><span>시작 자세에서</span><strong>{amount}</strong> {movement}</div>
        <div className="elbow-role">{direction ? name(direction)+'를 도와요' : hand ? '손뼈의 이동 경로' : '아래팔뼈의 이동 경로'}</div>
        <div className="elbow-zoom">
          <button aria-label="모형 확대" onClick={()=>runtime.current?.zoom(1.22)}><Plus size={18}/></button>
          <button aria-label="모형 축소" onClick={()=>runtime.current?.zoom(1/1.22)}><Minus size={18}/></button>
        </div>
      </div>
        {(hint || overlay?.flat) && <button className="elbow-hint" onClick={()=>view('side')}>이 각도에선 끌기 어려워요 · 옆에서 조작</button>}
      <div className="elbow-views">
        <button onClick={()=>view('side')}><RotateCcw size={15}/>옆에서 조작</button>
        <button onClick={()=>view('oblique')}>비스듬히</button>
        <button onClick={()=>view('back')}>뒤</button>
        <button onClick={()=>view('joint')}>관절 확대</button>
      </div>
    </div>
    <section className="elbow-panel" aria-label={joint+' 조절'}>
      <p className="elbow-instruction">{hand?'손 고리·근육·손뼈를 끌어 보세요.':'손목 고리·근육·아래팔뼈를 끌어 보세요.'} <br/>빈 곳을 끌면 시점이 돌아가요.</p>
      <div className="elbow-steps">
        <button onClick={()=>adjust(-1)} disabled={degrees<=min+1e-8}>−1° 펴기</button>
        <button onClick={()=>{change(0); show(null);}}>{hand?'중립 0°':'시작 자세'}</button>
        <button onClick={()=>adjust(1)} disabled={degrees>=max-1e-8}>+1° 굽히기</button>
      </div>
      <label>같은 자세에서 구조 바꾸기
        <select aria-label={joint+' 구조 선택'} value={part} onChange={e=>selectPart(e.target.value)}>
          {parts.map(([id,title])=><option key={id} value={id}>{title}</option>)}
        </select>
      </label>
      <div className="elbow-actions">
        {directions.map(d=><button key={d} aria-pressed={preview===d}
          onPointerEnter={e=>{if(e.pointerType==='mouse') setHover(d);}} onPointerLeave={()=>setHover(null)}
          onClick={()=>{setHover(null);show(preview===d ? null : d);}} className={direction===d?'assists':''}>
          {name(d)} 끝 {hand?'26°':d==='flex'?'+75°':'0°'}</button>)}
      </div>
      <div className="elbow-description" aria-live="polite">
        <p>{note} {reference && <a href={'https://rad.uw.edu/muscle-atlas/'+reference} target="_blank" rel="noreferrer">근거 ↗</a>}</p>
      </div>
      <button className="elbow-fade" aria-pressed={fade} onClick={()=>{setFade(!fade);reveal();}}>
        {fade?'주변 구조 원래대로':overlay?.covered?'선택한 구조 찾기 · 주변 흐리기':'주변 구조 흐리기'}
      </button>
      {cpu && <details className="cpu-mode">
        <summary>CPU로 3D 표시 중</summary>
        WebGL 2를 사용할 수 없어 같은 모형을 CPU로 그려요. 조명이 단순해지고 동작이 느릴 수 있어요.
        Chrome 설정의 시스템에서 그래픽 가속 사용 여부를 확인해 보세요.
      </details>}
      <p className="elbow-limits">끝 자세 버튼으로 옅은 뼈를 따로 볼 수 있어요. 굵은 화살표는 근육이 돕는 방향을 나타내요. 힘이나 근활성도는 측정하지 않아요. {hand?'아래팔을 고정한 모형이에요. 셋째 손허리뼈의 방향 변화를 양쪽 26°까지 표시하며 개인의 가동 한계가 아니에요. 연골과 손가락의 개별 움직임은 생략했어요.':'어깨와 아래팔의 회전은 고정되며 +75°는 이 모형에서 준비한 범위예요.'}</p>
    </section>
  </div>;
}
