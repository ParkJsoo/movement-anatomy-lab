import { LicenseLink } from '../LicenseLink';
import { LoadComparison, LoadSummary } from './LoadComparison';
import { examplePair, type Pair } from './jointLoad';
import { createHandPose } from './handPose';
import { createHandIK } from './handIK';
import { HandControls, HandHandle, HandReading, type Goal } from './HandTarget';
import { bounds, type ExtraPath } from './jointPath';
import { createForearmTurn } from './forearmTurn';
import { createDeviation } from './wristDeviation';
import { attachmentGuide } from './attachmentGuide';
import { wristParts, type Part } from './wristParts';
import { wristPath, type WristPath } from './wristPath';
import { createWristPose, supportsWrist, wristFixed } from './wristPose';
import { renderFailure, type RenderFailure } from './webgl';
import { RenderRecovery } from './RenderRecovery';
import { type ReactNode, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowLeftRight, Hand, Minus, Plus, RotateCcw } from 'lucide-react';
import { createElbowPose, supportsElbow, supportsNeutral, type ElbowPose } from './elbowPose';
import { elbowViewport, type Direction, type JointView, type Overlay, type View } from './elbowViewport';
import { loadMotion, matchingFrame, type ClipPair, type MotionClip, type Study } from './motion';
import { atlasFor } from './structureLinks';
import './elbow.css';

const biceps = '팔꿈치를 굽히는 데 관여해요. 아래팔을 뒤치는 데도 쓰이지만 여기서는 손 방향별로 따로 만든 자세를 비교해요.';
const turnNotes:Record<string,string>={
  FJ1478:'아래팔을 뒤치는 데 관여해요. 노뼈를 따라 움직이는 힘줄을 살펴보세요.',
  FJ1512:'긴갈래와 함께 아래팔을 뒤치는 데 관여해요. 모형에서는 짧은갈래를 고정하고 긴갈래에 공통 힘줄을 포함했어요.',
  FJ1486:'자뼈에 붙는 위팔근과 그 곁을 지나는 위팔두갈래근의 움직임을 비교해 보세요.',
  FJ1487:'손목에 가까운 노뼈 쪽 부착부가 노뼈와 함께 움직여요.',
  FJ1477:'자뼈 쪽으로 이어져요. 팔꿈치를 편 채 아래팔만 돌릴 때 위치를 살펴보세요.',
  FJ3391:'이 모형에서는 자뼈를 고정해요. 노뼈가 돌아가는 모습을 비교해 보세요.',
  FJ3349:'노뼈의 손목 쪽 끝이 자뼈 주변을 따라 움직여요.',
};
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

// Extend the thumb's lever for touch input without changing any vertex.
function turnControl(turn:ReturnType<typeof createForearmTurn>):ExtraPath {
  const handleAt=(a:number)=>turn.pivot.clone().lerp(turn.handleAt(a),2.25);
  return {...turn,kind:'turn',wrist:handleAt(0),handleAt};
}

