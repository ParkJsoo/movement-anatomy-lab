import { useEffect, useMemo, useRef, useState } from 'react';
import { AnatomyViewer, type ViewerHandle, type ViewPreset } from './AnatomyViewer';
import { LAYERS, type Layer } from './content';
import { assertStudyStructureNotes, loadCatalog, loadMotion, matchingFrame, mergeBounds, phaseForFrame, type MotionClip, type Study } from './motion';
import { motionStudyVersion, MOTION_SCENE_KEY, validateMotionScene, type MotionScene } from './motionScene';
import { PhysiologyLessons } from './PhysiologyLessons';
import { StudyDirectory, studyPath } from './StudyDirectory';
import type { CameraState } from './scene';
import './anatomy.css';
import './motionStudy.css';

const configuredCatalog = import.meta.env.VITE_ANATOMY_STUDIES_URL as string | undefined;
const allLayers = Object.keys(LAYERS) as Layer[];
const viewPresets: [ViewPreset, string][] = [['front', '앞'], ['back', '뒤'], ['side', '옆'], ['fit', '전체 맞춤']];
const errorMessage = (error: unknown) => error instanceof Error ? error.message : '운동 장면을 열지 못했습니다.';

function useStudies() {
  const [catalog, setCatalog] = useState<{ studies: Study[]; url: URL } | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!configuredCatalog) return;
    const controller = new AbortController();
    setError('');
    try {
      const url = new URL(configuredCatalog, window.location.origin);
      loadCatalog(url, controller.signal).then(studies => {
        if (!controller.signal.aborted) setCatalog({ studies, url });
      }).catch(error => {
        if (!controller.signal.aborted) setError(errorMessage(error));
      });
    } catch (error) { setError(errorMessage(error)); }
    return () => controller.abort();
  }, [attempt]);
  return { catalog, error, retry: () => setAttempt(attempt + 1) };
}

export default function MotionStudy() {
  const { catalog, error, retry } = useStudies();
  const params = new URLSearchParams(window.location.search);
  const selected = params.get('study');
  const study = catalog?.studies.find(study => study.id === selected);
  return <div className="anatomy-app">
    <header className="anatomy-header"><a href="/anatomy" className="anatomy-brand">Movement Anatomy Lab</a>
      <a href={`${studyPath}?view=exercise`}>운동 목록</a></header>
    <main className="anatomy-main motion-main">
      <div className="anatomy-heading"><div><h1>{study?.label ?? '운동 장면'}</h1><p>{study?.region ?? '부위와 운동을 골라 해부 구조의 움직임을 살펴보세요.'}</p></div></div>
      {!configuredCatalog && <p>이 환경에 연결된 운동 장면이 없습니다.</p>}
      {error && <div role="alert"><p>{error}</p><button onClick={retry}>목록 다시 불러오기</button></div>}
      {configuredCatalog && !catalog && !error && <p role="status">운동 목록을 불러오는 중…</p>}
      {catalog && !study && <>
        {selected && <p role="alert">목록에 없는 운동입니다.</p>}
        <StudyDirectory studies={catalog.studies} startWithExercises={params.get('view') === 'exercise'} />
      </>}
      {catalog && study && <LoadedStudy key={study.id} study={study} url={catalog.url} />}
    </main>
  </div>;
}

function LoadedStudy({ study, url }: { study: Study; url: URL }) {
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
  if (clips) return <StudyPlayer study={study} clips={clips} />;
  if (error) return <div role="alert"><p>{error}</p><button onClick={() => setAttempt(attempt + 1)}>장면 다시 불러오기</button></div>;
  return <p role="status">두 운동의 3D 표면과 프레임을 확인하는 중…</p>;
}

