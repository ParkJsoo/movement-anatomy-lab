import { availableJoints } from './useJointVisit';
import { wristSelection } from './wristParts';
import { supportsWrist } from './wristPose';
import { JointEntry, elbowSelection } from './ElbowEntry';
import { supportsElbow } from './elbowPose';
import { useEffect, useId, useRef, useState } from 'react';
import { BODY_GROUPS, STATIC_SURFACES } from './bodyAreas';
import { atlasPath, type Surface } from './atlas';
import { findSurfaces, indexSurfaces } from './atlasSearch';
import { studiesFor } from './structureLinks';
import { motions, motionTerms, motionUrl, studyUrl } from './motions';
import { conditions } from './conditions';
import { loadPreview, type Study } from './motion';
import { ArrowUpRight, Search, ChevronRight, Play, Scale } from 'lucide-react';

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

declare const __ATLAS_NAMES__: Omit<Surface, 'fit'>[];
const surfaceIndex = indexSurfaces(__ATLAS_NAMES__);

const aliases = new Map([
  ['heel-raise', '카프레이즈 카프레이스 calf raise'], ['elbow-flexion', '암컬 바이셉스컬 이두컬 biceps curl'],
  ['squat', '스쿼팅 스쾃 스쿼트 squat'], ['knee-curl', '레그컬 leg curl'],
  ['seated-knee-extension', '레그익스텐션 leg extension'], ['side-hip-abduction', '힙어브덕션 hip abduction'],
  ['shoulder-elevation', '프론트레이즈 사이드레터럴레이즈 lateral raise front raise'],
  ['supine-elbow-extension', '라잉트라이셉스익스텐션 lying triceps extension'],
]);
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

function ExerciseLinks({ studies, catalogUrl }: { studies: Study[]; catalogUrl?: URL }) {
  return <ul className="motion-directory">
    {studies.map(study => {
      const motion = motions.find(m=>m.id===study.id);
      const clips = study.clips.map(clip=>clip.label).join(' · ');
      return <li key={study.id}>
        <a href={studyUrl(study.id)}>
          {catalogUrl && <Preview study={study} url={catalogUrl} />}
          {catalogUrl && <span className="exercise-play" aria-hidden><Play fill="currentColor" size={15} /></span>}
          <span className="exercise-copy"><span>{study.region}</span><strong>{study.label}</strong>
            <span>{clips}</span></span>
        </a>
        {motion && <a className="exercise-full" href={motionUrl(motion.id)}>전신 {motion.label}<ChevronRight size={15} aria-hidden/></a>}
      </li>;
    })}
  </ul>;
}