type Model = {
  asset:Pick<MotionClip,'structures'|'identity'|'frameCount'>;
  pose:ElbowPose|WristPath;
  extra?:ExtraPath;
  arm?:ReturnType<typeof createHandPose>;
  index:0|1;
};
type Cache = { current?: {study:Study; url?:URL; models:Partial<Record<0|1,Model>>} };
export type ExplorePose = {angle:number; selected:string|null};
type TiltEntry = {angle:number; variant:0|1};
interface Entry {
  visit?: { open: boolean; enter: () => void; close: () => void };
  fromRegion?:boolean; initialTilt?:TiltEntry;
  preview?:ReactNode; explore?:boolean; resume?:ExplorePose; onPose?:(pose:ExplorePose)=>void;
  loadPair?:(signal:AbortSignal)=>Promise<ClipPair>;
  study:Study; url?:URL; clip?:MotionClip; second?:MotionClip; frame?:number; selected?:string | null;
  pause?:()=>void; onReturn?:()=>void; other?:boolean; autoOpen?:boolean; startReach?:boolean;
}
export function JointEntry(props:Entry) {
  const cache = useRef<Cache['current']>(undefined);
  // A native fullscreen exit must not recreate the portal and reset the pose.
  const [mount,setMount] = useState<Element|null>(()=>props.autoOpen ? document.body : null);
  const press=useRef<[number,number]|null>(null);
  const hand=supportsWrist(props.study);
  if ((!hand && !supportsElbow(props.study)) || !props.url) return null;
  const joint=hand?'손목':'팔꿈치';
  const action = props.explore ? '오른쪽 '+joint+' 움직이기' :
    props.initialTilt ? '별도 모형에서 조작 · '+(props.initialTilt.variant===0?'엄지 쪽':'새끼 쪽') : joint+' 직접 움직이기';
  const host = props.visit ? (props.visit.open ? document.body : null) : mount;
  function enter() {
    props.pause?.();
    if (props.visit) props.visit.enter();
    else setMount(document.fullscreenElement ?? document.body);
  }
  function close() {
    if (props.visit) props.visit.close();
    else setMount(null);
    props.onReturn?.();
  }
  return <>
    <button className={props.preview ? "discovery-cover joint-cover" : "elbow-entry"} aria-haspopup="dialog" onPointerDown={event=>{
        if (props.explore) press.current=[event.clientX,event.clientY];
      }}
      onPointerMove={event=>{
        const start=press.current;
        if (start && Math.hypot(start[0]-event.clientX,start[1]-event.clientY)>7) press.current=null;
      }}
      onPointerCancel={()=>{press.current=null;}}
      onClick={event=>{if (!props.explore || !event.detail || press.current) enter();}}>
      {props.preview}
      <span className="joint-action"><Hand size={17} aria-hidden />{action}</span>
    </button>
    {host && createPortal(<JointDialog {...props} cache={cache} close={close} />, host)}
  </>;
}

