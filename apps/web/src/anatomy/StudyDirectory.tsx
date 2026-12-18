import { availableJoints } from './useJointVisit';
import { wristSelection } from './wristParts';
import { supportsWrist } from './wristPose';
import { JointEntry, elbowSelection } from './ElbowEntry';
import { supportsElbow } from './elbowPose';
import { useEffect, useRef, useState } from 'react';
import { BODY_GROUPS, type BodyAreaId } from './bodyAreas';
import { surfaceIndex, structureRank } from './motionStructures';
import { atlasPath } from './atlas';
import { findSurfaces } from './atlasSearch';
import { previousVisit, rememberVisit, studiesFor } from './structureLinks';
import { motions, motionTerms, motionUrl, searchStructures, studyUrl } from './motions';
import { conditions } from './conditions';
import { loadPreview, type Study } from './motion';
import { ArrowLeft, Search, ChevronRight, Play, Scale, Layers, PersonStanding, X } from 'lucide-react';

import { AreaExplorer } from './AreaExplorer';
import { Favorites } from './Favorites';
import { aliases, categories, category, exerciseList, type Exercise } from './exerciseGroups';
import './discovery.css';

export const studyPath = '/anatomy/studies';
export const searchKey = 'movement-anatomy.demo.search';

function initialQuery() {
  const params = new URLSearchParams(location.search);
  if (__DEMO__ && params.get('view') === 'search') {
    try {
      const query = sessionStorage.getItem(searchKey);
      sessionStorage.removeItem(searchKey);
      return query ?? '';
    } catch { return ''; }
  }
  return params.get('q') ?? '';
}

const topicAliases = new Map([
  ['slap','슬랩'], ['carpal','수근관증후군'], ['mallet','망치손가락'],
  ['tennis','테니스엘보우'], ['golf','골프엘보우'], ['disc','허리디스크'],
]);
const areaNames = BODY_GROUPS.flatMap(group => group.areas.map(area => ({ ...area, group: group.label })));
const compact = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\s·-]/g, '');

export function Preview({ study, url }: { study: Study; url: URL }) {
  const [image, setImage] = useState('');
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = '';
    const load = () => {
      loadPreview(study.clips[0], url, controller.signal).then(blob => {
        if (blob && !controller.signal.aborted) {
          objectUrl = URL.createObjectURL(blob);
          setImage(objectUrl);
        }
      }).catch(() => { /* Optional previews never block navigation. */ });
    };
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); load(); }
    }) : null;
    if (observer && box.current) observer.observe(box.current);
    else load();
    return () => { observer?.disconnect(); controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [study, url]);
  return <span ref={box} className="exercise-preview" data-preview={supportsElbow(study) || supportsWrist(study) ? study.id : undefined} aria-hidden>
    {image ? <img src={image} alt="" onError={() => setImage('')} /> : <ChevronRight size={20} />}
  </span>;
}

export function PreviewCredits({studies}:{studies:Study[]}) {
  const credits=new Map(studies.flatMap(study=>study.attributions.map(a=>[JSON.stringify(a),a] as const)));
  return credits.size ? <details className="preview-credits">
    <summary>장면 출처와 이용 조건</summary>
    {[...credits].map(([key,a])=><p key={key}>
      <a href={a.source} target="_blank" rel="noreferrer">{a.credit}</a> · <a href={a.licenseUrl} target="_blank" rel="noreferrer">{a.license}</a> · {a.changes}
    </p>)}
  </details> : null;
}

const loadComparisonPath=studyPath+'?joint=elbow&load=compare';

type DirectoryProps = {studies:Study[]; catalogUrl?:URL; startWithExercises?:boolean};

