import { useEffect, useRef, useState } from 'react';
import { type MotionClip, type Study } from './motion';
import { Bookmark, FolderOpen } from 'lucide-react';
import { MOTION_SCENE_KEY, type MotionScene, validateMotionScene } from './motionScene';
import { studyPath } from './StudyDirectory';

// Keep the original key and grouped entries so saved links remain valid.
export const CLASS_KEY = 'movement-anatomy.classes.v1';
interface Entry { id: string; group: string; title: string; scene: MotionScene }
interface Library { raw: string | null; entries: Entry[]; error?: string }
const text = (s: unknown) => typeof s === 'string' && s.trim().length > 0;

function readLibrary(): Library {
  try {
    const raw = localStorage.getItem(CLASS_KEY);
    if (raw === null) return { raw, entries: [] };
    const data = JSON.parse(raw);
    const ids = new Set();
    if (data?.version !== 1 || !Array.isArray(data.entries)) throw Error();
    for (const entry of data.entries) {
      if (!text(entry?.id) || ids.has(entry.id) || !text(entry.group) || !text(entry.title) ||
          !text(entry.scene?.study)) throw Error();
      ids.add(entry.id);
    }
    return { raw, entries: data.entries };
  } catch {
    return { raw: null, entries: [], error: '즐겨찾기를 읽을 수 없습니다. 브라우저 저장 설정을 확인하세요. 기존 데이터는 보존됩니다.' };
  }
}

// A demo host must never receive browser-local favorite identifiers.
const favoritePrefix = __DEMO__ ? '#local?' : '?';

