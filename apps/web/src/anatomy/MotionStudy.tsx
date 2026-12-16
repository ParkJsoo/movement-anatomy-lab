import { LicenseLink } from '../LicenseLink';
import { comparisonQuestions, heelFocus, questionMatches, questionReference, savedQuestion, type ComparisonQuestion } from './comparisonQuestions';
import { createFocusTracker } from './focusTrack';
import { footAnchors, squatViews, supportsSquatViews, type SquatTarget } from './squatViews';
import { deviationEntryAngle } from './deviationEntry';
import { supportsWrist } from './wristPose';
import { JointEntry } from './ElbowEntry';
import { supportsElbow } from './elbowPose';
import { useStudyClips } from './useStudyClips';
import { allSolid, showSurface } from './surfaceDisplay';
import { takeStudyReturn, selectionOnMap, linkedSelection, linkedTarget, rememberVisit, previousVisit, cameFrom, cameFromDirectory } from './structureLinks';
import { atlasPath } from './atlas';
import { ArrowLeft, Maximize, Minimize, Rotate3D, MousePointer2, MoveHorizontal, Tag } from 'lucide-react';
import { ExerciseTopics, relatedTopics } from './ExerciseTopics';
import { useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { jointAnchors, sameOrbit, cameraLabel, recommendedView } from './closeup';
import { AnatomyViewer, type ViewerHandle, type ViewPreset } from './AnatomyViewer';
import { MOTION_LAYERS, type MotionLayer, clipAt, hasPair, loadStudyClips, matchingFrame, mergeBounds, phaseForFrame, type LoadedClips, type Study } from './motion';
import { muscleReference, motionStudyVersion, savedEdition, savedItem, validateMotionScene, type MotionScene } from './motionScene';
import { Favorites, readFavorite } from './Favorites';
import { StructurePanel } from './StructurePanel';
import { MotionPlayback } from './MotionPlayback';
import { sceneGuide } from './sceneGuide';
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
  const leave = useRef<(() => void) | null>(null);
  const [fragment, setFragment] = useState(window.location.hash);
  const local = __DEMO__ && fragment.startsWith('#local?') && !window.location.search;
  const query = local ? fragment.slice('#local?'.length) : window.location.search;
  const params = new URLSearchParams(query);
  const selected = params.get('study');
  const hash = local ? '' : fragment;
  useEffect(() => {
    const changed = () => setFragment(window.location.hash);
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  const target = catalog && !window.location.search && hash ? resolveExercise(catalog.studies, hash) : null;
  const study = hash ? target?.study : catalog?.studies.find(study => study.id === selected);
  const saved = params.has('item') || params.has('saved');
  const requested = study?.id ?? (!hash && saved ? selected : null);
  return <div className={requested ? "anatomy-app" : "anatomy-app discovery-shell"}>
    {requested && <header className="anatomy-header explorer-nav">
      <a href="/anatomy?from=study" onClick={() => leave.current?.()}>
        <ArrowLeft size={18}/>전신으로
      </a>
      {cameFrom(atlasPath) && selected && <button onClick={() => { leave.current?.(); history.back(); }}>상세 지도로 돌아가기</button>}
      {!local && cameFromDirectory() ? <button onClick={()=>{leave.current?.();history.back();}}>목록으로 돌아가기</button>
        : <a onClick={() => leave.current?.()} href={`${studyPath}?view=exercise`}>운동 목록</a>}
    </header>}
    <main className="anatomy-main motion-main">
      {!requested && <h1 className="directory-title">운동 탐색</h1>}
      {!requested && !catalog && configuredCatalog && (!error || __DEMO__) && <a href="/anatomy">전신으로</a>}
      {error && <div role="alert"><p>{error}</p><button onClick={retry}>목록 다시 불러오기</button></div>}
      {!catalog && (!configuredCatalog || (error && !__DEMO__)) && <StudyDirectory studies={[]} startWithExercises={params.get('view') !== 'area'} />}
      {configuredCatalog && !catalog && !error && <p role="status">운동 목록을 불러오는 중…</p>}
      {catalog && !requested && <>
        {hash && <p role="alert">운동 연결을 열 수 없습니다. 운동과 단계, 콘텐츠 버전을 확인하세요. 아래에서 다른 운동을 선택할 수 있습니다.</p>}
        {!hash && selected && <p role="alert">목록에 없는 운동입니다.</p>}
        <StudyDirectory studies={catalog.studies} catalogUrl={catalog.url} startWithExercises={params.get('view') !== 'area'} />
      </>}
      {catalog && requested && <LoadedStudy query={query} leave={leave} key={JSON.stringify([requested, fragment])} target={target}
        id={requested} wrist={catalog.studies.find(supportsWrist)} current={study} url={catalog.url} archives={catalog.archives} />}
      <LicenseLink />
    </main>
  </div>;
}

interface PlayerProps {
  wrist?: Study;
  link?: ReturnType<typeof linkedSelection>;
  target: ExerciseTarget | null;
  study: Study; url: URL; clips: LoadedClips; initial?: MotionScene; current?: string; archived?: string;
}

type LeaveRef = { leave: React.RefObject<(() => void) | null> };

function LoadedStudy({ id, current, wrist, archives, url, target, leave, query }: LeaveRef & {
  query: string;
  id: string; current?: Study; wrist?: Study; archives: unknown; url: URL; target: ExerciseTarget | null;
}) {
  const [player, setPlayer] = useState<PlayerProps | null>(null);
  const [error, setError] = useState('');
  const [alternative, setAlternative] = useState<ExerciseTarget>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError('');
    let other: ExerciseTarget | undefined;
    async function load() {
      const params = new URLSearchParams(query);
      const item = savedItem(params);
      const previous = previousVisit()?.scene;
      const restoring = item !== undefined || previous !== undefined;
      const raw = previous !== undefined ? previous : item !== undefined ? readFavorite(item) : undefined;
      const edition = restoring ? await savedEdition(raw, id, current, archives, url, signal) : { study: current, url, archived: undefined };
      const study = edition.study;
      if (!study) throw Error('목록에 없는 운동입니다.');
      signal.throwIfAborted();
      // Always reopen saved scenes against both files of their pinned edition.
      const requested = target?.variant ?? linkedTarget(study, params)?.variant ?? 0;
      if (!restoring) other = { study, variant: requested === 0 ? 1 : 0, phase: 0 };
      const clips = await loadStudyClips(study, edition.url, signal, restoring ? 'both' : requested);
      signal.throwIfAborted();
      const initial = restoring ? validateMotionScene(raw, study, clips) : undefined;
      const link = item === undefined && !target ? linkedSelection(study, clips, params) : undefined;
      setPlayer({ study, url: edition.url, clips, initial, target, link, current: item ?? undefined, archived: edition.archived });
    }
    load().catch(error => {
      if (signal.aborted) return;
      controller.abort();
      setAlternative(other);
      setError(errorMessage(error));
    });
    return () => controller.abort();
  }, [id, current, archives, url, target, query, attempt]);
  if (player) return <StudyPlayer {...player} wrist={wrist} leave={leave} />;
  if (error) {
    const fragment = alternative && exerciseFragment(alternative);
    return <>
      <div role="alert">
        <p>{error}</p>
        <div className="motion-controls">
          <button onClick={() => setAttempt(attempt + 1)}>장면 다시 불러오기</button>
          {alternative && fragment && resolveExercise([alternative.study], fragment) &&
            <a href={studyPath + fragment}>{alternative.study.clips[alternative.variant].label} · 처음부터 열기</a>}
        </div>
      </div>
      <Favorites />
    </>;
  }
  return <p role="status">운동의 3D 표면과 프레임을 확인하는 중…</p>;
}