function StudyPlayer({ study, clips }: { study: Study; clips: [MotionClip, MotionClip] }) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const playbackStart = useRef(0);
  const [variant, setVariant] = useState<0 | 1>(0);
  const [compare, setCompare] = useState(false);
  const [isolated, setIsolated] = useState(false);
  const [layers, setLayers] = useState<Layer[]>(allLayers);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const first = useRef<ViewerHandle>(null);
  const second = useRef<ViewerHandle>(null);
  const camera = useRef<CameraState | null>(null);
  const refs = [first, second] as const;
  const motionBounds = useMemo(() => mergeBounds(clips[0].bounds, clips[1].bounds), [clips]);
  const master = clips[variant];
  const starts = study.clips[variant].starts;
  const lastFrame = master.frameCount - 1;
  const phase = phaseForFrame(starts, frame);
  const otherFrame = (index: number) => matchingFrame(starts, master.frameCount, study.clips[index].starts, clips[index].frameCount, frame);
  const shown = compare ? [0, 1] as const : [variant];
  const structures = [...new Map(shown.flatMap(index => clips[index].structures).map(s => [s.id, s])).values()];
  const selection = structures.find(s => s.id === selected);
  const step = study.phases[phase];
  const linkedStructures = structures.filter(structure => step.structureNotes?.some(note => note.structureId === structure.id));
  const note = step.structureNotes?.find(note => note.structureId === selection?.id);
  const seek = (next: number) => { setPlaying(false); setFrame(Math.max(0, Math.min(lastFrame, next))); };

  useEffect(() => {
    if (!playing) return;
    let animation = 0;
    let origin: number | undefined;
    const firstFrame = playbackStart.current;
    const tick = (now: number) => {
      origin ??= now;
      const next = Math.min(lastFrame, firstFrame + Math.floor((now - origin) * master.fps / 1000));
      setFrame(next);
      if (next < lastFrame) animation = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    animation = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation);
  }, [playing, master.fps, lastFrame]);

  useEffect(() => {
    const pauseWhenHidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, []);

  const rememberAngle = () => { camera.current = refs[variant].current?.camera() ?? camera.current; };
  useEffect(() => {
    if (camera.current) {
      first.current?.view(camera.current);
      second.current?.view(camera.current);
    }
  }, [compare, variant]);

  const pick = (id: string) => {
    const structure = structures.find(s => s.id === id);
    if (!structure) return;
    setSelected(id);
    if (!layers.includes(structure.layer)) setLayers([...layers, structure.layer]);
  };
  const clearSelection = () => { setSelected(null); setIsolated(false); };
  const setCamera = (preset: ViewPreset) => {
    refs[variant].current?.view(preset);
    rememberAngle();
    if (camera.current) refs[1 - variant].current?.view(camera.current);
  };
  const zoomSelection = () => {
    if (!selection) return;
    setPlaying(false);
    const visible = shown.flatMap(index => {
      const viewer = refs[index].current;
      const box = viewer?.structureBounds(selection.id);
      return viewer && box ? [{ index, viewer, box }] : [];
    });
    const primary = visible.find(item => item.index === variant) ?? visible[0];
    if (!primary) return;
    primary.viewer.focus(visible.map(item => item.box).reduce(mergeBounds));
    camera.current = primary.viewer.camera();
    if (camera.current) refs[1 - primary.index].current?.view(camera.current);
  };
  const save = () => {
    try {
      const scene: MotionScene = { version: 1, study: study.id, content: motionStudyVersion(study), clips: [clips[0].identity, clips[1].identity],
        frame, variant, compare, selected, isolated, layers, camera: refs[variant].current?.camera() ?? camera.current };
      validateMotionScene(scene, study, clips);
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
      if (camera.current) refs.forEach(ref => ref.current?.view(camera.current!));
      setNotice('저장한 버전의 장면을 열었습니다.');
    } catch (error) { setNotice(errorMessage(error)); }
  };

  return <>
    <p className="motion-observation">{study.observation}</p>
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
    <div className="motion-controls" aria-label="관찰 각도">
      {viewPresets.map(([preset, label]) => <button key={preset} onClick={() => setCamera(preset)}>{label}</button>)}
    </div>
    <div className="motion-controls motion-playback" aria-label="재생과 시점">
      <button onClick={() => {
        if (!playing) {
          playbackStart.current = frame === lastFrame ? 0 : frame;
          setFrame(playbackStart.current);
        }
        setPlaying(!playing);
      }}>{playing ? '정지' : '재생'}</button>
      <button onClick={() => seek(frame - 1)} disabled={frame === 0}>이전 프레임</button>
      <button onClick={() => seek(frame + 1)} disabled={frame === lastFrame}>다음 프레임</button>
      <label className="motion-scrub">재생 위치 <input type="range" min={0} max={lastFrame} value={frame}
        aria-valuetext={`${study.phases[phase].label}, ${frame + 1} / ${lastFrame + 1} 프레임`}
        onChange={event => seek(Number(event.target.value))} /></label>
    </div>
    <div className={`motion-viewers${compare ? ' comparing' : ''}`}>
      {shown.map(index => <section className="motion-view" key={index} aria-label={study.clips[index].label}>
        <h2>{study.clips[index].label}</h2><p>{study.clips[index].condition}</p>
        {clips[index].supportReference && !isolated &&
          <p className="support-reference">갈색 선은 시작할 때 뒤꿈치와 앞발의 바닥 위치를 잇습니다. 발 압력은 표시하지 않습니다.</p>}
        {isolated && !clips[index].structures.some(s => s.id === selected) && <p>이 장면에는 선택한 구조가 없습니다.</p>}
        <AnatomyViewer asset={clips[index]} motionBounds={motionBounds} pose={index === variant ? frame : otherFrame(index)} selected={selected}
          layers={layers} isolated={isolated} onPick={pick} ref={refs[index]}
          onCamera={angle => { camera.current = angle; refs[1 - index].current?.view(angle); }} />
      </section>)}
    </div>
    <div className="motion-details">
      <section className="motion-phase"><h2>운동 단계</h2>
        <div className="motion-controls">{study.phases.map((step, index) => <button key={index}
          aria-current={index === phase ? 'step' : undefined} onClick={() => seek(starts[index])}>{step.label}</button>)}</div>
        <p>{step.explanation}</p>
        {linkedStructures.length > 0 && <div className="motion-controls" role="group" aria-label="이 단계에서 볼 구조">
          {linkedStructures.map(structure => <button key={structure.id} aria-pressed={selected === structure.id}
            onClick={() => { setPlaying(false); pick(structure.id); }}>{structure.name}</button>)}
        </div>}
        <PhysiologyLessons links={step.lessons ?? []} phase={step.label}
          selected={selection && selection.layer !== 'bones' && selection.layer !== 'tendons' ? selection.name : undefined}
          pause={() => setPlaying(false)} />
      </section>
      <section className="motion-structures"><h2>해부 구조</h2>
        <fieldset><legend>표시층</legend>{allLayers.map(layer => <label key={layer}><input type="checkbox"
          checked={layers.includes(layer)} onChange={() => {
            if (layers.includes(layer) && selection?.layer === layer) clearSelection();
            setLayers(layers.includes(layer) ? layers.filter(item => item !== layer) : [...layers, layer]);
          }} />{LAYERS[layer]}</label>)}</fieldset>
        <label>강조할 구조 <select value={selected ?? ''} onChange={event => event.target.value ? pick(event.target.value) : clearSelection()}>
          <option value="">선택 없음</option>
          {structures.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}
        </select></label>
        <div className="motion-controls">
          <button disabled={!selection} onClick={zoomSelection}>선택 구조 확대</button>
          <button disabled={!selection} aria-pressed={isolated} onClick={() => setIsolated(!isolated)}>선택만 보기</button>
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
    </div>
    <div className="motion-controls"><button onClick={save}>장면 저장</button><button onClick={reopen}>저장 장면 열기</button></div>
    <p className="motion-notice" role="status">{notice}</p>
    <footer className="motion-attribution">
      <h2>해부 자산 출처</h2>
      <ul>{study.attributions.map(entry => <li key={entry.source}>
        <a href={entry.source}>{entry.credit}</a> · <a href={entry.licenseUrl}>{entry.license}</a>
        <p>{entry.changes}</p>
      </li>)}</ul>
    </footer>
  </>;
}