function JointDialog({explore,fromRegion,resume,onPose,preview,autoOpen,startReach,initialTilt,study,clip,url,frame=0,selected,close,other,cache,second,loadPair}:Entry & {close:()=>void; cache:Cache}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error,setError] = useState('');
  const [attempt,retry] = useState(0);
  const hand=supportsWrist(study);
  const exploreArm=explore && !hand;
  const returnLabel=explore ? fromRegion ? '선택 부위로' : '전신으로' : preview ? '첫 화면으로' : '원래 장면으로';
  const joint=hand?'손목':'팔꿈치';
  const both = !hand && supportsNeutral(study);
  const [target,request] = useState<0|1>(other && both ? 1 : 0);
  const [model,setModel] = useState<Model>();
  const pending = model?.index !== target;
  const [mode,setMode]=useState<'base'|'extra'|'reach'>(startReach?'reach':initialTilt!==undefined?'extra':'base');
  const previousIndex=useRef<0|1>(target);
  const active=mode!=='base' && model?.index===0;
  const linked=active && mode==='reach';
  const loadLink=!explore && !!autoOpen && new URLSearchParams(location.search).get('load')==='compare';
  const [compare,setCompare]=useState(loadLink);
  const loadAvailable=model && (!active || linked);
  function toggleLoad() {
    setCompare(!compare);
    const node=dialog.current!;
    if (exploreArm) {
      node.querySelector('.elbow-panel')?.scrollTo(0,0);
    } else if (!compare && window.matchMedia('(max-width:920px)').matches) {
      node.querySelector('.elbow-panel')?.scrollIntoView({block:'start'});
    } else node.scrollTop=0;
  }
  function choose(index:0|1,next:typeof mode='base') {
    setMode(next);
    if (next!=='base' && !active && model) previousIndex.current=model.index;
    if (target===index && error) retry(n=>n+1);
    setError('');
    request(index);
    const loaded=cache.current?.models[index];
    if (loaded) setModel(loaded);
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
        // Only enable bidirectional drag after verifying both sides.
        const [flex,extend]=loadPair ? await loadPair(signal) : await Promise.all([
          clip ?? loadMotion(study.clips[0],url!,signal),
          second ?? loadMotion(study.clips[1],url!,signal),
        ]);
        if (signal.aborted) return;
        const pose=wristPath(createWristPose(flex),createWristPose(extend));
        const ready:Model={asset:{structures:flex.structures,identity:flex.identity,frameCount:flex.frameCount},pose,index:0,
          extra:{kind:'deviation',...createDeviation(flex)}};
        models[0]=ready;
        setModel(ready);
        return;
      }
      const asset = (target ? second : clip) ?? (loadPair
        ? (await loadPair(signal))[target] : await loadMotion(study.clips[target],url!,signal));
      if (signal.aborted) return;
      const pose=createElbowPose(asset);
      const ready:Model = {asset:{structures:asset.structures,identity:asset.identity,frameCount:asset.frameCount},pose,index:target,
        arm:target===0 ? createHandPose(asset,pose) : undefined,
        extra:target===0 ? turnControl(createForearmTurn(asset)) : undefined};
      models[target] = ready;
      setModel(ready);
    }
    prepare().catch(e=>{
      if (!signal.aborted) setError(e instanceof Error ? e.message : '자료를 열 수 없습니다.');
      controller.abort();
    });
    return ()=>controller.abort();
  },[clip,second,study,url,attempt,target,hand,loadPair]);
  function leave() {
    // Consume a direct link synchronously, before search can unmount the entry.
    dialog.current?.close();
    close();
  }
  // A legacy elbow edition may allow direct input only on its first clip.
  const inputFrame = other && !both && !hand && second && model
    ? matchingFrame(study.clips[1].starts, second.frameCount, study.clips[0].starts, model.asset.frameCount, frame)
    : frame;
  // A visit can restore the palm-up flexion pose only. Never treat a
  // forearm turn, wrist or linked hand target as an elbow angle.
  const saved=exploreArm && model?.index===0 && !active && resume &&
    Number.isFinite(resume.angle) && resume.angle>=0 && resume.angle<=75 ? resume : undefined;
  const credits=<footer>{study.attributions.map(a=><span key={a.source}><a href={a.source} target="_blank" rel="noreferrer">{a.credit}</a>
      {' · '}<a href={a.licenseUrl} target="_blank" rel="noreferrer">{a.license}</a> </span>)}· 모형의 뼈 회전과 근육 표면을 각도에 맞춰 재구성했습니다. <LicenseLink /></footer>;
  const modes=<>
    {model && <div className="joint-paths" role="group" aria-label="움직임 선택">
      <button aria-pressed={!active} onClick={()=>choose(active ? previousIndex.current : model.index)}>굽힘·폄</button>
      <button aria-pressed={active && !linked} onClick={()=>choose(0,'extra')}>{hand?'좌우 기울이기':'아래팔 돌리기'}</button>
      {!hand && <button aria-pressed={linked} onClick={()=>choose(0,'reach')}>손끝 목표</button>}
    </div>}
    {both && !active && <div className="hand-options" role="group" aria-label="같은 굽힘에서 손 방향 비교">
      {([0,1] as const).map(i=><button key={i} aria-pressed={model?.index===i} onClick={()=>choose(i)}>
        {i ? '엄지 위에 가까움' : '손바닥 위'}</button>)}
    </div>}
  </>;
  return <dialog ref={dialog} className="elbow-dialog" data-explore-arm={exploreArm || undefined} aria-label={joint+' 직접 움직이기'}
    onCancel={e=>{e.preventDefault();leave();}}>
    <header>
      {explore && <button onClick={leave}><ArrowLeft size={17} aria-hidden/>{returnLabel}</button>}
      <div><h2>오른쪽 {joint}</h2></div>
      <div className="joint-tools">
        {loadAvailable && <button className="load-toggle" aria-pressed={compare} onClick={toggleLoad}>
          <ArrowLeftRight size={16} aria-hidden/>부하 비교</button>}
        {!explore && <button onClick={leave}><ArrowLeft size={17}/>{returnLabel}</button>}
      </div>
    </header>
    {!exploreArm && modes}
    {hand && active && <p className="wrist-model-note">굽힘·폄 모형을 기울여요. 기울이기 재생 장면과는 손목뼈 배열과 힘줄 경로가 달라요.</p>}
    {other && !both && !hand && <p className="elbow-other">직접 조작은 손바닥 위 조건으로 열었어요. 돌아가면 원래 손 방향과 자세가 복원돼요.</p>}
    {error ? <div className="joint-progress" role="alert"><p>{error}</p>
      <button onClick={()=>{setError(''); retry(n=>n+1);}}>자료 다시 불러오기</button>
      {model && <button onClick={()=>choose(model.index)}>전환 취소</button>}</div> :
      pending && <div className="joint-progress" role="status">오른쪽 {joint}의 뼈와 근육을 불러오는 중…
        {model && <button onClick={()=>choose(model.index)}>전환 취소</button>}</div>}
    {model && <JointStudio {...model} initialTilt={initialTilt?.angle} explorer={exploreArm ? {modes,credits,onPose} : undefined}
      compare={compare && !!loadAvailable} alternate={active && !linked} linked={linked}
      initial={saved ? saved.angle : loadLink && !hand ? 40 : model.pose.angleAt(inputFrame,other ? 1 : 0)}
      selected={saved ? saved.selected : selected} />}
    {!exploreArm && credits}
  </dialog>;
}

