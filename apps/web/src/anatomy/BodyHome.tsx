import { LicenseLink } from '../LicenseLink';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowLeft, ArrowRight, ChevronRight, Expand, Ellipsis, Layers, Move3d, ListFilter, Minus, Plus, Search, X } from 'lucide-react';
import { AtlasView } from './AtlasView';
import { areas, atlasPath, displayName, focusFor, validCamera, type AtlasCamera, type Focus, type Surface } from './atlas';
import { findSurfaces, indexSurfaces } from './atlasSearch';
import { JointEntry, elbowSelection, type ExplorePose } from './ElbowEntry';
import { wristSelection } from './wristParts';
import { useJointVisit } from './useJointVisit';
import { useStudies } from './useStudies';
import { searchKey, studyPath } from './StudyDirectory';
import { forStructure } from './motionStructures';
import { motions, motionUrl, searchStructures, discover } from './motions';
import { exerciseList } from './exerciseGroups';
import { Favorites } from './Favorites';
import { cameFrom, previousVisit, rememberVisit, returnToStudy, studiesFor } from './structureLinks';
import './atlas.css';
import './motionStudy.css';
import './bodyHome.css';

const layers = { muscle:'근육', bone:'뼈', band:'힘줄·지지띠', disc:'척추사이원반' };
const all = Object.keys(layers);
const front = () => ({...focusFor('all',false), span:1820});
const exerciseUrl = studyPath+'?view=exercise';
const areaUrl = studyPath+'?view=area';
const browse = [
  {label:'운동으로 보기', href:exerciseUrl, detail:''},
  {label:'부위로 보기', href:areaUrl, detail:''},
];
const byArea = (id:Surface['area']) => areaUrl+'&region='+encodeURIComponent(id);
type Panel = '구조 목록'|'표시층'|'더 보기';
type Point = [number,number,number];

// On the full body a long bone can span multiple regions. Keep the picked
// structure but frame the nearby joint when the hit lies within it.
function hitRegion(item:Surface, point?:Point) {
  if (point && item.side) {
    for (const id of ['elbow','wrist-hand','knee'] as const) {
      const [x,y,z] = focusFor(id,item.side==='left').center;
      const dy = id==='wrist-hand' ? 810 : y;
      if (Math.hypot(point[0]-x,point[1]-dy,point[2]-z)<(id==='knee'?84:65)) return id;
    }
  }
  return item.area;
}

