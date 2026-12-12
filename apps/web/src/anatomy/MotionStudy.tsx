import { BookOpen, Presentation, Tag } from 'lucide-react';
import { ExerciseTopics } from './ExerciseTopics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnatomyViewer, type ViewerHandle, type ViewPreset } from './AnatomyViewer';
import { MOTION_LAYERS, type MotionLayer, assertStudyStructureNotes, loadMotion, matchingFrame, mergeBounds, phaseForFrame, type MotionClip, type Study } from './motion';
import { motionStudyVersion, MOTION_SCENE_KEY, validateMotionScene, type MotionScene } from './motionScene';
import { ClassScenes, classScene } from './ClassScenes';
import { MotionPlayback } from './MotionPlayback';
import { SceneQuestions } from './SceneQuestions';
import type { LessonLink } from './physiology';
import { PhysiologyLessons } from './PhysiologyLessons';
import { StudyDirectory, studyPath } from './StudyDirectory';
import type { CameraState } from './scene';
import './anatomy.css';
import './motionStudy.css';
import './studyRoom.css';
import { exerciseFragment, resolveExercise, type ExerciseTarget } from './exerciseLink';

import { configuredCatalog, errorMessage, useStudies } from './useStudies';

const allLayers = Object.keys(MOTION_LAYERS) as MotionLayer[];
const viewPresets: [ViewPreset, string][] = [['front', '앞'], ['back', '뒤'], ['side', '옆'], ['oblique', '비스듬히'], ['above', '위에서'], ['fit', '전체 맞춤']];
export default function MotionStudy() {
  const { catalog, error, retry } = useStudies();
  const params = new URLSearchParams(window.location.search);
  const selected = params.get('study');
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const changed = () => setHash(window.location.hash);
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  const target = catalog && !window.location.search && hash ? resolveExercise(catalog.studies, hash) : null;
  const study = hash ? target?.study : catalog?.studies.find(study => study.id === selected);
  return <div className="anatomy-app">
    <header className="anatomy-header"><a href="/anatomy" className="anatomy-brand">Movement Anatomy Lab</a>
      <a href="/anatomy/atlas">전신 지도</a><a href={`${studyPath}?view=exercise`}>운동 목록</a></header>
    <main className="anatomy-main motion-main">
      {!study && <div className="anatomy-heading"><div><h1>운동 장면</h1><p>부위와 운동을 골라 해부 구조의 움직임을 살펴보세요.</p></div></div>}
      {!study && <ClassScenes />}
      {!configuredCatalog && <p>이 환경에 연결된 운동 장면이 없습니다.</p>}
      {error && <div role="alert"><p>{error}</p><button onClick={retry}>목록 다시 불러오기</button></div>}
      {!catalog && (!configuredCatalog || error) && <StudyDirectory studies={[]} />}
      {configuredCatalog && !catalog && !error && <p role="status">운동 목록을 불러오는 중…</p>}
      {catalog && !study && <>
        {hash && <p role="alert">운동 연결을 열 수 없습니다. 운동과 단계, 콘텐츠 버전을 확인하세요. 아래에서 다른 운동을 선택할 수 있습니다.</p>}
        {!hash && selected && <p role="alert">목록에 없는 운동입니다.</p>}
        <StudyDirectory studies={catalog.studies} startWithExercises={params.get('view') === 'exercise'} />
      </>}
      {catalog && study && <LoadedStudy key={JSON.stringify([study.id, hash])} target={target} study={study} url={catalog.url} />}
    </main>
  </div>;
}