type StudioProps = Model & {explorer?:{modes:ReactNode; credits:ReactNode; onPose?:Entry['onPose']}; compare:boolean; linked:boolean; alternate:boolean; initial:number; initialTilt?:number; selected?:string|null};
function JointStudio({explorer,compare,asset,pose:base,initial,initialTilt,selected,index,extra,alternate,arm,linked}:StudioProps) {
  const hand='handleAt' in base;
  const path=alternate ? extra : undefined;
  const turn=path?.kind==='turn';
  const tilt=path?.kind==='deviation';
  const pose=path ?? base;
  const parts=useMemo(()=>hand ? wristParts(asset) : elbowParts,[asset,hand]);
  const {min,max}=bounds(pose);
  const joint=hand?'손목':'팔꿈치';
  const [bend,setBend]=useState(initial);
  const [angle,setAngle]=useState(initialTilt ?? 0);
  const [goal,setGoal]=useState<Goal>();
  const solver=useMemo(()=>arm && createHandIK(arm),[arm]);
  const reach=useMemo(()=>{
    if (!linked || !arm || !solver) return;
    const point=goal ?? arm.tipAt(bend,0);
    return {pose:arm,goal:point,result:solver.solve(point.y,point.z)};
  },[arm,solver,linked,goal,bend]);
  const degrees=reach ? reach.result.elbow : path ? angle : bend;
  const change=path ? setAngle : setBend;
  const label=(d:Direction)=>turn ? d==='flex'?'엎치기':'뒤치기' :
    tilt ? d==='flex'?'엄지 쪽':'새끼 쪽' : name(d);
  const movement=path ? degrees===0 ? turn?'시작':'중립' : turn?'엎침':label(degrees>0?'flex':'extend') : hand && degrees<0 ? '폄' : hand && !degrees ? '중립' : '굽힘';
  const modelRange=tilt ? '새끼 '+Math.abs(min)+'° · 엄지 '+max+'°' : hand ? '양쪽 '+max+'°' : min+'~'+max+'°';
  const amount=path ? Math.abs(degrees)>0 && Math.abs(degrees)<.05 ? '0.1° 미만' : Number(Math.abs(degrees).toFixed(1))+'°' : hand ? wristAmount(degrees) : shown(degrees);
  const [id,setId] = useState(selected ?? '');
  const [fade,setFade] = useState(false);
  const [preview,show] = useState<Direction|null>(null);
  const [hover,setHover] = useState<Direction|null>(null);
  const [hint,setHint] = useState(false);
  const [overlay,setOverlay] = useState<Overlay>();
  const [error,setError] = useState<RenderFailure|null>(null);
  const inspecting=overlay?.focus!==undefined;
  const [cpu,setCpu] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const camera = useRef<{reach?:JointView; base?:JointView; extra?:JointView}>({});
  const slot=linked?'reach':path?'extra':'base';
  const side=turn?'회전 시점':tilt?'정면에서 조작':'옆에서 조작';
  const runtime = useRef<ReturnType<typeof elbowViewport> | null>(null);
  const current = parts.find(([key])=>key===id) ?? (explorer ? undefined : parts[0]);
  const part=current?.[0] ?? '';
  const action=current?.[2], info=current?.[3], reference=current?.[4];
  const remember=explorer?.onPose;
  useLayoutEffect(()=>{
    if (index===0 && slot==='base') remember?.({angle:bend,selected:part || null});
  },[index,slot,bend,part,remember]);
  const [pair,setPair]=useState<Pair>(()=>examplePair('motion',action));
  const poseLabel=joint+' '+movement+' '+amount+(reach ? ' · 손목 '+wristAmount(reach.result.wrist) :
    hand ? '' : index ? ' · 엄지 위에 가까움' : ' · 손바닥 위');
  const direction=turn ? (part==='FJ1478' || part==='FJ1512' ? 'extend' : null) :
    tilt && action ? (['FJ1496','FJ1489','FJ1490'].includes(part)?'flex':'extend') : action;
  const note=linked && info===biceps ? '팔꿈치를 굽히는 데 관여해요. 손목만 움직일 때는 이 근육의 모양이 유지돼요.' : turn ? turnNotes[part] : tilt && direction ?
    '손을 '+(direction==='flex'?'엄지손가락 쪽(노쪽)':'새끼손가락 쪽(자쪽)')+'으로 기울이는 데 관여해요.' : info;
  const guide=useMemo(()=>attachmentGuide(asset,part),[asset,part]);
  const [trace,setTrace]=useState(false);
  const pick = (next:string)=>{
    if (explorer) controls.current?.querySelector('.elbow-panel')?.scrollTo(0,0);
    if (!next) {setFade(false); setTrace(false);}
    setId(next); show(null); setHint(false);
  };
  const marker = useId();
  const rangeId = useId();
  const controls = useRef<HTMLDivElement>(null);
  const lostGrip = !reach && !inspecting && overlay?.outside && !overlay.moving;
  // Switching between an inline hint and an overlay changes the viewport
  // height, which can put the grip back across the visibility threshold.
  const sideHint = !reach && !inspecting && (hint || overlay?.flat);
  function gestureHint() {
    if (lostGrip) return '고리 다시 보기를 눌러 조작 시점으로 돌아가세요.';
    if (reach) {
      if (inspecting) return '목표 방향과 거리를 바꿔 보세요.';
      return overlay && !overlay.reach ? '목표 고리 다시 보기를 눌러 보세요.' : '손끝 고리를 끌어 팔꿈치와 손목을 움직여 보세요.';
    }
    if (inspecting) return '아래 막대를 밀어 각도를 바꿔 보세요.';
    if (hint || overlay?.flat) return '아래에서 ‘'+side+'’ 버튼을 눌러 보세요.';
    if (turn) return '엄지 쪽 고리를 끌어 아래팔을 돌려 보세요.';
    if (tilt) return '손의 고리를 끌어 손목을 기울여 보세요.';
    if (explorer) return '손목 고리를 끌어 굽히고 펴 보세요.';
    return hand ? '손의 고리를 끌어 손목을 굽히고 펴 보세요.' : '손목 고리를 끌어 팔꿈치를 굽히고 펴 보세요.';
  }
  function reveal() {
    const dialog=controls.current?.closest('dialog');
    if (dialog && dialog.scrollTop>0) dialog.scrollTop=0;
  }
  function selectPart(next:string) {
    pick(next);
    reveal();
  }
  const state = {reach,degrees,id:part,fade,previewOnly:!!explorer,preview:hover ?? preview,guide:trace && guide ? guide : undefined};
  useLayoutEffect(()=>{
    setHint(false); show(null);setHover(null);setOverlay(undefined);
  },[slot]);
  useLayoutEffect(()=>{
    if (error) return;
    try {
      const instance = elbowViewport(host.current!,asset,pose,state,{
        goal:setGoal, change:value=>{show(null);change(value);},pick,hint:()=>setHint(true), overlay:setOverlay,lost:()=>{ setOverlay(undefined); setError('lost'); },
      },camera.current[slot],index);
      setCpu(instance.cpu);
      runtime.current = instance;
      return ()=>{ camera.current[slot]=instance.snapshot(); instance.dispose(); runtime.current=null; };
    } catch (e) { setError(renderFailure(e)); }
  },[asset,pose,error,index,slot]);
  useLayoutEffect(()=>{ runtime.current?.update(state); },[reach,degrees,part,preview,fade,hover,trace,guide]);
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
  const limits=<>
      {reach ? <p className="elbow-limits">위팔과 손가락 자세를 고정하고 팔꿈치 0~75°, 손목 0~26° 굽힘만 연결했어요. 손목을 움직이는 근육과 힘줄은 생략했어요. 이 범위는 개인의 가동 범위를 뜻하지 않아요.</p> :
      <p className="elbow-limits">끝 자세 버튼으로 옅은 뼈를 따로 볼 수 있어요. 굵은 화살표는 근육이 돕는 방향을 나타내요. 힘이나 근활성도는 측정하지 않아요. {path?'두 움직임은 따로 조절해요. '+(turn?'자뼈를 고정하고 노뼈와 손이 돌아가는 구간만 보여 줘요. 엎침근은 생략했어요.':'손목뼈마다 회전과 이동이 달라요. 손가락은 함께 움직여요.')+' 표시한 범위는 모형에서 확인한 구간이에요.':hand?'아래팔을 고정한 모형이에요. 셋째 손허리뼈의 방향 변화를 양쪽 26°까지 표시하며 개인의 가동 한계가 아니에요. 연골과 손가락의 개별 움직임은 생략했어요.':'어깨와 아래팔의 회전은 고정되며 +75°는 이 모형에서 준비한 범위예요.'}</p>}
  </>;
  const actions=<>
      {!reach && <div className="elbow-actions">
        {directions.map(d=><button key={d} aria-pressed={preview===d}
          onPointerEnter={e=>{if(e.pointerType==='mouse') setHover(d);}} onPointerLeave={()=>setHover(null)}
          onClick={()=>{setHover(null);show(preview===d ? null : d);}} className={direction===d?'assists':''}>
          {label(d)} 끝 {path?Math.abs(d==='flex'?max:min)+'°':hand?'26°':d==='flex'?'+75°':'0°'}</button>)}
      </div>}
  </>;
  // Keep the number outside the patch even when the forearm is horizontal.
  const endLabel = overlay?.insertion
    ? Math.max(30, ...overlay.insertion.map(p => p.x - overlay.guide[overlay.guide.length-1].x + 17))
    : 30;
  return <div className="elbow-grid" data-joint={hand?"wrist":"elbow"} data-path={reach?'reach':path?.kind} data-reached={reach?.result.reached} ref={controls}>
    {(!explorer || alternate || linked || inspecting) && <p className="joint-gesture">
      <Hand size={17} aria-hidden/>
      {gestureHint()}
    </p>}
    <div className="elbow-work">
      <div className="elbow-figure" data-avoid={overlay?.reach?.avoid}>
        <div className="elbow-stage" ref={host} data-ready={!!overlay}>
          {overlay && <>
            <svg aria-hidden className="elbow-arcs">
              {overlay.reach && reach && <>
                <path data-zone="" pointerEvents="fill" cursor="crosshair" d={overlay.reach.zone} fill="#159b7935" stroke="#27856c" strokeWidth="1" />
                {!reach.result.reached && <line x1={overlay.reach.tip.x} y1={overlay.reach.tip.y}
                  x2={overlay.reach.goal.x} y2={overlay.reach.goal.y} stroke="#98490a" strokeDasharray="4 3" strokeWidth="2" />}
                <circle cx={overlay.reach.tip.x} cy={overlay.reach.tip.y} r="5" fill="#006b56" stroke="white" strokeWidth="2"/>
              </>}
              {!reach && !overlay.flat && overlay.focus===undefined && <>
                <path d={overlay.track} fill="none" stroke="#416a6788" strokeDasharray="3 5" strokeWidth="1.6"/>
                <g className="joint-ticks">
                  {overlay.ticks.map(({x,y,value},i)=>{
                    if (Math.hypot(x-overlay.wrist.x,y-overlay.wrist.y)<30) return null;
                    return <g key={value} transform={`translate(${x} ${y})`}>
                      <circle r={i===1?4:5}/>
                      {overlay.labelTicks && <text x={i===0?-11:11} y={i===1?12:4} textAnchor={i===0?'end':'start'}>{value}°</text>}
                    </g>;
                  })}
                </g>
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
              {trace && guide && overlay.guide.length>1 && <g className="attachment-track">
                <polyline points={overlay.guide.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke="#202a38" strokeWidth="4" />
                <polyline points={overlay.guide.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke="#ffdb82" strokeWidth="2.5" strokeDasharray="5 2"/>
                {overlay.insertion && <polygon points={overlay.insertion.map(p=>p.x+','+p.y).join(' ')}
                  fill="#ff942e" fillOpacity=".8" stroke="#602300" strokeWidth="1.5"/>}
                {[overlay.guide[0],overlay.guide[overlay.guide.length-1]].map((point,i)=>
                  <g key={i} transform={'translate('+point.x+' '+point.y+')'}>
                    <circle r="3" fill="#ffdb82" stroke="#202a38"/>
                    <path d={'M3 0H'+(i ? endLabel-6 : 24)} stroke="#202a38" strokeWidth="1.5"/>
                    <circle cx={i ? endLabel : 30} r="10" fill="#202a38" stroke="#ffdb82" strokeWidth="2"/>
                    <text x={i ? endLabel : 30} textAnchor="middle" dy="4" fill="white" fontSize="12" fontWeight="700">{i+1}</text>
                  </g>)}
              </g>}
              <circle cx={overlay.pivot.x} cy={overlay.pivot.y} r="4" fill="#284c43" stroke="white" strokeWidth="2"/>
            </svg>
            {overlay.pin && current && <span className="arm-pin" aria-hidden data-left={overlay.pin.left}
              style={{left:overlay.pin.x,top:overlay.pin.y}}>{current[1]}</span>}
            {overlay.reach && reach && <HandHandle reach={reach} change={setGoal} point={overlay.reach.goal}/>}
            {!reach && overlay.focus===undefined && <div data-wrist="" aria-hidden={lostGrip || undefined} data-bone={hand && !direction} role="slider" aria-label={turn?'엄지 쪽 고리로 아래팔 회전 조절':tilt?'손을 끌어 손목 기울기 조절':hand?'손을 끌어 손목 굽힘과 폄 조절':'손목을 끌어 팔꿈치 굽힘 조절'} tabIndex={lostGrip?-1:0}
              aria-describedby={rangeId} aria-valuenow={+degrees.toFixed(2)} aria-valuemin={min} aria-valuemax={max} aria-valuetext={movement+' '+amount}
              style={{left:overlay.wrist.x,top:overlay.wrist.y}} onKeyDown={event=>{
                const step=event.shiftKey?5:1;
                const by:Record<string,number>={ArrowRight:step,ArrowUp:step,ArrowLeft:-step,ArrowDown:-step,Home:min-max,End:max-min};
                if (Object.hasOwn(by,event.key)) { event.preventDefault(); adjust(by[event.key]); }
              }}><Hand size={20} aria-hidden /></div>}
          </>}
        </div>
        {overlay?.focus!==undefined && <div className="attachment-control">
          <button onClick={()=>view('side')}>전체 보기</button>
          {!reach && <input aria-label="부착부 확대 각도 조절" type="range" min={min} max={max} step={0.1}
            aria-valuetext={movement+' '+amount} value={degrees} onChange={e=>change(e.currentTarget.valueAsNumber)}/>}
        </div>}
        {reach ? <HandReading result={reach.result}/> : <>
        <div className="elbow-degree"><span id={rangeId}>모형 범위 {modelRange}</span><strong>{amount}</strong> {movement}</div>
        {current && <div className="elbow-role">{direction ? label(direction)+(tilt?'으로 기울여요':'를 도와요') : turn ? part==='FJ3391'?'자뼈 고정':part==='FJ3349'?'노뼈 회전':'회전 중 위치 관찰' : hand ? wristFixed.has(part) ? current[1]+' 고정' : '손뼈의 이동 경로' : '아래팔뼈의 이동 경로'}</div>}
        </>}
        <div className="elbow-zoom">
          <button aria-label="모형 확대" onClick={()=>runtime.current?.zoom(1.22)}><Plus size={18}/></button>
          <button aria-label="모형 축소" onClick={()=>runtime.current?.zoom(1/1.22)}><Minus size={18}/></button>
        </div>
        {reach && overlay && !inspecting && !overlay.reach &&
          <button className="recover-goal" onClick={()=>view('side')}>목표 고리 다시 보기</button>}
        {lostGrip && !sideHint && <button className="recover-goal" onClick={()=>view('side')}>고리 다시 보기</button>}
      </div>
      {sideHint && <button className="elbow-hint" onClick={()=>view('side')}>
        {lostGrip ? '고리 다시 보기' : '이 각도에선 끌기 어려워요 · '+side}
      </button>}
      {compare && !explorer && <LoadSummary pair={pair} open={()=>controls.current?.querySelector('.elbow-panel')?.scrollIntoView({block:'start'})}/>}
      {explorer && !linked && !alternate && !inspecting && !sideHint && <p className="arm-grip">
        <Hand size={16} aria-hidden/>{gestureHint()}
      </p>}
      <div className="elbow-views">
        <button onClick={()=>view('side')}><RotateCcw size={15}/>{side}</button>
        <button onClick={()=>view('oblique')}>비스듬히</button>
        <button onClick={()=>view('back')}>뒤</button>
        <button onClick={()=>view('joint')}>관절 확대</button>
      </div>
    </div>
    <section className={compare?'elbow-panel with-load':'elbow-panel'} aria-label={joint+' 조절'}>
      {compare && <LoadComparison pair={pair} setPair={setPair} part={current} parts={parts} pick={selectPart}
        joint={joint} poseLabel={poseLabel} linked={linked}/>}
      {reach ? <HandControls reach={reach} change={setGoal} side={!!overlay?.reach} reset={()=>{view('side'); reveal();}}/> : <>
      {!explorer && <p className="elbow-instruction">{inspecting?'모형을 끌면 시점이 돌아가요.':<>{turn?'근육을':hand?'근육이나 손뼈를':'근육이나 아래팔뼈를'} 끌어도 움직여요. <br/>빈 곳을 끌면 시점이 돌아가요.</>}</p>}
      <div className="elbow-steps">
        <button onClick={()=>adjust(-1)} disabled={degrees<=min+1e-8}>{path?label('extend')+' 1°':'−1° 펴기'}</button>
        <button onClick={()=>{change(0); show(null);}}>{hand?'중립 0°':'시작 자세'}</button>
        <button onClick={()=>adjust(1)} disabled={degrees>=max-1e-8}>{path?label('flex')+' 1°':'+1° 굽히기'}</button>
      </div>
      </>}
      <label>{compare ? "비교할 구조" : explorer ? "근육과 뼈" : "같은 자세에서 구조 바꾸기"}
        <select aria-label={joint+' 구조 선택'} value={part} onChange={e=>selectPart(e.target.value)}>
          {explorer && <option value="">구조 선택</option>}
          {parts.map(([id,title])=><option key={id} value={id}>{title}</option>)}
        </select>
      </label>
      {guide && <div className="attachment-info">
        <button aria-pressed={trace} onClick={()=>{setTrace(!trace); reveal();}}>부착과 경로 {trace?'숨기기':'보기'}</button>
        {trace && <div>
          {[guide.start,guide.end].map((label,i)=>
            <button key={i} className="attachment-point" onClick={()=>{runtime.current?.inspect(i); reveal();}}>
              <b>{i+1}</b> {label} <span>확대</span>
            </button>)}
          {overlay?.focus!==undefined && <p>{overlay.focus+1}번 표지를 따라가요. {fade?'선택한 근육만 선명하게 보여요.':'선택한 근육과 연결되는 구조를 함께 보여요.'}</p>}
          {overlay?.insertion && <p>주황색은 두 갈래가 합쳐진 힘줄 끝의 일부예요. {turn || linked
            ? '노뼈를 따라 움직여요.' : '손 방향을 바꿔도 노뼈의 같은 부위를 따라가요.'} 가려져도 표시돼요.</p>}
          <small>{guide.detail} 점선은 가려진 곳까지 보여 주는 표면 안내선이에요. 실제 힘줄 섬유의 주행과 다를 수 있어요.</small>
        </div>}
      </div>}
      {!explorer && actions}
      <div className="elbow-description" aria-live="polite">
        <p>{current ? note : "모형에서 근육이나 아래팔뼈를 누르면 역할이 보여요."} {reference && <a href={'https://rad.uw.edu/muscle-atlas/'+reference} target="_blank" rel="noreferrer">근거 ↗</a>}</p>
      </div>
      {current && <button className="elbow-fade" aria-pressed={fade} onClick={()=>{setFade(!fade);reveal();}}>
        {fade?'주변 구조 원래대로':overlay?.covered?'선택한 구조 찾기 · 주변 흐리기':'주변 구조 흐리기'}
      </button>}
      {cpu && <details className="cpu-mode">
        <summary>CPU로 3D 표시 중</summary>
        WebGL 2를 사용할 수 없어 같은 모형을 CPU로 그려요. 조명이 단순해지고 동작이 느릴 수 있어요.
        Chrome 설정의 시스템에서 그래픽 가속 사용 여부를 확인해 보세요.
      </details>}
      {explorer ? <>
        <details className="arm-options" onToggle={event=>{
          if (!event.currentTarget.open) { show(null); setHover(null); }
        }}>
          <summary>움직임과 손 방향</summary>
          {explorer.modes}
          {actions}
        </details>
        <details className="arm-options">
          <summary>모형 설명과 출처</summary>
          {limits}
          {explorer.credits}
        </details>
      </> : limits}
    </section>
  </div>;
}
