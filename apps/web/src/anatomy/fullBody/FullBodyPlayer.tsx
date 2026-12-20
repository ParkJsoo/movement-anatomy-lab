import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bone, Scan, PersonStanding, Split, Check, ChevronsLeftRight, ChevronsUpDown, Rotate3D, ZoomIn, Expand, Info, Layers, Minus, Pause, Play, Plus, RotateCcw, Search, Undo2, X } from 'lucide-react';
import { LicenseLink } from '../../LicenseLink';
import { AtlasView } from '../AtlasView';
import { cameFrom, cameFromDirectory } from '../structureLinks';
import { atlasPath, displayName, type Surface } from '../atlas';
import { findSurfaces, indexSurfaces } from '../atlasSearch';
import { observation, structureRank } from '../motionStructures';
import { motions, studyUrl } from '../motions';
import { StructureFilter, matchesFilter, type VisibilityFilter } from './StructureFilter';
import { MotionHandle } from './MotionHandle';
import type { BackView, MotionDefinition, MotionEntry, MotionFocus } from './types';
import { configuredCatalog, useStudies } from '../useStudies';
import { useMotionPlayback } from './useMotionPlayback';
import '../atlas.css';
import '../bodyHome.css';
import './player.css';
import './pullPlayer.css';

type Panel = '구조 필터'|'구조 찾기'|'표시층'|'모형 정보';
type Selection = {chosen:string|null; follow:string|null; reveal:boolean; solo:boolean};

function positionText(phase:number) {
  const step = Math.round(phase*1000);
  if (step===0 || step===1000) return '매달림';
  if (step===500) return '최고점';
  return (step<500?'상승':'하강')+' · 한 주기의 '+step/10+'%';
}

function hasBonesAndMuscles(items:Surface[], view:MotionEntry['boneView']) {
  return view && view.muscles.length>0 && items.some(s=>s.layer==='bone') &&
    view.muscles.every(id=>items.some(s=>s.id===id && s.layer==='muscle'));
}

function CatalogLink({id,label}:Pick<MotionEntry,'id'|'label'>) {
  const {catalog} = useStudies();
  return catalog?.studies.some(study=>study.id===id)
    ? <a href={studyUrl(id)}>{label} 비교 장면으로 이동</a>
    : <a href="/anatomy/studies">연결된 운동 목록</a>;
}

type Props = {motion:MotionEntry;definition:MotionDefinition};

export default function FullBodyPlayer(props:Props) {
  return <Session key={props.motion.id} {...props}/>;
}