export function StudyDirectory({studies,catalogUrl,startWithExercises=true}:DirectoryProps) {
  const [saved] = useState(()=>previousVisit()?.directory);
  const [direct,setDirect] = useState(()=>new URLSearchParams(location.search).get('joint'));
  const [byExercise,setMode] = useState<boolean>(()=>!!direct || (saved?.exercise ?? startWithExercises));
  const [region,setRegion] = useState<string|null>(()=>saved?.region ?? new URLSearchParams(location.search).get('region'));
  const [filter,setFilter] = useState<string>(()=>saved?.filter ?? '');
  const [query,setQuery] = useState<string>(()=>direct ? '' : saved?.query ?? initialQuery());
  const [inspection,setInspection] = useState<{id:string;bones:boolean}|undefined>(()=>{
    if (saved || byExercise || query) return saved?.inspection;
    const ids = new URLSearchParams(location.search).getAll('structure');
    if (ids.length===1 && surfaceIndex.some(({item})=>item.area===region && item.id===ids[0])) {
      return {id:ids[0],bones:false};
    }
  });
  const search = useRef<HTMLInputElement>(null);
  const term = compact(query);
  const matches = (...names:string[])=>names.some(name=>compact(name).includes(term));
  const namedJoint = /^(?:오른쪽)?(팔꿈치|손목)$/.exec(term)?.[1];
  const jointQuery = /^(?:오른쪽)?(팔꿈치|손목)?(?:직접)?(?:움직이기|조작)$/.exec(term);
  const jointTerm = namedJoint ?? jointQuery?.[1];
  const regions = areaNames.filter(a=>jointTerm ? a.label.includes(jointTerm) : matches(a.label) || (a.id==='hip' && matches('엉덩이','엉덩관절','둔부')) || term===compact(a.group) ||
    (term==='하지' && a.group==='골반·하지') || (term==='하체' && a.group==='골반·하지') ||
    (term==='상체' && (a.group==='상지' || a.group==='몸통·척추')));
  const surfaces = term ? findSurfaces(surfaceIndex,query).map(({item})=>item) : [];
  const linked = new Set(surfaces.flatMap(item=>studiesFor(studies,item.id).map(match=>match.study)));
  const all = exerciseList(studies,motions);
  const views = searchStructures(query);
  const viewOnly = views.some(row=>row.sceneOnly) && !surfaces.length && !regions.length;
  const exercises = all.filter(({id,label,study,areas,full})=>jointQuery
    ? study && ((jointQuery[1]!=='손목' && supportsElbow(study)) || (jointQuery[1]!=='팔꿈치' && supportsWrist(study)))
    : !term || matches(label,id,aliases.get(id) ?? '') ||
      (study && (linked.has(study) || matches(study.label,study.region,...study.clips.map(c=>c.label)))) ||
      (full && (views.some(view=>view.id===id) || matches(...motionTerms(full)))) || regions.some(a=>areas.includes(a.id)));
  if (views.length) {
    const rank = new Map(views.map((row,i)=>[row.id,i]));
    exercises.sort((a,b)=>(rank.get(a.id) ?? views.length)-(rank.get(b.id) ?? views.length));
  }
  const allInjuries = !__DEMO__ && ['부상','증상','부상과증상'].includes(term);
  const injuries = term ? conditions.filter(c=>allInjuries || matches(c.title,c.location,c.overlay,topicAliases.get(c.id) ?? '') ||
    regions.some(a=>a.id===c.area)) : [];

  // Exact regions take priority over incidental substrings (목 vs 손목).
  const related = areaNames.filter(a=>surfaces.some(s=>s.area===a.id) || injuries.some(c=>c.area===a.id) ||
    exercises.some(s=>s.areas.includes(a.id)));
  const options = regions.length ? regions : related;
  const active = options.find(a=>a.id===region) ?? options.find(a=>a.label.split('·').includes(term)) ??
    options.find(a=>a.id===surfaces[0]?.area) ?? options.find(a=>a.id==='knee') ?? options[0];
  const groups = views.length>0 && exercises.length===views.length
    ? [{name:viewOnly?'이 근육을 볼 수 있는 운동':'이 구조를 볼 수 있는 운동',rows:exercises}]
    : categories.map(name=>({name,rows:exercises.filter(row=>category(row)===name)}))
    .filter(group=>group.rows.length);
  // Full-body is a filter across regions, not an extra shelf in the unfiltered list.
  const fullRows = exercises.filter(row=>row.full);
  const filters = fullRows.length && fullRows.length<exercises.length
    ? [{name:'전신 3D',rows:fullRows},...groups] : groups;
  const current = filters.find(g=>g.name===filter);

  const autoSelected = !regions.length && surfaces.find(item=>item.area===active?.id);
  const chosen = inspection?.id ?? (autoSelected ? autoSelected.id : undefined);
  const ids = !byExercise && chosen ? [chosen] : surfaces.map(item=>item.id);
  const selected = !byExercise && chosen ? surfaceIndex.find(row=>row.item.id===chosen)?.item : undefined;
  const rows = byExercise || viewOnly ? current?.rows ?? exercises :
    active && !allInjuries ? all.filter(row=>row.areas.includes(active.id) ||
      (selected && row.full && structureRank(row.full,selected)>=0)) : [];
  const candidates = availableJoints(rows.flatMap(row=>row.study ?? []));
  const elbow = jointTerm==='손목' ? undefined : candidates.elbow;
  const wrist = jointTerm==='팔꿈치' ? undefined : candidates.wrist;
  const left = selected ? selected.side==='left' : /^(?:왼쪽|왼|좌측|left)/.test(term);
  const part = (selected || !namedJoint) && elbow ? elbowSelection(elbow,ids) : undefined;
  const handPart = (selected || !namedJoint) && wrist ? wristSelection(wrist,ids) : undefined;

  function finish() {
    if (!direct) return;
    setDirect(null);
    const address = new URL(location.href);
    address.searchParams.delete('joint');
    if (address.searchParams.get('load')==='compare') address.searchParams.delete('load');
    history.replaceState(history.state,'',address);
  }
  function find(value:string) {
    setQuery(value);
    setRegion(null);
    setInspection(undefined);
    setFilter('');
  }
  function list(entries:Exercise[]) {
    return <ul className="motion-directory">
      {entries.map(({id,label,full,study})=>{
        const Icon = full?.Icon;
        const view = selected ? undefined : views.find(row=>row.id===id);
        const match = selected && study && studiesFor([study],selected.id)[0];
        const playback = match ? studyPath+'?'+match.params : studyUrl(id);
        const clips = study?.clips.map(c=>c.label).join(' · ');
        const showElbow = !left && study && study===elbow && (!byExercise || !term || namedJoint || jointQuery || part || matches(label,aliases.get(id) ?? ''));
        const showWrist = !left && study && study===wrist && (!byExercise || !term || namedJoint || jointQuery || handPart || matches(label,'손목 폄','wrist'));
        return <li key={id}>
          <a className="exercise-open" href={view?.href ?? (full ? motionUrl(id,selected?.id) : playback)}
            aria-label={full?'전신 '+label+(view?' '+view.detail:''):undefined}>
            {Icon ? <Icon/> : !full && study && catalogUrl ? <Preview study={study} url={catalogUrl}/> :
              <span className="exercise-preview"><PersonStanding size={44} aria-hidden/></span>}
            <span className="exercise-copy"><strong>{label}</strong>
              <span>{view?.detail ?? (full ? '전신 3D' : study?.region)}</span>
            </span>
            <Play aria-hidden size={16} fill="currentColor"/>
          </a>
          {full && study && <a className="exercise-extra" href={playback}>
            {clips} 비교 <ChevronRight size={16} aria-hidden/></a>}
          {catalogUrl && study && (showElbow || showWrist) && <div className="exercise-actions">
            <JointEntry study={study} url={catalogUrl} selected={showElbow?part:handPart}
              autoOpen={showElbow ? direct==='elbow' || direct==='reach' : direct==='wrist'}
              startReach={direct==='reach'} onReturn={finish}/>
            {showElbow && <a href={loadComparisonPath} aria-label="팔꿈치 부하 비교"><Scale size={16} aria-hidden/>부하 비교</a>}
          </div>}
        </li>;
      })}
    </ul>;
  }
  function injuryLinks(entries:typeof injuries) {
    return entries.map(c=><a key={c.id} href={atlasPath+'?condition='+c.id}>{c.title}<ChevronRight size={16} aria-hidden/></a>);
  }
  const empty = <div className="directory-empty" role="status">
    <p>일치하는 항목이 없습니다.</p>
    {term && <button onClick={()=>{find('');search.current?.focus();}}>검색 초기화</button>}
  </div>;
  return <div className="discovery" onClickCapture={event=>{
    if ((event.target as Element).closest('a[href]:not([target="_blank"])')) {
      try { rememberVisit({directory:{exercise:byExercise,filter,region:active?.id ?? region,inspection,query:__DEMO__ ? undefined : query}}); }
      catch { /* Links also work without history state. */ }
    }
  }}>
    <header className="directory-top">
      <a href="/anatomy"><ArrowLeft size={18} aria-hidden/>전신으로</a>
      <div role="group" aria-label="탐색 방식" className="directory-mode">
        <button aria-pressed={byExercise} onClick={()=>setMode(true)}><Layers size={17} aria-hidden/>운동으로 보기</button>
        <button aria-pressed={!byExercise} onClick={()=>setMode(false)}><PersonStanding size={19} aria-hidden/>부위로 보기</button>
      </div>
      <div className="exercise-search"><Search size={19} aria-hidden/>
        <input type="search" ref={search} aria-label={__DEMO__ ? '운동·부위 검색' : '운동·부위·부상 검색'}
          placeholder={__DEMO__ ? '운동, 부위, 근육, 뼈 검색' : '운동, 부위, 근육, 뼈, 부상 검색'}
          value={query} onChange={event=>find(event.target.value)}/>
        {query && <button aria-label="검색 지우기" onClick={()=>{find('');search.current?.focus();}}><X size={18}/></button>}
      </div>
      {catalogUrl && <Favorites/>}
    </header>
    {byExercise || viewOnly ? <>
      {filters.length>1 && <nav className="exercise-categories" aria-label="운동 분류">
        <select aria-label="운동 분류 선택" value={current?.name ?? ''} onChange={e=>setFilter(e.target.value)}>
          <option value="">전체 운동 · {exercises.length}</option>
          {filters.map(g=><option key={g.name} value={g.name}>{g.name} · {g.rows.length}</option>)}
        </select>
        <button aria-pressed={!current} onClick={()=>setFilter('')}>전체 <span>{exercises.length}</span></button>
        {filters.map(g=><button key={g.name} aria-pressed={current===g} onClick={()=>setFilter(g.name)}>
          {g.name} <span>{g.rows.length}</span></button>)}
      </nav>}
      {!rows.length && (!injuries.length || regions.length>0) && (active ?
        <div className="directory-empty" role="status">
          <p>이 검색어에 연결된 운동이 없어요.</p>
          <button onClick={()=>setMode(false)}>{active.label} 3D로 보기</button>
        </div> : empty)}
      {(current ? [current] : groups).map(g=><section key={g.name} className="exercise-group" aria-label={g.name}>
        <h2>{g.name} <small>{g.rows.length}</small></h2>{list(g.rows)}
      </section>)}
      {!!rows.length && views.length>0 && !viewOnly && active && surfaces.length>0 &&
        <button className="structure-area" onClick={()=>setMode(false)}>{active.label} 3D로 보기</button>}
      {!!injuries.length && <section className="injury-results"><h2>부상과 증상</h2>
        {injuryLinks(injuries)}
      </section>}
    </> : allInjuries && injuries.length ? areaNames.map(area=>{
      const topics = injuries.filter(c=>c.area===area.id);
      return topics.length ? <section key={area.id} className="injury-results" aria-label={area.label}>
        <h2>{area.label} <small>{topics.length}</small></h2>
        {injuryLinks(topics)}
      </section> : null;
    }) : active ? <AreaExplorer options={options} area={active} choose={(id:BodyAreaId)=>{setRegion(id);setInspection(undefined);}}
      chosen={chosen} bones={!!inspection?.bones} inspect={(id,bones)=>setInspection({id,bones})}>
      <section className="exercise-group" aria-label="관련 운동">
        <h2>관련 운동 <small>{rows.length}</small></h2>
        {rows.length ? list(rows) : <p>이 부위에 연결된 운동은 아직 없어요.</p>}
      </section>
    </AreaExplorer> : empty}
    {catalogUrl && <PreviewCredits studies={rows.flatMap(row=>row.study ?? [])}/>}
  </div>;
}