export function BodyHome({configured}:{configured:boolean}) {
  const {catalog, error, retry} = useStudies();
  const visit = useJointVisit(catalog?.studies);
  const [items,setItems] = useState<Surface[]>([]);
  const [status,setStatus] = useState<'loading'|'ready'|'failed'>('loading');
  const [focus,setFocus] = useState<Focus>(front);
  const [zoom,setZoom] = useState(0);
  const [selected,setSelected] = useState<Surface>();
  const [region,setRegion] = useState<Surface['area']>();
  const available = useMemo(()=>all.filter(key=>items.some(item=>item.layer===key)),[items]);
  const [wanted,setShown] = useState(all);
  const shown = useMemo(()=>{
    const active = available.filter(key=>wanted.includes(key));
    return active.length ? active : available;
  },[available,wanted]);
  const [panel,setPanel] = useState<Panel>();
  const [query,setQuery] = useState('');
  const [area,setArea] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const camera = useRef<AtlasCamera>(null);
  const overview = useRef<AtlasCamera>(null);
  const arm = useRef<{id:number; pose:ExplorePose}>(null);
  const search = useRef<HTMLInputElement>(null);
  const [suggest,setSuggest] = useState(false);
  const [term,setTerm] = useState('');
  const found = useMemo(()=>suggest && term.trim() ? discover(term,catalog?.studies) : null,[suggest,term,catalog]);
  const atlasOnly = found && !found.results.length && !found.regions.length && found.surfaces.length>0;
  const areaOnly = found && !found.results.length && found.regions.length>0;
  const suggestions = !suggest ? [] : !found ? browse : atlasOnly ? found.surfaces.map(item=>({
    label:displayName(item),href:byArea(item.area)+'&structure='+encodeURIComponent(item.id),detail:'구조',
  })) : found.missing ? [
    {label:found.missing.area.label+' 3D로 보기',href:byArea(found.missing.area.id),detail:''},
  ] : [
    ...found.results,
    ...(found.exerciseOnly && !areaOnly ? [] : found.regions).map(a=>({
      label:a.label,href:byArea(a.id),detail:'부위',exact:found.exactAreas.length===1,
    })),
  ].sort((a,b)=>Number(b.exact)-Number(a.exact));
  const ready = status==='ready';
  const index = useMemo(()=>indexSurfaces(items),[items]);
  const matches = useMemo(()=> (query.trim()?findSurfaces(index,query):index)
    .filter(row=>!area || row.item.area===area),[index,query,area]);
  const viewLinks = panel==='구조 목록' ? searchStructures(query).filter(row=>!area || row.area===area) : [];
  const visible = useMemo(()=>new Set(items.filter(item=>shown.includes(item.layer)).map(item=>item.id)),[items,shown]);
  const right = selected?.side==='left' ? items.find(s=>s.side==='right' && s.area===selected.area &&
    s.layer===selected.layer && s.label===selected.label) : selected;
  const elbowPart = right && visit.elbow && elbowSelection(visit.elbow,[right.id]);
  const wristPart = right && visit.wrist && wristSelection(visit.wrist,[right.id]);
  // Radius and ulna also occur in the elbow clip. A wrist hit takes priority.
  const direct = region==='wrist-hand' ? 'wrist' : region==='elbow' ? 'elbow' :
    elbowPart ? 'elbow' : wristPart ? 'wrist' : undefined;
  const nearby = region ? exerciseList(catalog?.studies ?? [],motions).filter(row=>row.areas.includes(region)) : [];
  // Preserve catalog order and the verified comparison variant for the selected side.
  const comparisons = catalog?.studies.filter(study=>nearby.some(row=>row.study===study)) ?? [];
  const match = selected && studiesFor(comparisons,selected.id)[0];
  const exercise = match?.study ?? comparisons[0];
  const linked = selected && region===selected.area ? forStructure(motions,selected) : [];
  const bundled = linked[0] ?? nearby.find(row=>row.full && row.study===exercise)?.full ?? nearby.find(row=>row.full)?.full;
  const fromStudy = cameFrom(studyPath) && new URLSearchParams(location.search).get('from')==='study';

  const pose = arm.current && arm.current.id===visit.active?.id ? arm.current.pose : undefined;
  // Forward navigation can reopen a joint after the user picked a different surface.
  const joint = visit.active?.joint ?? direct;
  const study = joint && visit[joint];
  const action = catalog && joint && study && <JointEntry key={joint} explore fromRegion={!!selected}
    study={study} url={catalog.url} visit={visit.entry(joint)}
    selected={joint===direct && selected?.side==='right' ? (joint==='elbow'?elbowPart:wristPart) : undefined}
    resume={pose} onPose={value=>{if (visit.active) arm.current={id:visit.active.id,pose:value};}}/>;

  function reset() {
    setSelected(undefined);
    setRegion(undefined);
    setFocus({...front(),camera:overview.current ?? undefined});
    overview.current=null;
  }
  function pick(item:Surface,point?:Point) {
    const local = hitRegion(item,point);
    if (!selected) overview.current=camera.current;
    setSelected(item);
    setRegion(local);
    if (!shown.includes(item.layer)) setShown([...shown,item.layer]);
    if (!point || !selected || local!==region || selected.side!==item.side) setFocus(focusFor(local,item.side==='left'));
    if (panel) dialog.current?.close();
  }
  function toggle(key:string) {
    if (shown.includes(key)) {
      if (selected?.layer===key) reset();
      setShown(shown.filter(id=>id!==key));
    } else setShown([...shown,key]);
  }
  function show(next:Panel) {
    setPanel(next);
    dialog.current?.showModal();
  }
  function leave() {
    try {
      const searchTerm = viewLinks.length ? query : search.current?.value;
      rememberVisit({body:{selected:selected?.id,region,shown,camera:camera.current,overview:overview.current,
        query:__DEMO__ ? undefined : searchTerm}});
    }
    catch { /* Navigation still works when history writes are restricted. */ }
  }
  const restored = useRef(false);
  function load(next:Surface[]) {
    setItems(next);
    if (restored.current) {
      if (selected && !next.some(item=>item.id===selected.id)) reset();
      return;
    }
    restored.current=true;
    const saved = previousVisit()?.body;
    if (!saved) return;
    const item = next.find(s=>s.id===saved.selected);
    if (saved.selected && !item) return;
    const local = item && (areas.find(a=>a.id===saved.region)?.id ?? item.area);
    if (item) { setSelected(item); setRegion(local); }
    if (Array.isArray(saved.shown) && saved.shown.length && saved.shown.every((s:string)=>all.includes(s)) &&
      (!item || saved.shown.includes(item.layer))) setShown(saved.shown);
    if (search.current && !search.current.value && typeof saved.query==='string') setTerm(saved.query);
    if (item && validCamera(saved.overview)) overview.current=saved.overview;
    if (validCamera(saved.camera)) setFocus({...(local?focusFor(local,item?.side==='left'):front()),camera:saved.camera});
  }
  useEffect(()=>{
    function dismissPanel() {
      setSuggest(false);
      dialog.current?.close();
      document.querySelector<HTMLDialogElement>('.body-home .favorite-list[open]')?.close();
    }
    window.addEventListener('popstate',dismissPanel);
    return ()=>window.removeEventListener('popstate',dismissPanel);
  },[]);
  useEffect(()=>{
    const escape = (e:KeyboardEvent)=>{
      if (!e.isComposing && e.key==='Escape' && selected && !document.querySelector('dialog[open]')) reset();
    };
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[selected]);

  return <main className="body-home" onClickCapture={event=>{
    if ((event.target as Element).closest('a[href]:not([target="_blank"])')) leave();
  }}>
    <header className="body-top">
      <h1>{fromStudy
        ? <button onClick={returnToStudy}><ArrowLeft size={17}/>운동으로 돌아가기</button>
        : <><span aria-hidden><Activity size={22}/></span>운동해부학 랩</>}</h1>
      {(configured || !__DEMO__) && <form action={studyPath} role="search"
        onBlur={event=>{
          if (!event.currentTarget.contains(event.relatedTarget)) setSuggest(false);
        }}
        onKeyDown={event=>{
          if (event.nativeEvent.isComposing) return;
          if (event.key==='Escape' && suggest) {
            event.preventDefault();
            event.stopPropagation();
            search.current?.focus();
            setSuggest(false);
          }
          if (event.key==='ArrowDown' || event.key==='ArrowUp') {
            const links = Array.from(event.currentTarget.querySelectorAll('a'));
            if (!links.length) return;
            event.preventDefault();
            const index = links.indexOf(event.target as HTMLAnchorElement);
            const next = index+(event.key==='ArrowDown'?1:-1);
            (links[next] ?? search.current)?.focus();
          }
        }}
        onSubmit={event => {
          const value = search.current?.value ?? '';
          const lookup = __DEMO__ ? null : found ?? discover(value,catalog?.studies);
          const results = lookup?.results ?? [];
          const exact = results.find(row=>row.exact);
          if (lookup && (lookup.exerciseOnly || lookup.views.length===1) && results.length===1) {
            event.preventDefault();
            leave();
            location.assign(results[0].href);
            return;
          }
          if (!configured && !__DEMO__ && !exact) {
            const region = !lookup?.exerciseOnly && lookup?.exactAreas.length===1 && lookup.exactAreas[0];
            const injuries = ['부상','증상','부상과증상'].includes(value.replace(/\s/g,''));
            if (region || injuries) {
              event.preventDefault();
              leave();
              location.assign(region ? byArea(region.id) : studyPath+'?q=부상');
              return;
            }
          }
          if (lookup?.missing || (areaOnly && lookup?.exerciseOnly) || ((!configured || lookup?.exerciseOnly) && value.trim() && !exact && results.length>1)) {
            event.preventDefault();
            setSuggest(true);
            const form = event.currentTarget;
            requestAnimationFrame(()=>{
              if (form.contains(document.activeElement)) form.querySelector('a')?.focus();
            });
            return;
          }
          leave();
          setSuggest(false);
          if (!__DEMO__ && !value.trim()) {
            event.preventDefault();
            location.assign(exerciseUrl);
            return;
          }
          if (exact || (!configured && results.length===1 && /[가-힣a-z]/i.test(value) && !findSurfaces(index,value).length)) {
            event.preventDefault();
            location.assign((exact ?? results[0]).href);
            return;
          }
          if (!configured) {
            event.preventDefault();
            setArea('');
            setQuery(search.current?.value ?? '');
            show('구조 목록');
            return;
          }
          if (!__DEMO__) return;
          event.preventDefault();
          try {
            sessionStorage.setItem(searchKey, search.current?.value ?? '');
            location.assign(studyPath + '?view=search');
          } catch { location.assign(studyPath); }
        }}>
        <Search aria-hidden size={19}/>
        <input ref={search} name={__DEMO__ || !configured ? undefined : 'q'} type="search"
          autoComplete="off" value={term}
          onFocus={()=>setSuggest(!__DEMO__)}
          onClick={()=>setSuggest(!__DEMO__)}
          onChange={e=>{setTerm(e.currentTarget.value);setSuggest(!__DEMO__);}}
          aria-label={!configured ? '운동·구조 검색' : __DEMO__ ? '운동·부위 검색' : '운동·부위·부상 검색'}
          placeholder={!configured || __DEMO__ ? '운동, 근육, 뼈 검색' : '운동, 근육, 뼈, 부상 검색'}/>
        <button aria-label="검색"><ArrowRight size={19}/></button>
        {suggestions.length>0 && <ul className="exercise-suggestions" aria-label="운동 검색 결과">
          {areaOnly && found.exerciseOnly && <li className="search-note">이 부위에 연결된 운동이 없어요.</li>}
          {atlasOnly && <li className="search-note">연결된 운동이 없어 전신 구조를 보여 드려요.</li>}
          {found?.missing && <li className="search-note" role="status">{found.missing.notice}</li>}
          {suggestions.map(row=><li key={row.href}>
            <a href={row.href} onMouseDown={e=>e.preventDefault()}>
              {row.label} {row.detail && <small>{row.detail}</small>}<ChevronRight size={16}/>
            </a>
          </li>)}
        </ul>}
      </form>}
      <nav aria-label="탐색">
        {(configured || !__DEMO__) && <a aria-label="운동 찾기" href={exerciseUrl}>운동 찾기 <ChevronRight size={16}/></a>}
        {configured && <Favorites/>}
        <button aria-label="더 보기" title="더 보기" onClick={()=>show('더 보기')}><Ellipsis size={22}/></button>
      </nav>
    </header>
    <div className="body-stage" data-state={status}>
      <AtlasView focus={focus} visible={visible} onLoad={load} onCamera={v=>camera.current=v}
        selected={selected?.id ?? null} onSelect={pick} onStatus={setStatus}
        paused={!!visit.active} zoomStep={zoom}/>
      {ready && <div className="body-zoom">
        <button title="확대" aria-label="확대" onClick={()=>setZoom(n=>n+1)}><Plus/></button>
        <button title="축소" aria-label="축소" onClick={()=>setZoom(n=>n-1)}><Minus/></button>
        <button title="시점 복원" aria-label="시점 복원" onClick={()=>setFocus(selected && region ? focusFor(region,selected.side==='left'):front())}><Expand size={19}/></button>
      </div>}
      {selected && <section className="body-picked" aria-label="선택한 구조">
        <button onClick={reset}><ArrowLeft size={17}/>전신으로</button>
        <p>{areas.find(a=>a.id===region)?.label} · {layers[selected.layer]}</p>
        <h2>{displayName(selected)}</h2>
        <a href={atlasPath+'?structure='+encodeURIComponent(selected.id)}>구조 자세히 보기 <ChevronRight size={15}/></a>
        {action}
        {(bundled || exercise) && <div className="body-related">
          {!(bundled && exercise) && <span>{match || linked.length ? '이 구조가 보이는 운동' : '같은 부위 운동'}</span>}
          {bundled && <a href={motionUrl(bundled.id,selected.id)}>전신 {bundled.label} 열기 <ChevronRight size={15}/></a>}
          {exercise && <a href={studyPath+'?'+(match?.params ?? new URLSearchParams({study:exercise.id}))}>
            {exercise.label}{bundled ? ' 비교' : ''} 열기 <ChevronRight size={15}/></a>}
          {region && (nearby.length>1 || linked.length>1) && <a href={byArea(region)+
            (bundled && region===selected.area ? '&structure='+encodeURIComponent(selected.id) : '')}>더 보기</a>}
        </div>}
      </section>}
      {!selected && visit.active && <div hidden>{action}</div>}
      {error && <p className="body-alert" role="alert">운동을 불러오지 못했어요. <button onClick={retry}>다시 시도</button></p>}
    </div>
    <footer className="body-tools">
      {!__DEMO__ && <a className="pose-link" href="/?pose=free"><Move3d size={18}/>관절 움직이기</a>}
      {ready && <div>
        <button onClick={()=>setFocus({...focus,back:false,camera:undefined})}>앞면</button>
        <button onClick={()=>setFocus({...focus,back:true,camera:undefined})}>뒷면</button>
      </div>}
      <button onClick={()=>show('구조 목록')}><ListFilter size={18}/>구조 목록</button>
      {ready && <button onClick={()=>show('표시층')}><Layers size={18}/>표시층{shown.length!==available.length && ' '+shown.length}</button>}
      {!ready && <a href={atlasPath}>상세 지도</a>}
    </footer>
    <dialog className="body-sheet" ref={dialog} aria-label={panel} onClose={()=>setPanel(undefined)}>
      <header><h2>{panel}</h2><button aria-label="닫기" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
      {panel==='구조 목록' && <>
        <input autoFocus type="search" placeholder="구조 이름 검색" aria-label="구조 이름 검색" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="부위" value={area} onChange={e=>setArea(e.target.value)}>
          <option value="">전신</option>{areas.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
        <div className="body-list">{matches.map(({item})=><button key={item.id} onClick={()=>pick(item)}>
          {displayName(item)}<small>{layers[item.layer]}</small></button>)}
          {!!viewLinks.length && <>
            <p>이 구조를 볼 수 있는 운동</p>
            {viewLinks.map(row=><a key={row.id} href={row.href}>{row.label} <small>{row.detail}</small></a>)}
          </>}
          {!matches.length && !viewLinks.length && <p>{items.length?'일치하는 구조가 없습니다.':status==='loading'?'전신 자료를 불러오는 중…':'구조 목록을 아직 사용할 수 없습니다.'}</p>}
        </div>
      </>}
      {panel==='표시층' && <>{Object.entries(layers).filter(([key])=>available.includes(key)).map(([key,label])=>
        <label key={key}><input type="checkbox" checked={shown.includes(key)} disabled={shown.length===1 && shown.includes(key)}
          onChange={()=>toggle(key)}/>{label}</label>)}
        <button onClick={()=>setShown(all)}>모두 표시</button></>}
      {panel==='더 보기' && <>
        <a href={atlasPath}>상세 지도 열기 <ArrowRight size={16}/></a>
        {(configured || !__DEMO__) && <a href={areaUrl}>부위별 운동 찾기 <ArrowRight size={16}/></a>}
        {!__DEMO__ && <a href={studyPath+'?q=부상'}>부상과 증상 <ArrowRight size={16}/></a>}
        {!configured && <p>추가 운동과 근육이 보이는 팔꿈치·손목 조작에는 별도 운동 자료가 필요합니다.</p>}
        <LicenseLink />
        <h3>자료 정보</h3>
        <p>청록색은 고른 구조를 표시합니다. 이 모형은 주요 구조의 위치를 보여주며 일부 표면은 겹치거나 떨어져 있습니다.</p>
        <p><a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html">BodyParts3D</a>, © The Database Center for Life Science · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. 4.0 축소 모델의 주요 구조를 골라 형식과 좌표계를 변환하고 일부 표면을 다듬었습니다.</p>
      </>}
    </dialog>
  </main>;
}