function Session({motion,definition}:Props) {
  const {initialFocus,comparison} = definition;
  const [original,setOriginal] = useState(false);
  const [refocus,setRefocus] = useState(0);
  const [alternate,setAlternate] = useState(false);
  const pair = useMemo(()=>comparison
    ? motions.filter(m=>m.id===motion.id || m.id===comparison.id) : [],[motion.id,comparison]);
  const active = alternate && comparison ? comparison : definition;
  const {control,cue,muscleFit} = active;
  const current = alternate ? pair.find(m=>m.id!==motion.id) ?? motion : motion;
  const {label,id,boneView} = current;
  const [status,setStatus] = useState<'loading'|'ready'|'failed'>('loading');
  const ready = status==='ready';
  const player = useMotionPlayback(ready,active.durationMs);
  function switchMotion(next:MotionEntry) {
    if (next.id===id) return;
    if (next.id==='pull-up' && original) setCompare(true);
    setAlternate(next.id!==motion.id);
    // Keep one history entry so Back still returns to the original search.
    const url = new URL(location.href);
    url.searchParams.set('motion',next.id);
    try { history.replaceState(history.state,'',url); } catch { /* Restricted history. */ }
    document.title = 'Movement Anatomy Lab · 전신 '+next.label;
  }
  const pull = id==='pull-up' && !!definition.backFocus;
  const [compare,setCompare] = useState(false);
  const [zoom,setZoom] = useState(0);
  const [items,setItems] = useState<Surface[]>([]);
  const [entry] = useState(()=>{
    const params = new URLSearchParams(location.search);
    const ids = params.getAll('structure'), views = params.getAll('view');
    return {
      params,structure:ids.length===1 ? ids[0] : null,
      bones:!ids.length && views.length===1 && views[0]===boneView?.id,
    };
  });
  const [focus,setFocus] = useState<MotionFocus>(()=>
    id==='pull-up' && definition.backFocus && !entry.structure && !entry.params.has('observe')
      ? definition.backFocus('bar') : initialFocus());
  const [observing,setObserving] = useState(entry.params.has('observe'));
  const observed = useMemo(()=>observing ? observation(motion,entry.params,items,pair) : undefined,
    [observing,motion,entry,items,pair]);
  const pendingEntry = useRef(entry.structure);
  const [explored,setExplored] = useState(false);
  const [chosen,setChosen] = useState<string|null>(null);
  const [follow,setFollow] = useState<string|null>(null);
  // The comparison crop only fits its paused sample. Leave it once, before
  // drawing the next pose, so the camera never follows the bar during playback.
  if (focus.view==='detail' && definition.backFocus &&
      (follow || !pull || !compare || player.playing || player.phase!==.25)) {
    setFocus(definition.backFocus('back'));
  }
  const [opacity,setOpacity] = useState(1);
  const [reveal,setReveal] = useState(false);
  const [solo,setSolo] = useState(false);
  const [previous,setPrevious] = useState<Selection|undefined>(()=>entry.bones
    ? {chosen:null,follow:null,solo:false,reveal:false} : undefined);
  const [filter,setFilter] = useState<VisibilityFilter>();
  const [query,setQuery] = useState('');
  const [filterQuery,setFilterQuery] = useState('');
  const [panel,setPanel] = useState<Panel>();
  const [undo,setUndo] = useState<number>();
  const sheet = useRef<HTMLDialogElement>(null);
  const handle = useRef<HTMLButtonElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const picked = useRef<HTMLDivElement>(null);
  const index = useMemo(()=>{
    const rows = indexSurfaces(items);
    const rank = (item:Surface)=>{
      const i = structureRank(current,item);
      return i<0 ? current.structures.length*2 : i*2+Number(item.side==='right');
    };
    return rows.sort((a,b)=>rank(a.item)-rank(b.item));
  },[items,current]);
  const results = useMemo(()=>query.trim()?findSurfaces(index,query):index,[index,query]);
  const landmark = active.landmark;
  const bone = landmark && items.find(s=>s.layer==='bone' && s.label===landmark.labels[0] && s.side===landmark.side);
  const viewingBone = !!bone && follow===bone.id && !solo;
  const example = muscleFit && items.find(s=>s.id===muscleFit.id);
  const selected = items.find(s=>s.id===chosen);
  const available = useMemo(()=>hasBonesAndMuscles(items,boneView),[boneView,items]);
  const highlighted = available && previous ? boneView?.muscles : undefined;
  const region = selected && landmark?.labels.includes(selected.label) ? landmark : undefined;
  const skeleton = !!region && !!follow && reveal;
  const group = highlighted ? undefined : observed;
  const surfaces = useMemo(()=>{
    const visible = new Set<string>(), faded:string[]=[];
    for (const s of items) {
      if (solo && chosen && s.id!==chosen) continue;
      if (skeleton) {
        if (s.layer!=='bone') continue;
        visible.add(s.id);
        if (s.id!==chosen && !region.solidAreas.includes(s.area)) faded.push(s.id);
        continue;
      }
      if (highlighted) {
        if (s.layer==='bone' || highlighted.includes(s.id)) visible.add(s.id);
        continue;
      }
      if (group) {
        visible.add(s.id);
        if (!group.ids.includes(s.id)) faded.push(s.id);
        continue;
      }
      if (filter && !matchesFilter(filter,s.id)) continue;
      const outside = s.layer==='muscle' && s.id!==chosen;
      if (!outside || opacity>0) visible.add(s.id);
      if ((outside && opacity<1) || (reveal && s.id!==chosen)) faded.push(s.id);
    }
    return {visible,display:{hidden:[],faded}};
  },[items,chosen,opacity,solo,reveal,highlighted,group,filter,skeleton,region]);

  function compareFit(before:boolean) {
    player.pause();
    setOriginal(before);
  }
  function toggleBones() {
    // Keep the transport and free camera independent of the temporary view.
    pendingEntry.current = null;
    if (follow && !previous?.follow) setFocus(initialFocus());
    if (previous) {
      setChosen(previous.chosen);
      setFollow(previous.follow);
      setSolo(previous.solo);
      setReveal(previous.reveal);
      setPrevious(undefined);
    } else {
      setPrevious({chosen,follow,solo,reveal});
      setChosen(null);
      setFollow(null);
      setReveal(false);
      setSolo(false);
    }
  }

  function show(next:Panel) {
    player.pause();
    if (next==='구조 필터') setFilterQuery(panel==='구조 찾기' ? query : '');
    setPanel(next);
    if (!sheet.current?.open) sheet.current?.showModal();
  }
  function pick(item:Surface, closeUp=false) {
    pendingEntry.current = null;
    player.pause();
    if (!closeUp && follow===item.id) return;
    const inView = highlighted && (item.layer==='bone' || highlighted.includes(item.id));
    if (!inView) {
      if (filter && !matchesFilter(filter,item.id)) setFilter(undefined);
      setObserving(false);
      setPrevious(undefined);
    }
    setSolo(false);
    setReveal(closeUp && !inView);
    setExplored(true);
    setChosen(item.id);
    setFollow(closeUp ? item.id : null);
    sheet.current?.close();
  }
  function resetView() {
    pendingEntry.current = null;
    setSolo(false);
    setReveal(false);
    setFollow(null);
    setFocus(initialFocus());
  }
  function frameBack(view:BackView) {
    pendingEntry.current = null;
    setSolo(false);
    setReveal(false);
    setFollow(null);
    if (definition.backFocus) setFocus(definition.backFocus(view));
  }
  function isolate(item:Surface) {
    if (!solo) setFollow(item.id);
    if (!region) setReveal(false);
    setSolo(!solo);
  }
  function setLayers(value:number, next?:VisibilityFilter) {
    pendingEntry.current = null;
    setFilter(next);
    setObserving(false);
    setPrevious(undefined);
    setReveal(false);
    setOpacity(value);
    setSolo(false);
  }
  function applyFilter(next:VisibilityFilter) {
    if (!items.some(s=>matchesFilter(next,s.id))) return;
    setLayers(1,next);
    setChosen(null);
    if (follow || (focus.view && next.mode==='only')) resetView();
    sheet.current?.close();
  }
  function hideMuscles() {
    setLayers(0);
    if (selected?.layer==='muscle') {
      setChosen(null);
      if (follow) resetView();
    }
    sheet.current?.close();
  }
  const showHints = ready && !explored && !selected;
  const [returnLabel] = useState(()=>{
    if (cameFromDirectory()) return '목록';
    if (cameFrom(atlasPath)) return '상세 지도';
    if ((entry.bones || entry.structure || entry.params.has('observe')) && (cameFrom('') || cameFrom('/anatomy')) &&
        !new URL(document.referrer).searchParams.has('motion')) return '검색';
    return null;
  });
  const fallback = configuredCatalog && <CatalogLink id={id} label={label}/>;
  const view = !follow ? focus.view : undefined;
  const showControl = control && !view;
  const step = Math.round(player.phase*1000);
  const currentStep = step===0?0:step<500?1:step===500?2:step<1000?3:4;
  return <main className="body-home full-body" data-pull={pull || undefined}>
    <header className="fb-bar">
      {returnLabel ? <button aria-label={returnLabel+(returnLabel==='상세 지도'?'로':'으로')+' 돌아가기'} onClick={()=>history.back()}>
        <ArrowLeft size={20}/><span>{returnLabel}</span>
      </button> : <a href="/" aria-label="전신 탐색으로"><ArrowLeft size={20}/><span>전신 탐색</span></a>}
      <div className="fb-title">
        <h1 className={pair.length===2?'sr-only':undefined}>{label}</h1>
        {pair.length===2 && <div role="group" aria-label="같은 동작 단계에서 비교" className="fb-pair">
          {pair.map(next=><button key={next.id} disabled={!ready} aria-pressed={next.id===id}
            onClick={()=>switchMotion(next)}>{next.label}</button>)}
        </div>}
        {ready && bone && <button className="fb-bones" aria-pressed={viewingBone}
          onClick={()=>viewingBone ? resetView() : pick(bone,true)}>
          <Bone aria-hidden size={16}/>{bone.label}
        </button>}
        {ready && available && boneView && <button className="fb-bones" aria-pressed={!!highlighted}
          onClick={toggleBones} title={highlighted?'이전 보기로 돌아가기':boneView.label}>
          {highlighted?<Check aria-hidden size={16}/>:<Bone aria-hidden size={16}/>}
          {boneView.label}
        </button>}
      </div>
      <div>
        <button aria-label="구조 찾기" title="구조 찾기" disabled={!ready} onClick={()=>show('구조 찾기')}><Search size={20}/></button>
        <button aria-label="모형 정보" title="모형 정보" onClick={()=>show('모형 정보')}><Info size={20}/></button>
      </div>
    </header>
    {ready && pull && <div className="pull-views" role="group" aria-label="풀업 시점">
      <button aria-pressed={view==='bar'} onClick={()=>frameBack('bar')}><Minus size={16}/>철봉 고정</button>
      <button aria-pressed={view==='back'} onClick={()=>frameBack('back')}><Scan size={16}/>등 확대</button>
      <button aria-pressed={view==='angle'} onClick={()=>frameBack('angle')}><Rotate3D size={16}/>사선</button>
      <button aria-pressed={!follow && !view} aria-label="전신 맞춤" onClick={resetView}><PersonStanding size={17}/>전신</button>
      <button aria-expanded={compare} onClick={()=>{
        setCompare(!compare);
        if (compare) setOriginal(false);
      }}><Split size={15}/>형태 비교</button>
    </div>}
    {ready && !pull && !selected && <div className="fb-gestures" data-dismissed={explored}>
      <span><Rotate3D aria-hidden/>빈 곳 끌어 회전</span>
      <span><ZoomIn aria-hidden/><span className="fb-wheel">휠로 확대</span><span className="fb-pinch">두 손가락 벌려 확대</span></span>
      {showControl && <span className="fb-gesture-part">
        {control.axis==='x' ? <ChevronsLeftRight aria-hidden/> : <ChevronsUpDown aria-hidden/>}
        {control.part} 끌기
      </span>}
    </div>}
    <div className="body-stage" data-state={status}
      onPointerMoveCapture={showHints ? event=>{ if (event.buttons) setExplored(true); } : undefined}
      onWheelCapture={showHints ? ()=>setExplored(true) : undefined}>
      <AtlasView focus={focus} zoomStep={zoom} selected={chosen} onLoad={next=>{
        setItems(next);
        // A partial atlas after a retry must not leave an empty or misleading filter.
        if (filter && (next.filter(s=>filter.ids.has(s.id)).length!==filter.ids.size ||
            !next.some(s=>matchesFilter(filter,s.id)))) setFilter(undefined);
        if (previous && !hasBonesAndMuscles(next,boneView)) {
          setPrevious(undefined);
          setChosen(null);
          setFollow(null);
          setReveal(false);
          setSolo(false);
        } else if (previous?.chosen && !next.some(s=>s.id===previous.chosen)) {
          // Keep the temporary view separate from a restored mask that may hide its selection.
          setPrevious({chosen:null,follow:null,solo:false,reveal:false});
        }
        // A retry can add a structure missing from the base atlas.
        const structure = pendingEntry.current && next.find(s=>s.id===pendingEntry.current);
        if (structure) {
          pendingEntry.current = null;
          setExplored(true);
          setChosen(structure.id);
          setFollow(structure.id);
          setReveal(true);
        } else if (!next.some(s=>s.id===chosen)) {
          setChosen(null);
          setFollow(null);
          setReveal(false);
          setSolo(false);
        }
      }} onStatus={setStatus} onSelect={item=>pick(item)}
        visible={surfaces.visible} display={surfaces.display}
        motion={{definition,label,alternate,original,refocus,phase:player.phase,follow,handle,overlays:[actions,picked],opacity,reveal:!!group || reveal,solo,highlighted:group?.ids ?? highlighted}}/>
      {ready && <>
        {pull && !selected && !explored && <div className="pull-hint">{view?'끌어 회전 · 눌러 선택':'골반 끌기'}</div>}
        {showControl && <MotionHandle key={id} control={control} handle={handle} player={player} onUndo={phase=>{setExplored(true);setUndo(phase);}}/>}
        <div className="fb-actions" ref={actions}>
          <button title="표시층" aria-label="표시층" onClick={()=>show('표시층')}><Layers size={20}/></button>
          <button title="확대" aria-label="확대" onClick={()=>{setExplored(true);setZoom(z=>z+1);}}><Plus size={20}/></button>
          <button title="축소" aria-label="축소" onClick={()=>{setExplored(true);setZoom(z=>z-1);}}><Minus size={20}/></button>
          {!pull && <button title="전신 맞춤" aria-label="전신 맞춤" onClick={resetView}><Expand size={19}/></button>}
          {undo!==undefined && <button title="자세 되돌리기" aria-label="자세 되돌리기" onClick={()=>{player.seek(undo);setUndo(undefined);}}><Undo2 size={20}/></button>}
        </div>
      </>}
    </div>
    {status==='failed' && fallback}
    {ready && <div className="fb-console">
      {filter && !selected && !highlighted && <div className="fb-picked fb-filter-summary" ref={picked}>
        <button onClick={()=>show('구조 필터')}>{filter.ids.size}개{filter.mode==='only'?'만 표시':' 숨김'} · 수정</button>
        <button onClick={()=>setLayers(1)}>모두 표시<X size={16}/></button>
      </div>}
      {group && <div className="fb-picked" ref={picked}>
        <strong>{group.label} · {group.ids.length}개</strong>
        <button onClick={()=>setObserving(false)}>강조 해제<X size={16}/></button>
      </div>}
      {selected && <div className="fb-picked" ref={picked}>
        <strong>{displayName(selected)}</strong>
        <button onClick={()=>{
          if (follow) resetView();
          else {
            if (region) setReveal(true);
            setFollow(selected.id);
          }
        }}>{follow?'전신':'따라가기'}</button>
        <button aria-pressed={solo} onClick={()=>isolate(selected)}>{solo?'주변 복원':'선택만 보기'}</button>
        <button aria-label="선택 해제" onClick={()=>{setChosen(null);setSolo(false); if (follow) resetView();}}><X size={17}/></button>
      </div>}
      {region && follow && !solo && <div className="fb-landmark">{region.note}</div>}
      {muscleFit && !(region && follow) && (!pull || compare) && <div role="group" aria-label="근육 형태 비교" className="fb-fit">
        <span>근육 형태</span>
        <button aria-pressed={original} onClick={()=>compareFit(true)}>보정 전</button>
        <button aria-pressed={!original} onClick={()=>compareFit(false)}>보정 후</button>
        {(pull || example) && <button className="fb-example" aria-pressed={pull ? view==='detail' : undefined} onClick={()=>{
          if (pull) {
            setLayers(1);
            setChosen(null);
            frameBack('detail');
            player.seek(.25);
            return;
          }
          if (!example) return;
          pick(example,true);
          // Resize the camera for the selection bar before framing the muscle.
          setFocus(initialFocus());
          setRefocus(n=>n+1);
          player.seek(muscleFit.phase);
        }}><ZoomIn aria-hidden size={16}/>변화 확대</button>}
      </div>}
      <div role="group" aria-label={label+' 재생'} className="fb-player">
        <button aria-label={player.playing?'일시정지':'재생'} onClick={player.toggle}>
          {player.playing?<Pause size={19} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}
        </button>
        <div className="fb-track">
          <input type="range" aria-label={label+' 재생 위치'}
            aria-valuetext={comparison ? positionText(player.phase) : undefined} min={0} max={1000} value={Math.round(player.phase*1000)}
            onChange={e=>player.seek(e.currentTarget.valueAsNumber/1000)}/>
          {pull && <div className="pull-steps">
            {['매달림','상승','최고점','하강','복귀'].map((name,i)=><button key={name}
              aria-label={i===2?'최고점 · '+cue?.label:undefined}
              aria-current={currentStep===i?'step':undefined}
              onClick={()=>player.seek(i/4)}>{name}</button>)}
          </div>}
          {!pull && cue && <button title={comparison?'최고점으로 이동':undefined} style={{left:cue.phase*100+'%'}} onClick={()=>player.seek(cue.phase)}>{cue.label}</button>}
        </div>
        <button aria-label="재생 속도 변경" onClick={player.toggleSpeed}>{player.speed}×</button>
        <button aria-label="처음 자세" title={comparison?'매달림으로 이동':'처음 자세'} onClick={()=>player.seek(0)}><RotateCcw size={18}/></button>
      </div>
    </div>}
    <dialog className="body-sheet" ref={sheet} aria-label={panel} onClose={()=>setPanel(undefined)}>
      <header><h2>{panel}</h2><button aria-label="닫기" onClick={()=>sheet.current?.close()}><X size={20}/></button></header>
      {panel==='구조 찾기' && <>
        <input autoFocus type="search" aria-label="근육·뼈 검색" placeholder="근육이나 뼈의 이름" value={query} onChange={e=>setQuery(e.target.value)}/>
        <button onClick={()=>show('구조 필터')}>여러 개 선택</button>
        <div className="body-list">{results.map(({item,alternative})=>
          <button key={item.id} onClick={()=>pick(item,true)}>{displayName(item)}<small>{alternative}</small></button>)}
          {!results.length && <p>일치하는 구조가 없습니다.</p>}</div>
      </>}
      {panel==='구조 필터' && <StructureFilter key={items.length} index={index} initialQuery={filterQuery}
        initial={filter && !highlighted ? [...filter.ids] : chosen ? [chosen] : highlighted ?? group?.ids ?? []}
        apply={applyFilter}/>}
      {panel==='표시층' && <>
        <button onClick={()=>show('구조 필터')}>구조 필터 <span>{filter && !highlighted ? filter.ids.size+'개 수정' : '여러 개 선택'}</span></button>
        {highlighted && <button onClick={()=>{toggleBones();sheet.current?.close();}}>이전 보기로 돌아가기</button>}
        <label>근육 불투명도<input type="range" min="0" max="100" value={highlighted || skeleton?0:Math.round(opacity*100)}
          onChange={e=>{setLayers(e.currentTarget.valueAsNumber/100);}}/></label>
        <button onClick={hideMuscles}>근육 숨기기</button>
        <button onClick={()=>{setLayers(1);sheet.current?.close();}}>모두 표시</button>
        <p>{highlighted?'불투명도를 바꾸면 광배근과 뼈 보기가 끝납니다.':filter?'불투명도를 바꾸거나 근육을 숨기면 구조 필터가 해제됩니다.':'불투명도를 조절하면 선택한 근육은 그대로 보입니다. 근육 숨기기는 선택한 근육도 숨깁니다.'}</p>
      </>}
      {panel==='모형 정보' && <>
        <h3>조작 방법</h3>
        {pull && <p>철봉 고정, 등 확대, 사선, 전신에서는 재생 중 카메라가 고정됩니다. 전신을 누르면 골반 고리가 나타납니다. 재생 막대 아래에서 자세를 누르면 그 순간에 멈춥니다.</p>}
        <p>빈 곳을 끌면 시점이 돌아갑니다. 마우스 휠을 돌리거나 두 손가락을 벌리고 모으면 확대·축소할 수 있습니다.</p>
        {muscleFit && <p>가슴·어깨·팔의 21개 부위에 운동별 두께와 국소 형태 보정을 적용했습니다. {pull?'형태 비교에서 변화 확대를 누르면 상승 중간의 양쪽 등을 보여 줍니다.':'변화 확대를 누르면 예시 근육과 자세로 이동합니다.'} 보정 전후를 전환하면 같은 자세에서 멈춥니다. 두께 변화는 근활성도를 나타내지 않습니다.</p>}
        {active.info.map(text=><p key={text}>{text}</p>)}
        {fallback}
        <h3>표현 범위와 출처</h3>
        <p>전신 탐색용 근사 동작입니다. 관절 회전과 근육 변형을 단순화해 일부 표면이 겹치거나 떨어질 수 있습니다. 청록색은 선택한 구조입니다.{available && ' 광배근과 뼈 보기에서는 한 구조를 선택하기 전까지 양쪽 광배근을 청록색으로 표시합니다.'}</p>
        <p>BodyParts3D, © The Database Center for Life Science · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. 전신 지도의 자세와 표면을 실시간으로 변형했습니다.</p>
        <LicenseLink/>
      </>}
    </dialog>
  </main>;
}