function LoadedStudy({ study, url, target }: { study: Study; url: URL; target: ExerciseTarget | null }) {
  const [clips, setClips] = useState<[MotionClip, MotionClip] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    Promise.all([loadMotion(study.clips[0], url, controller.signal), loadMotion(study.clips[1], url, controller.signal)])
      .then(value => {
        if (controller.signal.aborted) return;
        assertStudyStructureNotes(study, value);
        setClips(value);
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        controller.abort();
        setError(errorMessage(error));
      });
    return () => controller.abort();
  }, [study, url, attempt]);
  if (clips) {
    const item = new URLSearchParams(window.location.search).get('item');
    try {
      const initial = item === null ? undefined : classScene(study, clips, item);
      return <StudyPlayer target={target} study={study} clips={clips} initial={initial} current={item ?? undefined} />;
    } catch (error) {
      return <><p role="alert">{errorMessage(error)}</p><ClassScenes /></>;
    }
  }
  if (error) return <div role="alert"><p>{error}</p><button onClick={() => setAttempt(attempt + 1)}>장면 다시 불러오기</button></div>;
  return <p role="status">두 운동의 3D 표면과 프레임을 확인하는 중…</p>;
}

function StudyPlayer({ study, clips, initial, current, target }: {
  target: ExerciseTarget | null;
  study: Study; clips: [MotionClip, MotionClip]; initial?: MotionScene; current?: string;
}) {
  const [frame, setFrame] = useState(initial?.frame ?? (target ? study.clips[target.variant].starts[target.phase] : 0));
  const [labels, setLabels] = useState(true);
  const [present, setPresent] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [variant, setVariant] = useState<0 | 1>(initial?.variant ?? target?.variant ?? 0);
  const [compare, setCompare] = useState(initial?.compare ?? false);
  const [isolated, setIsolated] = useState(initial?.isolated ?? false);
  const [layers, setLayers] = useState<MotionLayer[]>(initial?.layers ?? allLayers);
  const [selected, setSelected] = useState<string | null>(initial ? initial.selected : study.initialStructure ?? null);
  const [notice, setNotice] = useState('');
  const [requestedLesson, setRequestedLesson] = useState<LessonLink | null>(null);
  const [jumpId, setJumpId] = useState(0);
  const viewers = useRef<HTMLDivElement>(null);
  const first = useRef<ViewerHandle>(null);
  const second = useRef<ViewerHandle>(null);
  const camera = useRef<CameraState | null>(initial?.camera ?? null);
  const startView = study.initialView ?? (study.id === 'heel-raise' || study.id === 'squat' ? 'side' : 'back');
  const autoView = useRef<ViewPreset | null>(initial?.camera ? null : startView);
  const refs = [first, second] as const;
  const motionBounds = useMemo(() => mergeBounds(clips[0].bounds, clips[1].bounds), [clips]);
  const frameBounds = useMemo(() => {
    if (!study.frameStructures) return;
    const ids = new Set(study.frameStructures);
    if (selected && !ids.has(selected)) return;
    const framing = clips.flatMap(clip => clip.structures.filter(s => ids.has(s.id)));
    if (framing.some(s => layers.includes(s.layer))) return framing.map(s => s.bounds).reduce(mergeBounds);
  }, [clips, study.frameStructures, selected, layers]);
  const master = clips[variant];
  const starts = study.clips[variant].starts;
  const lastFrame = master.frameCount - 1;
  const phase = phaseForFrame(starts, frame);
  const otherFrame = (index: number) => matchingFrame(starts, master.frameCount, study.clips[index].starts, clips[index].frameCount, frame);
  const shown = compare ? [0, 1] as const : [variant];
  const structures = [...new Map(shown.flatMap(index => clips[index].structures).map(s => [s.id, s])).values()];
  const selection = structures.find(s => s.id === selected);
  const step = study.phases[phase];
  const fragment = exerciseFragment({ study, variant, phase });
  const linkedStructures = structures.filter(structure => step.structureNotes?.some(note => note.structureId === structure.id));
  const note = step.structureNotes?.find(note => note.structureId === selection?.id);
  const seek = (next: number) => { setPlaying(false); setFrame(Math.max(0, Math.min(lastFrame, next))); };

  const rememberAngle = () => { camera.current = refs[variant].current?.camera() ?? camera.current; };
  useEffect(() => {
    // Refit preset views when a second pane narrows the viewport. Never overwrite
    // a hand-positioned camera, a structure close-up or a saved scene on resize.
    const view = autoView.current ?? camera.current;
    if (view) {
      first.current?.view(view);
      second.current?.view(view);
    }
    const observer = new ResizeObserver(() => {
      if (autoView.current) {
        first.current?.view(autoView.current);
        second.current?.view(autoView.current);
      }
    });
    if (viewers.current) observer.observe(viewers.current);
    return () => observer.disconnect();
  }, [compare, variant, present, frameBounds]);

  const pick = (id: string) => {
    const structure = structures.find(s => s.id === id);
    if (!structure) return;
    setPlaying(false);
    setSelected(id);
    // Automatic views refit on selection. A restored or hand-positioned
    // camera stays put unless a newly requested structure is out of view.
    if (!autoView.current) reveal(id);
    if (!layers.includes(structure.layer)) setLayers([...layers, structure.layer]);
  };
  const clearSelection = () => { setSelected(null); setIsolated(false); };
  const setCamera = (preset: ViewPreset) => {
    autoView.current = preset;
    refs[variant].current?.view(preset);
    rememberAngle();
    if (camera.current) refs[1 - variant].current?.view(camera.current);
  };
  useEffect(() => {
    if (jumpId) setCamera('fit');
  }, [jumpId]);
  const focusIds = structures.filter(s => study.focusStructures?.includes(s.id) && layers.includes(s.layer)).map(s => s.id);
  const zoom = (ids: string[]) => {
    setPlaying(false);
    const visible = shown.flatMap(index => {
      const viewer = refs[index].current;
      if (!viewer) return [];
      return ids.flatMap(id => {
        const box = viewer.structureBounds(id);
        return box ? [{ index, viewer, box }] : [];
      });
    });
    const primary = visible.find(item => item.index === variant) ?? visible[0];
    if (!primary) return;
    autoView.current = null;
    primary.viewer.focus(visible.map(item => item.box).reduce(mergeBounds));
    camera.current = primary.viewer.camera();
    if (camera.current) refs[1 - primary.index].current?.view(camera.current);
  };
  const reveal = (id: string) => {
    if (shown.some(index => refs[index].current?.outsideView(id))) zoom([id]);
  };
  const snapshot = () => {
    const scene: MotionScene = { version: 1, study: study.id, content: motionStudyVersion(study), clips: [clips[0].identity, clips[1].identity],
        frame, variant, compare, selected, isolated, layers, camera: refs[variant].current?.camera() ?? camera.current };
    return validateMotionScene(scene, study, clips);
  };
  const save = () => {
    try {
      const scene = snapshot();
      localStorage.setItem(MOTION_SCENE_KEY, JSON.stringify(scene));
      setNotice('이 브라우저에 운동 장면을 저장했습니다.');
    } catch (error) { setNotice(errorMessage(error)); }
  };
  const reopen = () => {
    try {
      const stored = localStorage.getItem(MOTION_SCENE_KEY);
      if (!stored) { setNotice('이 브라우저에 저장한 운동 장면이 없습니다.'); return; }
      const scene = validateMotionScene(JSON.parse(stored), study, clips);
      setPlaying(false); setFrame(scene.frame); setVariant(scene.variant); setCompare(scene.compare);
      setLayers(scene.layers); setSelected(scene.selected); setIsolated(scene.isolated ?? false);
      camera.current = scene.camera;
      autoView.current = scene.camera ? null : startView;
      refs.forEach(ref => ref.current?.view(scene.camera ?? startView));
      setNotice('저장한 버전의 장면을 열었습니다.');
    } catch (error) { setNotice(errorMessage(error)); }
  };

  return <>
    <div className={'study-room' + (present ? ' presenting' : '')}>
      <header className="room-heading">
        <div><p>{study.region}</p><h1>{study.label}</h1></div>
        <div className="room-mode" role="group" aria-label="화면 구성">
          <button aria-pressed={!present} onClick={() => setPresent(false)}><BookOpen size={17}/>학습 보기</button>
          <button aria-pressed={present} onClick={() => setPresent(true)}><Presentation size={17}/>수업 보기</button>
        </div>
      </header>
      {target && <p className="linked-entry">연결한 시작 장면 · {study.clips[target.variant].label} · {study.phases[target.phase].label}</p>}
      <div className="room-grid">
        <section className="room-stage" aria-label="운동 관찰">
          <div className="motion-controls" aria-label="운동 조건">
            {study.clips.map((source, index) => <button key={source.identity.clip} aria-pressed={!compare && index === variant}
              onClick={() => {
                rememberAngle();
                if (index !== variant) { setPlaying(false); setFrame(otherFrame(index)); }
                setCompare(false); setVariant(index === 0 ? 0 : 1);
                if (!clips[index].structures.some(s => s.id === selected)) clearSelection();
              }}>{source.label}</button>)}
            <button aria-pressed={compare} onClick={() => {
              rememberAngle();
              if (compare && !clips[variant].structures.some(s => s.id === selected)) clearSelection();
              setCompare(!compare);
            }}>두 조건 비교</button>
          </div>
          <div className="motion-structures room-selection">
            <label>강조할 구조 <select value={selected ?? ''} onChange={event => event.target.value ? pick(event.target.value) : clearSelection()}>
              <option value="">구조를 선택하세요</option>
              {structures.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}
            </select></label>
            {selection && <>
              <button onClick={() => zoom([selection.id])}>선택 구조 확대</button>
              <button aria-pressed={isolated} onClick={() => {
                if (!isolated) reveal(selection.id);
                setIsolated(!isolated);
              }}>선택만 보기</button>
            </>}
          </div>
          <div ref={viewers} className={`motion-viewers${compare ? ' comparing' : ''}`}>
            {shown.map(index => <section className="motion-view" key={index} aria-label={study.clips[index].label}>
              {compare && <h2>{study.clips[index].label}</h2>}
              <AnatomyViewer asset={clips[index]} phase={phase} phaseLabel={step.label} motionBounds={motionBounds} frameBounds={frameBounds} pose={index === variant ? frame : otherFrame(index)} selected={selected}
                initialView={startView} showLabel={labels} layers={layers} isolated={isolated} onPick={pick} ref={refs[index]}
                onCamera={angle => { autoView.current = null; camera.current = angle; refs[1 - index].current?.view(angle); }} />
              <p>{isolated && !clips[index].structures.some(s => s.id === selected) &&
                <strong>이 장면에는 선택한 구조가 없습니다. </strong>}{study.clips[index].condition}</p>
            </section>)}
          </div>
          <div className="room-transport">
            <MotionPlayback frame={frame} frameCount={master.frameCount} fps={master.fps} phase={step.label}
              comparing={compare} playing={playing} setPlaying={setPlaying} setFrame={setFrame} />
          </div>
          <div className="motion-controls" aria-label="관찰 각도">
            {study.focusStructures && <button disabled={isolated || !focusIds.length} onClick={() => zoom(focusIds)}>관절 확대</button>}
            {viewPresets.map(([preset, label]) => <button key={preset} onClick={() => setCamera(preset)}>{label}</button>)}
            <button aria-pressed={labels} onClick={() => setLabels(!labels)}><Tag size={16}/>이름표</button>
          </div>
          {shown.some(index => clips[index].supportReference) && !isolated &&
            <p className="support-reference">갈색 선은 시작할 때 뒤꿈치와 앞발의 바닥 위치를 잇습니다. 발 압력은 표시하지 않습니다.</p>}
        </section>
        <div className="room-rail">
          <section className="motion-phase"><h2>운동 단계</h2>
            <div className="motion-controls">{study.phases.map((step, index) => <button key={index}
              aria-current={index === phase ? 'step' : undefined} onClick={() => seek(starts[index])}>{step.label}</button>)}</div>
            <p>{step.explanation}</p>
            {linkedStructures.length > 0 && <div className="motion-controls" role="group" aria-label="이 단계에서 볼 구조">
              {linkedStructures.map(structure => <button key={structure.id} aria-pressed={selected === structure.id}
                onClick={() => { setPlaying(false); pick(structure.id); }}>{structure.name}</button>)}
            </div>}
            {study.comparison && <aside className="motion-guide" aria-label="운동 관찰 안내">
              {compare && <p><strong>비교할 점</strong>{study.comparison.lookFor}</p>}
              <p><strong>모형의 범위</strong>{study.comparison.limitation}</p>
            </aside>}
            <PhysiologyLessons request={requestedLesson} links={step.lessons ?? []} phase={step.label}
              selected={selection && (selection.layer === 'superficial' || selection.layer === 'deep') ? selection.name : undefined}
              pause={() => setPlaying(false)} />
          </section>
          <ExerciseTopics study={study} selected={selection} pause={() => setPlaying(false)} />
        </div>
      </div>
      <div className="room-tools">
        <section className="motion-structures"><h2>해부 구조</h2>
          <fieldset><legend>표시층</legend>{allLayers.filter(layer => structures.some(s => s.layer === layer)).map(layer => <label key={layer}><input type="checkbox"
            checked={layers.includes(layer)} onChange={() => {
              if (layers.includes(layer) && selection?.layer === layer) clearSelection();
              setLayers(layers.includes(layer) ? layers.filter(item => item !== layer) : [...layers, layer]);
            }} />{MOTION_LAYERS[layer]}</label>)}</fieldset>
          <div className="motion-controls">
            <button onClick={() => { setLayers(allLayers); setIsolated(false); setCamera('fit'); }}>전체 구조 보기</button>
          </div>
          <p>청록색은 선택한 구조를 표시합니다.</p>
          {note && selection && <div className="motion-structure-note" aria-label="선택 구조 설명" role="region">
            <h3>{selection.name}</h3>
            <p>{note.anatomy}</p>
            <p>{note.observation}</p>
            <p><a href={note.reference.url} target="_blank" rel="noreferrer">{note.reference.label}</a></p>
          </div>}
        </section>
        <div className="room-library">
          <SceneQuestions study={study} clips={clips} variant={variant} selected={selected} phase={phase}
            compare={compare} pause={() => setPlaying(false)} go={answer => {
              setPlaying(false);
              setVariant(answer.variant);
              setFrame(study.clips[answer.variant].starts[answer.phase]);
              setCompare(answer.kind === 'compare');
              setIsolated(false);
              setLayers(allLayers);
              const keepSelection = clips[answer.variant].structures.some(s => s.id === selected);
              setSelected(answer.kind === 'structure' ? answer.structure : keepSelection ? selected : null);
              setJumpId(id => id + 1);
              setNotice('');
              const lesson = answer.kind === 'physiology'
                && study.phases[answer.phase].lessons?.find(link => link.id === answer.lesson);
              if (lesson) setRequestedLesson({ ...lesson });
              else requestAnimationFrame(() => viewers.current?.scrollIntoView({ block: 'center' }));
            }} />
          <p className="motion-observation">{study.observation}</p>
          <ClassScenes current={current} capture={{ snapshot, title: study.label + ' · ' + step.label, pause: () => setPlaying(false) }} />
          <div className="motion-controls"><button onClick={save}>장면 저장</button><button onClick={reopen}>저장 장면 열기</button></div>
          {resolveExercise([study], fragment) && <details className="exercise-link" onToggle={event => {
            if (event.currentTarget.open) setPlaying(false);
          }}>
            <summary>운동 단계 링크</summary>
            <p>이 링크는 {study.clips[variant].label} 조건의 {step.label} 단계 처음을 엽니다. 구조 선택이나 수업 정보는 포함하지 않습니다.</p>
            <input readOnly aria-label="운동 단계 주소" onFocus={event => event.currentTarget.select()}
              value={window.location.origin + studyPath + fragment} />
            <a target="_blank" rel="noreferrer" href={studyPath + fragment}>새 창에서 단계 열기</a>
          </details>}
          <p className="motion-notice" role="status">{notice}</p>
        </div>
      </div>
    </div>
    <footer className="motion-attribution">
      <h2>해부 자산 출처</h2>
      <ul>{study.attributions.map(entry => <li key={entry.source}>
        <a href={entry.source}>{entry.credit}</a> · <a href={entry.licenseUrl}>{entry.license}</a>
        <p>{entry.changes}</p>
      </li>)}</ul>
    </footer>
  </>;
}
