import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronsUpDown, Expand, Info, Layers, Minus, Pause, Play, Plus, RotateCcw, Search, Undo2, X } from 'lucide-react';
import { LicenseLink } from '../LicenseLink';
import { AtlasView } from './AtlasView';
import { displayName, type Focus, type Surface } from './atlas';
import { findSurfaces, indexSurfaces } from './atlasSearch';
import { dragDepth, squatDepth } from './squatRig';
import { configuredCatalog, useStudies } from './useStudies';
import { useSquatPlayback } from './useSquatPlayback';
import './atlas.css';
import './bodyHome.css';
import './fullSquat.css';

const initial = ():Focus => ({
  center:[0,765,299], span:1860,
  camera:{position:[2860,1140,2136],target:[0,765,299],zoom:1},
});
type Drag = {id:number; y:number; phase:number; travel:number; playing:boolean};
type Panel = '구조 찾기'|'표시층'|'모형 정보';

function CatalogLink() {
  const {catalog} = useStudies();
  return catalog?.studies.some(study=>study.id==='squat')
    ? <a href="/anatomy/studies?study=squat">별도 스쿼트 장면 열기</a>
    : <a href="/anatomy/studies">연결된 운동 목록</a>;
}

export default function FullSquat() {
  const [status,setStatus] = useState<'loading'|'ready'|'failed'>('loading');
  const ready = status==='ready';
  const player = useSquatPlayback(ready);
  const [focus,setFocus] = useState(initial);
  const [zoom,setZoom] = useState(0);
  const [items,setItems] = useState<Surface[]>([]);
  const [entry] = useState(()=>{
    const ids = new URLSearchParams(location.search).getAll('structure');
    return ids.length===1 ? ids[0] : null;
  });
  const pendingEntry = useRef(entry);
  const [chosen,setChosen] = useState<string|null>(null);
  const [follow,setFollow] = useState<string|null>(null);
  const [opacity,setOpacity] = useState(1);
  const [reveal,setReveal] = useState(false);
  const [solo,setSolo] = useState(false);
  const [query,setQuery] = useState('');
  const [panel,setPanel] = useState<Panel>();
  const [undo,setUndo] = useState<number>();
  const sheet = useRef<HTMLDialogElement>(null);
  const handle = useRef<HTMLButtonElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const picked = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag|null>(null);
  const index = useMemo(()=>indexSurfaces(items),[items]);
  const results = useMemo(()=>query.trim()?findSurfaces(index,query):index,[index,query]);
  const selected = items.find(s=>s.id===chosen);
  const surfaces = useMemo(()=>{
    const visible = new Set<string>(), faded:string[]=[];
    for (const s of items) {
      if (solo && chosen && s.id!==chosen) continue;
      const outside = s.layer==='muscle' && s.id!==chosen;
      if (!outside || opacity>0) visible.add(s.id);
      if ((outside && opacity<1) || (reveal && s.id!==chosen)) faded.push(s.id);
    }
    return {visible,display:{hidden:[],faded}};
  },[items,chosen,opacity,solo,reveal]);

  function show(next:Panel) {
    player.pause();
    setPanel(next);
    sheet.current?.showModal();
  }
  function pick(item:Surface, closeUp=false) {
    pendingEntry.current = null;
    player.pause();
    setSolo(false);
    setReveal(closeUp);
    setChosen(item.id);
    setFollow(closeUp ? item.id : null);
    sheet.current?.close();
  }
  function resetView() {
    pendingEntry.current = null;
    setSolo(false);
    setReveal(false);
    setFollow(null);
    setFocus(initial());
  }
  function isolate(item:Surface) {
    if (!solo) setFollow(item.id);
    setReveal(false);
    setSolo(!solo);
  }
  function hideMuscles() {
    pendingEntry.current = null;
    setReveal(false);
    setOpacity(0);
    setSolo(false);
    if (selected?.layer==='muscle') {
      setChosen(null);
      if (follow) resetView();
    }
    sheet.current?.close();
  }
  function setDepth(depth:number, phase=player.phase) {
    // Invert the easing without changing descent into ascent or vice versa.
    const t = Math.acos(1-2*Math.max(0,Math.min(depth,1)))/(2*Math.PI);
    player.seek(phase>.5 ? 1-t : t);
  }

  const {seek,toggle} = player;
  useEffect(()=>{
    function abort() {
      const start = drag.current;
      if (!start) return;
      drag.current = null;
      seek(start.phase);
      if (start.playing && !document.hidden) toggle();
    }
    const interrupt = (e:PointerEvent) => { if (drag.current?.id!==e.pointerId) abort(); };
    const escape = (e:KeyboardEvent) => { if (e.key==='Escape') abort(); };
    if (!ready) abort();
    document.addEventListener('pointerdown',interrupt,true);
    document.addEventListener('keydown',escape);
    window.addEventListener('blur',abort);
    return ()=>{
      document.removeEventListener('pointerdown',interrupt,true);
      document.removeEventListener('keydown',escape);
      window.removeEventListener('blur',abort);
    };
  },[ready,seek,toggle]);

  const fallback = configuredCatalog && <CatalogLink/>;
  return <main className="body-home full-squat">
    <header className="squat-bar">
      <a href="/" aria-label="전신 탐색으로"><ArrowLeft size={20}/><span>전신 탐색</span></a>
      <h1>스쿼트</h1>
      <div>
        <button aria-label="구조 찾기" title="구조 찾기" disabled={!ready} onClick={()=>show('구조 찾기')}><Search size={20}/></button>
        <button aria-label="모형 정보" title="모형 정보" onClick={()=>show('모형 정보')}><Info size={20}/></button>
      </div>
    </header>
    <div className="body-stage" data-state={status}>
      <AtlasView focus={focus} zoomStep={zoom} selected={chosen} onLoad={next=>{
        setItems(next);
        // A retry can add a structure missing from the base atlas.
        const structure = pendingEntry.current && next.find(s=>s.id===pendingEntry.current);
        if (structure) {
          pendingEntry.current = null;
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
        squat={{depth:squatDepth(player.phase),follow,handle,overlays:[actions,picked],opacity,reveal,solo}}/>
      {ready && <>
        <button className="squat-handle" aria-label="골반을 위아래로 끌어 스쿼트 깊이 조절" ref={handle}
          title="위아래로 끌거나 방향키로 자세 조절"
          onClick={e=>{
            if (e.detail===0) {
              setUndo(player.phase);
              player.seek(squatDepth(player.phase)>.5 ? 0 : .5);
            }
          }}
          onPointerDown={e=>{
            if (!e.isPrimary || e.button!==0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {id:e.pointerId,y:e.clientY,phase:player.phase,travel:Math.max(80,Number(e.currentTarget.dataset.travel)||160),playing:player.playing};
            player.pause();
          }}
          onPointerMove={e=>{
            const start = drag.current;
            if (start && start.id===e.pointerId) setDepth(dragDepth(squatDepth(start.phase),(e.clientY-start.y)/start.travel),start.phase);
          }}
          onPointerUp={e=>{
            const start = drag.current;
            if (start?.id===e.pointerId) { setUndo(start.phase); drag.current=null; }
          }}
          onLostPointerCapture={()=>{
            if (drag.current) { player.seek(drag.current.phase); drag.current=null; }
          }}
          onKeyDown={e=>{
            if (e.key==='ArrowDown'||e.key==='ArrowUp') {
              e.preventDefault();
              if (!e.repeat) setUndo(player.phase);
              setDepth(squatDepth(player.phase)+(e.key==='ArrowDown'?.05:-.05));
            }
          }}>
          <ChevronsUpDown size={19}/>
        </button>
        <div className="squat-actions" ref={actions}>
          <button title="표시층" aria-label="표시층" onClick={()=>show('표시층')}><Layers size={20}/></button>
          <button title="확대" aria-label="확대" onClick={()=>setZoom(z=>z+1)}><Plus size={20}/></button>
          <button title="축소" aria-label="축소" onClick={()=>setZoom(z=>z-1)}><Minus size={20}/></button>
          <button title="전신 맞춤" aria-label="전신 맞춤" onClick={resetView}><Expand size={19}/></button>
          {undo!==undefined && <button title="자세 되돌리기" aria-label="자세 되돌리기" onClick={()=>{player.seek(undo);setUndo(undefined);}}><Undo2 size={20}/></button>}
        </div>
      </>}
    </div>
    {status==='failed' && fallback}
    {ready && <div className="squat-console">
      {selected && <div className="squat-picked" ref={picked}>
        <strong>{displayName(selected)}</strong>
        <button onClick={()=>follow ? resetView():setFollow(selected.id)}>{follow?'전신':'따라가기'}</button>
        <button aria-pressed={solo} onClick={()=>isolate(selected)}>{solo?'주변 복원':'선택만 보기'}</button>
        <button aria-label="선택 해제" onClick={()=>{setChosen(null);setSolo(false); if (follow) resetView();}}><X size={17}/></button>
      </div>}
      <div role="group" aria-label="스쿼트 재생" className="squat-player">
        <button aria-label={player.playing?'일시정지':'재생'} onClick={player.toggle}>
          {player.playing?<Pause size={19} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}
        </button>
        <div className="squat-track">
          <input type="range" aria-label="스쿼트 재생 위치" min={0} max={1000} value={Math.round(player.phase*1000)}
            onChange={e=>player.seek(e.currentTarget.valueAsNumber/1000)}/>
          <button onClick={()=>player.seek(.5)}>최저점</button>
        </div>
        <button aria-label="재생 속도 변경" onClick={player.toggleSpeed}>{player.speed}×</button>
        <button aria-label="처음 자세" title="처음 자세" onClick={()=>player.seek(0)}><RotateCcw size={18}/></button>
      </div>
    </div>}
    <dialog className="body-sheet" ref={sheet} aria-label={panel} onClose={()=>setPanel(undefined)}>
      <header><h2>{panel}</h2><button aria-label="닫기" onClick={()=>sheet.current?.close()}><X size={20}/></button></header>
      {panel==='구조 찾기' && <>
        <input type="search" aria-label="근육·뼈 검색" placeholder="무릎뼈, 대둔근…" value={query} onChange={e=>setQuery(e.target.value)}/>
        <div className="body-list">{results.map(({item,alternative})=>
          <button key={item.id} onClick={()=>pick(item,true)}>{displayName(item)}<small>{alternative}</small></button>)}
          {!results.length && <p>일치하는 구조가 없습니다.</p>}</div>
      </>}
      {panel==='표시층' && <>
        <label>근육 불투명도<input type="range" min="0" max="100" value={Math.round(opacity*100)}
          onChange={e=>{setReveal(false);setSolo(false);setOpacity(e.currentTarget.valueAsNumber/100);}}/></label>
        <button onClick={hideMuscles}>근육 숨기기</button>
        <button onClick={()=>{setReveal(false);setOpacity(1);setSolo(false);sheet.current?.close();}}>모두 표시</button>
        <p>선택한 근육은 불투명하게 유지됩니다.</p>
      </>}
      {panel==='모형 정보' && <>
        <p>골반 고리를 위아래로 끌거나 고리에 초점을 두고 위아래 방향키로 자세를 바꾸세요. 골반이 보이지 않을 때는 아래 재생 막대를 끌어 보세요.</p>
        <p>허벅지와 엉덩이 근육을 고르고 ‘선택만 보기’를 누르면 뼈가 돌아가는 만큼 시점을 맞춰 근육 모양을 비교할 수 있습니다.</p>
        <p>전신 탐색용 근사 동작입니다. 관절 회전과 근육 변형을 단순화해 일부 표면이 겹치거나 떨어질 수 있습니다. 청록색은 선택한 구조입니다.</p>
        <p>BodyParts3D, © The Database Center for Life Science · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. 전신 지도의 자세와 표면을 실시간으로 변형했습니다.</p>
        {fallback}
        <LicenseLink/>
      </>}
    </dialog>
  </main>;
}