function reopenCurrent(event: React.MouseEvent<HTMLAnchorElement>) {
  if (!__DEMO__ || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  // An identical fragment emits no hashchange. Reload to discard later edits.
  if (event.currentTarget.href === location.href) {
    event.preventDefault();
    location.reload();
  }
}

function link(entry: Entry) {
  return studyPath + favoritePrefix + new URLSearchParams({ study: entry.scene.study, item: entry.id });
}

export function readFavorite(id: string | null): unknown {
  if (id === null) {
    const raw = localStorage.getItem(MOTION_SCENE_KEY);
    if (!raw) throw Error('이 브라우저에 이전 저장 장면이 없습니다.');
    return JSON.parse(raw);
  }
  const library = readLibrary();
  if (library.error) throw Error(library.error);
  const entry = library.entries.find(item => item.id === id);
  if (!entry) throw Error('이 브라우저에 해당 저장 장면이 없습니다.');
  return entry.scene;
}

export function favoriteScene(study: Study, clips: [MotionClip, MotionClip], id: string | null) {
  return validateMotionScene(readFavorite(id), study, clips);
}

interface Capture { snapshot: () => MotionScene; title: string | ((scene: MotionScene) => string); pause: () => void }

function sameScene({ camera: a, ...first }: MotionScene, { camera: b, ...second }: MotionScene) {
  if (JSON.stringify(first) !== JSON.stringify(second)) return false;
  if (!a || !b) return a === b;
  // OrbitControls can introduce round-off when restoring a camera.
  return (['target', 'position'] as const).every(key => {
    const coords = a[key];
    return Array.isArray(coords) && coords.length === 3 &&
      coords.every((value, i) => typeof value === 'number' && Math.abs(value - b[key][i]) < 1e-8);
  });
}

function previousScene() {
  try {
    const raw = localStorage.getItem(MOTION_SCENE_KEY);
    if (raw === null) return {};
    const { study } = JSON.parse(raw);
    if (!text(study)) throw Error();
    return { href: studyPath + favoritePrefix + new URLSearchParams({ study, saved: '1' }) };
  } catch {
    return { error: '이전 저장 장면을 읽을 수 없습니다. 기존 데이터는 보존됩니다.' };
  }
}

export function Favorites({ capture, current }: { capture?: Capture; current?: string }) {
  const [library, setLibrary] = useState(readLibrary);
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState('');
  const [open, setOpen] = useState(false);
  const [previous, setPrevious] = useState(previousScene);
  const dialog = useRef<HTMLDialogElement>(null);
  const { entries, error } = library;
  const count = entries.length + Number(!!previous.href);

  useEffect(() => {
    const refresh = () => { setLibrary(readLibrary()); setPrevious(previousScene()); setConfirm(''); setNotice(''); };
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  function write(next: Entry[], message: string) {
    try {
      const latest = readLibrary();
      if (error || latest.error || latest.raw !== library.raw) {
        setLibrary(latest);
        setConfirm('');
        setNotice('저장된 목록이 바뀌었습니다. 목록을 확인하고 다시 시도하세요.');
        return false;
      }
      const raw = JSON.stringify({ version: 1, entries: next });
      localStorage.setItem(CLASS_KEY, raw);
      setLibrary({ raw, entries: next });
      setConfirm('');
      setNotice(message);
      return true;
    } catch {
      setNotice('저장하지 못했습니다. 이 브라우저의 저장 권한과 여유 공간을 확인하세요.');
      return false;
    }
  }

  useEffect(() => {
    if (!notice || open) return;
    const timeout = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timeout);
  }, [notice, open]);

  function save() {
    if (!capture || error) return;
    capture.pause();
    try {
      const scene = capture.snapshot();
      const existing = entries.find(item => sameScene(item.scene, scene));
      const titles = new Set(entries.map(item => item.title));
      const base = typeof capture.title === 'string' ? capture.title : capture.title(scene);
      let title = base;
      for (let n = 2; titles.has(title); n++) title = `${base} (${n})`;
      const entry = existing ?? { id: crypto.randomUUID(), title, group: '즐겨찾기', scene };
      write([entry, ...entries.filter(item => item !== existing)], existing ? '이미 저장한 장면입니다.' : '즐겨찾기에 저장했습니다.');
    } catch {
      setNotice('현재 장면을 저장할 수 없습니다. 보안 연결과 표시 설정을 확인하세요.');
    }
  }
  return <div className="favorites">
    {capture && <button className="save-scene" onClick={save} disabled={!!error}>
      <Bookmark size={17} aria-hidden />장면 저장</button>}
    <button aria-haspopup="dialog" onClick={() => {
      capture?.pause();
      setLibrary(readLibrary());
      setPrevious(previousScene());
      setConfirm(''); setNotice('');
      dialog.current?.showModal(); setOpen(true);
    }}><FolderOpen size={17} aria-hidden />즐겨찾기 {count}</button>
    {notice && !open && <span role="status" className="save-result">{notice}</span>}
    <dialog ref={dialog} className="favorite-list" aria-label="즐겨찾기" onClose={() => { setOpen(false); setConfirm(''); setNotice(''); }}>
      <header><h2>즐겨찾기</h2><button onClick={() => dialog.current?.close()}>닫기</button></header>
      <p>이 브라우저에 저장한 자세와 각도를 다시 엽니다.</p>
      {error && <p role="alert">{error}</p>}
      {previous.error && <p role="alert">{previous.error}</p>}
      {previous.href && <a href={previous.href} onClick={reopenCurrent}>이전 저장 장면 열기</a>}
      {!count && !error && <p>부위별 운동이나 비교 장면에서 ‘장면 저장’을 누르세요.{!__DEMO__ && ' 전신 3D 운동은 저장할 수 없습니다.'}</p>}
      <ul>{entries.map(entry => <li key={entry.id}>
        <a href={link(entry)} onClick={reopenCurrent} aria-current={entry.id === current ? 'page' : undefined}>
          {entry.group !== '즐겨찾기' && <small>{entry.group}</small>}{entry.title}
        </a>
        {confirm === entry.id ? <>
          <button onClick={() => write(entries.filter(item => item !== entry), '즐겨찾기에서 뺐습니다.')}>삭제 확인</button>
          <button onClick={() => setConfirm('')}>취소</button>
        </> : <button onClick={() => setConfirm(entry.id)}>삭제</button>}
      </li>)}</ul>
      {open && <div role="status">{notice}</div>}
    </dialog>
  </div>;
}