export function StudyDirectory({ studies, catalogUrl, startWithExercises = true }: { studies: Study[]; catalogUrl?: URL; startWithExercises?: boolean }) {
  const [byExercise, setByExercise] = useState(() => studies.length > 0 && (startWithExercises || studies.every(study => !study.bodyAreas)));
  const [groupId, setGroupId] = useState<string>(() => (
    BODY_GROUPS.find(group => group.areas.some(area => studies.some(study => study.bodyAreas?.includes(area.id)))) ??
    BODY_GROUPS.find(group => group.areas.some(area => STATIC_SURFACES[area.id])) ??
    BODY_GROUPS[0]
  ).id);
  const [direct,setDirect] = useState(()=>new URLSearchParams(location.search).get('joint'));
  const [query, setQuery] = useState(()=>direct ? '' : initialQuery());
  const term = compact(query);
  // A general area search can include structures shared with another joint.
  // Keep related playback results, but offer only the requested handle.
  const namedJoint = /^(?:오른쪽)?(팔꿈치|손목)$/.exec(term)?.[1];
  const jointQuery = /^(?:오른쪽)?(팔꿈치|손목)?(?:직접)?(?:움직이기|조작)$/.exec(term);
  const matches = (...names: string[]) => names.some(name => compact(name).includes(term));
  const regions = areaNames.filter(a => matches(a.label) || term === compact(a.group) || (term === '하지' && a.group === '골반·하지'));
  const surfaces = term ? findSurfaces(surfaceIndex, query) : [];
  const linked = new Set(surfaces.flatMap(({item}) => studiesFor(studies, item.id).map(match => match.study)));
  const exercises = studies.filter(s => jointQuery
    ? (jointQuery[1]!=='손목' && supportsElbow(s)) || (jointQuery[1]!=='팔꿈치' && supportsWrist(s))
    : !term || linked.has(s) || matches(s.label, s.region, s.id, aliases.get(s.id) ?? '',
    ...s.clips.map(c => c.label)) || motions.some(m=>m.id===s.id && matches(...motionTerms(m))) || regions.some(a => s.bodyAreas?.includes(a.id)));
  const candidates = availableJoints(byExercise ? exercises : studies);
  const elbow = byExercise && namedJoint==='손목' ? undefined : candidates.elbow;
  const part = !namedJoint && elbow ? elbowSelection(elbow, surfaces.map(({item})=>item.id)) : undefined;
  const wrist = byExercise && namedJoint==='팔꿈치' ? undefined : candidates.wrist;
  const handPart = !namedJoint && wrist ? wristSelection(wrist,surfaces.map(({item})=>item.id)) : undefined;
  function finish() {
    if (!direct) return;
    setDirect(null);
    const address = new URL(location.href);
    address.searchParams.delete('joint');
    if (address.searchParams.get('load')==='compare') address.searchParams.delete('load');
    history.replaceState(history.state,'',address);
  }
  const injuries = term ? conditions.filter(c => matches(c.title, c.location, c.overlay, topicAliases.get(c.id) ?? '') ||
    regions.some(a => a.id === c.area)) : [];
  const areaPanel = useId();
  const group = BODY_GROUPS.find(group => group.id === groupId) ?? BODY_GROUPS[0];
  const unassigned = studies.filter(study => !study.bodyAreas);
  return <div className="discovery">
    <div className="discovery-tools">
      <div className="motion-controls" role="group" aria-label="탐색 방식">
        <button disabled={!studies.length} aria-pressed={byExercise} onClick={() => setByExercise(true)}>운동으로 보기</button>
        <button aria-pressed={!byExercise} onClick={() => setByExercise(false)}>부위로 보기</button>
      </div>
      {byExercise && <label className="exercise-search"><Search size={20} aria-hidden />
        <input type="search" aria-label={__DEMO__ ? '운동·부위 검색' : '운동·부위·부상 검색'}
          placeholder={__DEMO__ ? '운동, 근육, 뼈, 부위 검색' : '운동, 근육, 뼈, 부위, 부상 검색'} value={query}
          onChange={event => setQuery(event.target.value)} />
      </label>}
    </div>
    {byExercise ? <>
      <div className="joint-entries">
        {elbow && (!term || namedJoint || jointQuery || part || matches(elbow.label,aliases.get(elbow.id) ?? '')) &&
          <JointEntry study={elbow} url={catalogUrl} selected={part} autoOpen={direct==='elbow' || direct==='reach'} startReach={direct==='reach'} onReturn={finish} />}
        {wrist && (!term || namedJoint || jointQuery || handPart || matches(wrist.label,'손목 폄','wrist')) &&
          <JointEntry study={wrist} url={catalogUrl} selected={handPart} autoOpen={direct==='wrist'} onReturn={finish} />}
        {!term && elbow && catalogUrl && <a href={loadComparisonPath} className="discovery-load">
          <Scale size={19} aria-hidden/>팔꿈치 부하 비교<ArrowUpRight size={17} aria-hidden/>
        </a>}
      </div>
      <p className="exercise-count" role="status">{term && !exercises.length && !injuries.length
        ? '일치하는 항목이 없습니다. 다른 운동명이나 부위를 검색하세요.'
        : '운동 재생 ' + exercises.length + '개' + (term && !__DEMO__ ? ' · 부상과 증상 ' + injuries.length + '개' : '')}</p>
      {exercises.length > 0 && <ExerciseLinks studies={exercises} catalogUrl={catalogUrl} />}
      {injuries.length > 0 && <section className="injury-results"><h2>부상과 증상</h2>
        {injuries.map(topic => <a key={topic.id} href={atlasPath + '?condition=' + topic.id}>{topic.title}</a>)}
      </section>}
      {catalogUrl && exercises.length>0 && <PreviewCredits studies={exercises}/>}
    </> : <>
      <div className="motion-controls" role="group" aria-label="전신 부위">
        {BODY_GROUPS.map(option => <button key={option.id} aria-pressed={option.id === group.id} aria-controls={areaPanel}
          onClick={() => setGroupId(option.id)}>{option.label}</button>)}
      </div>
      <section id={areaPanel} className="motion-body-group" aria-label={group.label}>
        <h2>{group.label}</h2>
        <ul className="motion-areas">
          {group.areas.map(area => {
            const available = studies.filter(study => study.bodyAreas?.includes(area.id));
            const joint = area.id==='elbow' ? elbow : area.id==='wrist-hand' ? wrist : undefined;
            const surface = STATIC_SURFACES[area.id];
            const topics = conditions.filter(topic => topic.area === area.id);
            return <li key={area.id}>
              <h3>{area.label}</h3>
              {joint && <JointEntry study={joint} url={catalogUrl} />}
              <a href={atlasPath + '?area=' + area.id}>{area.label} 정적 지도</a>
              {surface && <a href={`/anatomy?area=${area.id}`}>{surface.label}</a>}
              {available.length > 0 && <ul>{available.map(study => <li key={study.id}>
                <a href={`${studyPath}?study=${encodeURIComponent(study.id)}`}>{study.label} 운동 장면</a>
              </li>)}</ul>}
              {!available.length && <p>연결된 운동 장면 없음</p>}
              {topics.length > 0 && <div className="area-topics">
                <strong>부상과 증상</strong>
                {topics.map(topic => <a key={topic.id} href={atlasPath + '?condition=' + topic.id}>{topic.title}</a>)}
              </div>}
            </li>;
          })}
        </ul>
      </section>
      {unassigned.length > 0 && <section className="motion-unassigned" aria-label="분류되지 않은 운동">
        <h2>분류되지 않은 운동</h2><ExerciseLinks studies={unassigned} />
      </section>}
    </>}
  </div>;
}