function StudyPlayer({ study, wrist, url, clips: initialClips, initial, current, target, link, archived, leave }: PlayerProps & LeaveRef) {
  const [frame, setFrame] = useState(initial?.frame ?? (target ? study.clips[target.variant].starts[target.phase] : 0));
  const [labels, setLabels] = useState(() => previousVisit()?.labels !== false);
  const [expanded, setExpanded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const { clips, show, loadPair, loading } = useStudyClips(study, url, initialClips, () => setPlaying(false));
  const [variant, setVariant] = useState<0 | 1>(initial?.variant ?? link?.variant ?? target?.variant ?? 0);
  const [compare, setCompare] = useState(initial?.compare ?? false);
  const [display, setDisplay] = useState(initial?.display ?? allSolid);
  const [isolated, setIsolated] = useState(initial?.isolated ?? false);
  const [layers, setLayers] = useState<MotionLayer[]>(initial?.layers ?? allLayers);
  const [selected, setSelected] = useState<string | null>(initial ? initial.selected : link?.selected ?? study.initialStructure ?? null);
  const room = useRef<HTMLDivElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const [requestedLesson, setRequestedLesson] = useState<LessonLink | null>(null);
  const [jumpId, setJumpId] = useState(0);
  const viewers = useRef<HTMLDivElement>(null);
  const first = useRef<ViewerHandle>(null);
  const second = useRef<ViewerHandle>(null);
  const camera = useRef<CameraState | null>(initial?.camera ?? null);
  const recommended = recommendedView(study, variant, compare);
  const startView = study.initialView ?? recommended ?? (study.id === 'heel-raise' || study.id === 'squat' ? 'side' : 'back');
  // Only the initial view follows condition changes. Explicit presets
  // still refit on resize, while hand-positioned and saved cameras stay put.
  type AutoView = ViewPreset | 'initial';
  const autoView = useRef<AutoView | null>(initial?.camera ? null : 'initial');
  const resolveView = (view: AutoView) => view === 'initial' ? startView : view;
  const refs = [first, second] as const;
  const [firstReady, setFirstReady] = useState(false);
  const [secondReady, setSecondReady] = useState(false);
  const paneReady = [firstReady, secondReady];
  const master = clipAt(clips, variant);
  const pair = compare && hasPair(clips) ? clips : undefined;
  const visible = useMemo(() => pair ?? [master], [pair, master]);
  const motionBounds = useMemo(() => visible.map(clip => clip.bounds).reduce(mergeBounds), [visible]);
  const comparisonParts = useMemo(() => recommended === 'right-front'
    ? visible.flatMap(clip => clip.structures.map(s => s.bounds)) : undefined, [recommended, visible]);
  const frameBounds = useMemo(() => {
    if (!study.frameStructures) return;
    const ids = new Set(study.frameStructures);
    if (selected && !ids.has(selected)) return;
    const framing = visible.flatMap(clip => clip.structures.filter(s => ids.has(s.id)));
    if (framing.some(s => layers.includes(s.layer) && !display.hidden.includes(s.id))) return framing.map(s => s.bounds).reduce(mergeBounds);
  }, [visible, study.frameStructures, selected, layers, display.hidden]);
  const squat = supportsSquatViews(study, visible);
  const trackedBounds = useMemo(() => createFocusTracker(study, clips, variant, compare),
    [study, clips, variant, compare]);
  const tilt = !archived && wrist ? deviationEntryAngle(study, variant, frame) : undefined;
  const starts = study.clips[variant].starts;
  const lastFrame = master.frameCount - 1;
  const phase = phaseForFrame(starts, frame);
  const otherFrame = (index: number, ready = clips) => matchingFrame(starts, master.frameCount, study.clips[index].starts, clipAt(ready, index).frameCount, frame);
  const shown = pair ? [0, 1] as const : [variant];
  const structures = [...new Map(visible.flatMap(clip => clip.structures).map(s => [s.id, s])).values()];
  const selection = structures.find(s => s.id === selected);
  const atlasId = selected && selectionOnMap(study, clips, shown, selected);
  const step = study.phases[phase];
  const fragment = exerciseFragment({ study, variant, phase });
  const linkedStructures = structures.filter(structure => step.structureNotes?.some(note => note.structureId === structure.id));
  const seek = (next: number) => {
    setPlaying(false);
    setFrame(Math.max(0, Math.min(lastFrame, next)));
    const panel = viewers.current;
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const header = expanded ? room.current?.querySelector('.room-heading')?.getBoundingClientRect().bottom : 0;
    const visible = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, header ?? 0);
    // Keep the controls under the pointer when only the edge of the model is clipped.
    if (visible < rect.height * .8) {
      if (expanded) showStage();
      else panel.scrollIntoView({block:'nearest'});
    }
  };

  function showStage() {
    const panel = viewers.current;
    if (!panel) return;
    panel.focus({ preventScroll:true });
    panel.scrollIntoView({ block:'start', behavior:'instant' });
    const parent = room.current;
    if (parent?.classList.contains('expanded')) {
      const header = parent.querySelector('.room-heading');
      if (header && getComputedStyle(header).position === 'sticky') parent.scrollTop -= Math.ceil(header.getBoundingClientRect().height);
    }
  }
  useEffect(() => {
    // A restored document may come from the back-forward cache without remounting.
    const restore = () => {
      if (takeStudyReturn()) requestAnimationFrame(showStage);
      else {
        const top = previousVisit()?.scrollTop;
        if (Number.isFinite(top)) window.scrollTo({top, behavior:'instant'});
      }
    };
    restore();
    const resume = (event: PageTransitionEvent) => { if (event.persisted) restore(); };
    window.addEventListener('pageshow', resume);
    return () => window.removeEventListener('pageshow', resume);
  }, []);

  type Closeup = NonNullable<MotionScene['closeup']>;
  const closeup = useRef<Closeup | null>(null);
  const restoringCloseup = useRef(!!initial?.closeup);
  const livePane = paneReady[variant] ? variant : shown.find(index => paneReady[index]);
  const currentCamera = () => livePane === undefined
    ? camera.current
    : refs[livePane].current?.camera() ?? camera.current;
  const rememberAngle = () => { camera.current = currentCamera(); };
  // Resize callbacks need the current pose without registering a new observer on every frame.
  const onResize = useEffectEvent(() => {
    if (closeup.current) {
      frameCloseup(closeup.current, restoringCloseup.current);
    } else if (autoView.current) {
      const view = resolveView(autoView.current);
      first.current?.view(view);
      second.current?.view(view);
      rememberAngle();
    }
  });
  useEffect(() => {
    // Refit automatic views to the changed pane. Restored and hand-positioned
    // cameras keep their saved positions.
    const view = autoView.current ? resolveView(autoView.current) : camera.current;
    if (view) {
      first.current?.view(view);
      second.current?.view(view);
    }
    // On the first notification preserve the restored distance, increasing
    // it only when this pane is narrower than the one saved.
    const observer = new ResizeObserver(onResize);
    if (viewers.current) observer.observe(viewers.current);
    return () => observer.disconnect();
  }, [compare, variant, expanded, frameBounds]);

  const pick = (id: string) => {
    const structure = structures.find(s => s.id === id);
    if (!structure) return;
    setPlaying(false);
    setDisplay(current => showSurface(current, id));
    setSelected(id);
    // Automatic views refit on selection. A restored or hand-positioned
    // camera stays put unless a newly requested structure is out of view.
    if (closeup.current) {
      if (!closeup.current.ids.includes(id)) frameCloseup({kind:'selection', ids:[id]});
    }
    else if (!autoView.current) reveal(id);
    if (!layers.includes(structure.layer)) setLayers([...layers, structure.layer]);
  };
  const clearSelection = () => {
    setSelected(null);
    setIsolated(false);
    if (closeup.current) {
      closeup.current = null;
      setCamera('initial');
    }
  };
  const setCamera = (mode: AutoView) => {
    const preset = resolveView(mode);
    if (mode === 'initial' || mode === 'fit') closeup.current = null;
    autoView.current = closeup.current ? null : mode;
    // A lost WebGL context retains an old camera. Compute the preset in a live pane.
    const primary = livePane;
    if (primary === undefined) {
      // Only a newly requested reset invalidates the last applied angle.
      camera.current = null;
      return;
    }
    refs[primary].current?.view(preset);
    if (closeup.current) frameCloseup(closeup.current);
    camera.current = refs[primary].current?.camera() ?? camera.current;
    if (camera.current) refs[1 - primary].current?.view(camera.current);
  };
  useEffect(() => {
    if (jumpId) setCamera('fit');
  }, [jumpId]);
  const focusIds = structures.filter(s => study.focusStructures?.includes(s.id) && !display.hidden.includes(s.id) && layers.includes(s.layer)).map(s => s.id);
  const frameCloseup = (focus: Closeup, follow = false) => {
    const { ids, kind } = focus;
    autoView.current = null;
    closeup.current = focus;
    if (livePane === undefined) return;
    const viewer = refs[livePane].current;
    if (!viewer) return;
    // Older favorites were fitted to just their saved pose. Preserve that
    // distance and target until the user changes the frame or the framing.
    if (!follow || frame !== initial?.frame || focus !== initial.closeup) restoringCloseup.current = false;
    const restored = restoringCloseup.current && initial?.camera;
    if (restored && !shown.every(index => paneReady[index])) return;
    let box = restored && !heelFocus(kind) ? undefined : trackedBounds(focus, frame);
    if (!box) {
      const boxes = shown.flatMap(index => ids.flatMap(id => {
        const bounds = refs[index].current?.structureBounds(id);
        return bounds ? [bounds] : [];
      }));
      if (!boxes.length) return;
      box = boxes.reduce(mergeBounds);
      if (kind === 'support') {
        for (const index of shown) {
          for (const point of clips[index]?.supportReference ?? []) box = mergeBounds(box, [point, point]);
        }
      }
    }
    if (restored) {
      // Rigid-bone GPU and CPU bounds may differ at float precision.
      // Keep the exact saved centre for duplicate detection on re-save.
      const [lo, hi] = box;
      box = [lo.map((v, i) => restored.target[i] - (hi[i] - v) / 2) as typeof lo,
        hi.map((v, i) => restored.target[i] + (v - lo[i]) / 2) as typeof hi];
    }
    viewer.focus(box, follow, kind === 'selection' || kind === 'pelvis' || heelFocus(kind));
    camera.current = viewer.camera();
    if (camera.current) refs[1 - livePane].current?.view(camera.current);
  };
  useEffect(() => {
    if (!shown.some(index => paneReady[index])) return;
    if (closeup.current) frameCloseup(closeup.current, true);
    else if (autoView.current) setCamera(autoView.current);
  }, [firstReady, secondReady]);
  const inspectSquat = (target: SquatTarget) => {
    setPlaying(false);
    setIsolated(false);
    setLayers(allLayers);
    setDisplay(allSolid);
    setSelected(target);
    closeup.current = null;
    setCamera(target === 'FJ1418' ? 'back' : 'side');
    if (target === footAnchors[0]) frameCloseup({ kind: 'support', ids: [...footAnchors] });
    else if (target) frameCloseup({ kind: target === 'FJ3381' ? 'joint' : 'pelvis', ids: [target] });
    viewers.current?.scrollIntoView({ block: 'nearest' });
  };
  const zoom = (ids: string[], kind: Closeup['kind'] = 'selection') => {
    setPlaying(false);
    frameCloseup({ids, kind});
    viewers.current?.scrollIntoView({block:'nearest'});
  };
  useEffect(() => {
    if (closeup.current) frameCloseup(closeup.current, true);
  }, [frame]);
  useEffect(() => {
    if (!closeup.current) return;
    if (!squat && (closeup.current.kind === 'support' || closeup.current.kind === 'pelvis')) {
      closeup.current = null;
      setCamera('initial');
      return;
    }
    // A hidden structure can still have valid geometry. Never use it as a
    // tracking target, including when a layer or a variant removes it.
    const ids = isolated && selected ? [selected] : closeup.current.ids.filter(id =>
      !display.hidden.includes(id) && structures.some(s => s.id === id && layers.includes(s.layer)));
    if (heelFocus(closeup.current.kind) && ids.length !== closeup.current.ids.length) {
      if (selected && ids.includes(selected)) frameCloseup({ kind: 'selection', ids: [selected] });
      else setCamera('initial');
      return;
    }
    const single = isolated || (closeup.current.kind === 'support' && ids.length === 1);
    if (ids.length) frameCloseup({ids, kind: single ? 'selection' : closeup.current.kind});
    else {
      closeup.current = null;
      setCamera('initial');
    }
  }, [isolated, display.hidden, layers, compare, variant, squat]);
  useEffect(() => { closeup.current = initial?.closeup ?? null; }, [initial]);
  const reveal = (id: string) => {
    // Without a live frustum we cannot tell if a new selection is still visible.
    if (livePane === undefined || shown.some(index => refs[index].current?.outsideView(id))) zoom([id]);
  };
  const questions = archived ? [] : comparisonQuestions(study);
  const [request, setRequest] = useState<{ question: ComparisonQuestion; restored?: boolean } | undefined>(() => {
    const question = initial?.questionReference && savedQuestion(study, initial);
    return question ? { question, restored: true } : undefined;
  });
  const reading = request && questionMatches(request.question, {compare, isolated, selected, layers, display})
    ? request.question : undefined;
  useEffect(() => {
    if (request && !reading) setRequest(undefined);
  }, [request, reading]);
  const snapshot = () => {
    const scene: MotionScene = { version: 1, study: study.id, content: motionStudyVersion(study), clips: [study.clips[0].identity, study.clips[1].identity],
        frame, variant, compare, selected, isolated, layers, muscleReference:muscleReference(atlasId,selection),
        ...(display.hidden.length || display.faded.length ? {
          display:{hidden:[...display.hidden].sort(), faded:[...display.faded].sort()},
        } : {}), camera: currentCamera() };
    if (reading) scene.questionReference = questionReference(reading);
    if (scene.camera && closeup.current) scene.closeup = closeup.current;
    return validateMotionScene(scene, study, clips);
  };
  const leaveScene = () => {
    setPlaying(false);
    rememberVisit({ scene: snapshot(), labels, scrollTop:window.scrollY });
  };
  useImperativeHandle(leave, () => leaveScene);
  const jumpTo = (selector: string) => {
    setPlaying(false);
    const section = room.current?.querySelector<HTMLElement>(selector);
    section?.scrollIntoView({block:'center'});
    section?.focus({preventScroll:true});
  };
  const ask = (q: ComparisonQuestion) => show('both', () => {
    setPlaying(false);
    setCompare(true);
    setFrame(q.frame);
    setSelected(q.selected);
    setLayers(q.layers ?? allLayers);
    setDisplay(q.display ?? allSolid);
    setIsolated(false);
    closeup.current = null;
    setRequest({ question: q });
  });
  // Apply with the new pose, visible pair and tracking path, even on repeat.
  useEffect(() => {
    if (!request || request.restored) return;
    const { view, focus } = request.question;
    setCamera(view);
    if (focus) frameCloseup(focus);
    showStage();
  }, [request]);
  const guide = sceneGuide(study, variant, phase, compare, selection?.id);
  const zoomTitles: Record<Closeup['kind'], string> = {
    junction:'가자미근과 힘줄', insertion:'힘줄과 발꿈치뼈', joint:'관절 확대',
    support:'발 지지', pelvis:'골반 확대', selection:'선택 구조 확대',
  };
  const title = (scene: MotionScene) => [study.label, compare ? '두 조건 비교' : study.clips[variant].label,
    step.label, selection?.name, (frame + 1) + '프레임',
    reading?.label ?? (scene.closeup && zoomTitles[scene.closeup.kind]),
    scene.camera && cameraLabel(scene.camera)].filter(Boolean).join(' · ');

  useEffect(() => {
    const changed = () => {
      if (document.fullscreenElement !== room.current) {
        setExpanded(false);
        expandButton.current?.focus({ preventScroll: true });
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && expanded && !document.fullscreenElement && !document.querySelector('dialog[open]'))
        changed();
    };
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      document.removeEventListener('keydown', escape);
    };
  }, [expanded]);
  const expand = () => {
    if (expanded) {
      if (document.fullscreenElement === room.current) void document.exitFullscreen();
      else setExpanded(false);
      expandButton.current?.focus({ preventScroll: true });
      return;
    }
    setExpanded(true);
    room.current?.scrollTo(0,0);
    if (document.fullscreenEnabled && room.current?.requestFullscreen) void room.current.requestFullscreen().catch(() => {
      // Keep the same in-page expanded viewer when native fullscreen is denied.
    });
  };

  return <>
    <div ref={room} className={'study-room' + (expanded ? ' expanded' : '')}>
      {loading}
      <header className="room-heading">
        <div><p>{study.region}{archived && <strong> · 저장 당시 판본 · {archived.slice(0, 8)}</strong>}</p><h1>{study.label}</h1></div>
        <div className="room-actions">
          <Favorites current={current} capture={{snapshot,title,pause:()=>setPlaying(false)}} />
          <button ref={expandButton} onClick={expand} aria-pressed={expanded}>
            {expanded ? <Minimize size={17} aria-hidden /> : <Maximize size={17} aria-hidden />}
            {expanded ? '전체화면 닫기' : '전체화면'}
          </button>
        </div>
      </header>
      {target && <p className="linked-entry">연결한 시작 장면 · {study.clips[target.variant].label} · {study.phases[target.phase].label}</p>}
      <div className="room-grid">
        <section className="room-stage" aria-label="운동 관찰">
          <div className="motion-controls" aria-label="운동 조건">
            {([0, 1] as const).map(index => <button key={study.clips[index].identity.clip} aria-pressed={!compare && index === variant}
              onClick={() => show(index, ready => {
                rememberAngle();
                if (index !== variant) { setPlaying(false); setFrame(otherFrame(index, ready)); }
                setCompare(false); setVariant(index);
                if (selected && !clipAt(ready, index).structures.some(s => s.id === selected)) clearSelection();
              })}>{study.clips[index].label}</button>)}
            <button aria-pressed={compare} onClick={() => show('both', () => {
              rememberAngle();
              if (compare && selected && !master.structures.some(s => s.id === selected)) clearSelection();
              setCompare(!compare);
            })}>두 조건 비교</button>
            {(supportsElbow(study) || supportsWrist(study)) && <JointEntry study={study} clip={clips[0]} second={clips[1]} url={url} selected={selected}
              frame={frame} loadPair={loadPair} other={variant !== 0}
              pause={()=>setPlaying(false)} onReturn={showStage} />}
            {wrist && tilt !== undefined && <JointEntry study={wrist} url={url} selected={selected}
              initialTilt={{angle:tilt,variant}} pause={()=>setPlaying(false)} onReturn={showStage} />}
            {questions.length > 0 && <div className="comparison-questions" role="group" aria-label="비교 질문">
              <strong>비교 질문</strong>
              {questions.map(q => <button key={q.label} title={q.prompt} disabled={livePane === undefined}
                onClick={() => ask(q)}>{q.label}</button>)}
            </div>}
          </div>
          <div ref={viewers} tabIndex={-1} className={`motion-viewers${compare ? ' comparing' : ''}`}>
            {visible.map((clip, position) => {
              const index = shown[position];
              return <section className="motion-view" key={index} aria-label={study.clips[index].label}>
                {compare && <h2>{study.clips[index].label}</h2>}
                <AnatomyViewer asset={clip} phase={phase} phaseLabel={step.label} motionBounds={motionBounds} frameBounds={frameBounds} pose={index === variant ? frame : otherFrame(index)} selected={selected}
                  onReady={index === 0 ? setFirstReady : setSecondReady}
                  initialView={startView} comparisonParts={comparisonParts} display={display} showLabel={labels} layers={layers} isolated={isolated} onPick={pick} ref={refs[index]}
                  onCamera={angle => {
                    if (!camera.current || !sameOrbit(camera.current, angle)) closeup.current = null;
                    autoView.current = null;
                    camera.current = angle;
                    refs[1 - index].current?.view(angle);
                  }} />
                <p>{!isolated && !clip.structures.some(s => layers.includes(s.layer) && !display.hidden.includes(s.id)) &&
                  <strong>보이는 구조가 없습니다. 전체 구조 보기를 눌러 복원하세요. </strong>}
                  {isolated && !clip.structures.some(s => s.id === selected) &&
                  <strong>이 장면에는 선택한 구조가 없습니다. </strong>}동작 전체 · {study.clips[index].condition}</p>
              </section>;
            })}
          </div>
          {compare && labels && selection && <p className="comparison-name">선택 · {selection.name}</p>}
          {!reading && <div className="gesture-key">
            <span><MousePointer2/>눌러서 선택</span>
            <span><Rotate3D/>끌어서 회전</span>
            <span><MoveHorizontal/>막대로 자세 조절</span>
          </div>}
          <div className="room-transport">
            <div className="scene-jumps">
              <button onClick={() => jumpTo('.room-selection select')}>구조와 표시층</button>
              <button onClick={() => jumpTo('.motion-phase [aria-current]')}>운동 단계</button>
              {!!relatedTopics(study,selected).length && <button onClick={() => jumpTo('.topic-list button')}>부상과 증상</button>}
            </div>
            {selection && <div className="quick-note">
              <strong>{selection.name} · {guide.scope} · {step.label}</strong>
              <p>{guide.observation ?? '구조와 표시층에서 상세 정보와 확대 기능을 확인하세요.'}</p>
            </div>}
            {squat && <div className="squat-views" role="group" aria-label="스쿼트 부위별 보기">
              {squatViews.map(({ label, target }) => <button key={label} onClick={() => inspectSquat(target)}>{label}</button>)}
            </div>}
            <div className="motion-controls" aria-label="관찰 각도">
              {study.focusStructures && <button disabled={livePane === undefined || isolated || !focusIds.length} onClick={() => zoom(jointAnchors(focusIds), 'joint')}>관절 확대</button>}
              {recommended && <button disabled={livePane === undefined} onClick={() => setCamera('initial')}>추천 시점</button>}
              {viewPresets.map(([preset, label]) => <button key={preset} disabled={livePane === undefined && preset !== 'fit'} onClick={() => setCamera(preset)}>{label}</button>)}
              <button aria-pressed={labels} onClick={() => setLabels(!labels)}><Tag size={16}/>이름표</button>
            </div>
            <MotionPlayback frame={frame} frameCount={master.frameCount} fps={master.fps} phase={step.label}
              steps={study.phases.map((item,i)=>({label:item.label,frame:starts[i]}))}
              ready={shown.every(index => paneReady[index])}
              comparing={compare} playing={playing} setPlaying={setPlaying} setFrame={setFrame} />
            {reading && <aside className="comparison-reading" aria-label="비교 질문 해설" role="status">
              <strong>{reading.prompt}</strong>
              <p>{reading.observation}</p>
              <p>{reading.limit}</p>
            </aside>}
          </div>
          {shown.some(index => clips[index]?.supportReference) && !isolated &&
            <p className="support-reference">갈색 선은 시작할 때 뒤꿈치와 앞발의 바닥 위치를 잇습니다. 발 압력은 표시하지 않습니다.</p>}
        </section>
        <div className="room-rail">
          <StructurePanel guide={guide} display={display} change={next => {
              setPlaying(false);
              setDisplay(next);
              if (selected && next.hidden.includes(selected)) clearSelection();
            }} atlasId={atlasId} leave={leaveScene} study={study} phase={phase} structures={structures} selection={selection} layers={layers}
            isolated={isolated} pick={pick} clear={clearSelection} seek={i => seek(starts[i])} zoom={livePane === undefined ? undefined : zoom}
            bonesOnly={() => {
              setPlaying(false);
              setIsolated(false);
              if (selection && selection.layer !== 'bones') clearSelection();
              setLayers(['bones']);
              setDisplay(allSolid);
            }}
            isolate={() => {
              if (!isolated && selection) reveal(selection.id);
              setIsolated(!isolated);
            }}
            toggleLayer={layer => {
              if (layers.includes(layer) && selection?.layer === layer) clearSelection();
              setIsolated(false);
              setLayers(layers.includes(layer) ? layers.filter(item => item !== layer) : [...layers, layer]);
            }}
            reset={() => { setDisplay(allSolid); setLayers(allLayers); setIsolated(false); setCamera('fit'); }} />
          <section className="motion-phase"><h2>운동 단계</h2>
            <div className="motion-controls">{study.phases.map((step, index) => <button key={index}
              aria-current={index === phase ? 'step' : undefined} onClick={() => seek(starts[index])}>{step.label}</button>)}</div>
            <p><strong>{guide.scope}</strong> · {guide.explanation ?? '이 조건에는 단계별 설명이 없습니다.'}</p>
            {linkedStructures.length > 0 && <div className="motion-controls" role="group" aria-label="이 단계에서 볼 구조">
              {linkedStructures.map(structure => <button key={structure.id} aria-pressed={selected === structure.id}
                onClick={() => { setPlaying(false); pick(structure.id); }}>{structure.name}</button>)}
            </div>}
            {study.comparison && compare && <aside className="motion-guide" aria-label="운동 관찰 안내">
              <p><strong>비교할 점</strong>{study.comparison.lookFor}</p>
            </aside>}
            <PhysiologyLessons request={requestedLesson} links={step.lessons ?? []} demand={guide.demand} onReturn={showStage}
              otherPhases={step.lessons?.length ? [] : study.phases.flatMap((item, index) => item.lessons?.length
                ? [{ label: item.label, links: item.lessons, demand: sceneGuide(study, variant, index, compare).demand }]
                : [])}
              phase={guide.scope + ' · ' + step.label}
              selected={selection && (selection.layer === 'superficial' || selection.layer === 'deep') ? selection.name : undefined}
              pause={() => setPlaying(false)} />
          </section>
          <ExerciseTopics onReturn={showStage} study={study} selected={selection} pause={() => setPlaying(false)} />
        </div>
      </div>
      <div className="room-tools">
        <div className="room-library">
          <SceneQuestions study={study} clips={clips} loadPair={loadPair} variant={variant} selected={selected} phase={phase}
            compare={compare} pause={() => setPlaying(false)} go={(answer, keepComparison) => show(keepComparison || answer.kind === 'compare' ? 'both' : answer.variant, ready => {
              setPlaying(false);
              const lesson = answer.kind === 'physiology'
                && study.phases[answer.phase].lessons?.find(link => link.id === answer.lesson);
              // Opening a lesson for this exact scene is not a jump to the start of its phase.
              const samePhase = answer.variant === variant && answer.phase === phase;
              if (lesson && samePhase && !!keepComparison === compare) {
                setRequestedLesson({ ...lesson });
                return;
              }
              setVariant(answer.variant);
              if (answer.kind !== 'compare' || !samePhase) setFrame(study.clips[answer.variant].starts[answer.phase]);
              setCompare(keepComparison || answer.kind === 'compare');
              setIsolated(false);
              setDisplay(allSolid);
              setLayers(allLayers);
              const keepSelection = clipAt(ready, answer.variant).structures.some(s => s.id === selected);
              setSelected(answer.kind === 'structure' ? answer.structure : keepSelection ? selected : null);
              setJumpId(id => id + 1);
              if (lesson) setRequestedLesson({ ...lesson });
              else requestAnimationFrame(() => viewers.current?.scrollIntoView({ block: 'center' }));
            })} />
          {guide.overview && <p className="motion-observation">{guide.overview}</p>}
        </div>
        <div>
          {!archived && resolveExercise([study], fragment) && <details className="exercise-link" onToggle={event => {
            if (event.currentTarget.open) setPlaying(false);
          }}>
            <summary>운동 단계 링크</summary>
            <p>이 링크는 {study.clips[variant].label} 조건의 {step.label} 단계 처음을 엽니다. 구조 선택이나 즐겨찾기 정보는 포함하지 않습니다.</p>
            <input readOnly aria-label="운동 단계 주소" onFocus={event => event.currentTarget.select()}
              value={window.location.origin + studyPath + fragment} />
            <a target="_blank" rel="noreferrer" href={studyPath + fragment}>새 창에서 단계 열기</a>
          </details>}
        </div>
      </div>
    </div>
    <footer className="motion-attribution" hidden={expanded}>
      <h2>해부 자산 출처</h2>
      <ul>{study.attributions.map(entry => <li key={entry.source}>
        <a href={entry.source} target="_blank" rel="noreferrer">{entry.credit}</a>
        {' · '}<a href={entry.licenseUrl} target="_blank" rel="noreferrer">{entry.license}</a>
        <p>{entry.changes}</p>
      </li>)}</ul>
    </footer>
  </>;
}
