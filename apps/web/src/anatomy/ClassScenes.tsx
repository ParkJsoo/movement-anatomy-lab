import { useEffect, useId, useState } from 'react';
import { type MotionClip, type Study } from './motion';
import { type MotionScene, validateMotionScene } from './motionScene';
import { studyPath } from './StudyDirectory';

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
    return { raw: null, entries: [], error: '수업 목록을 읽을 수 없습니다. 브라우저 저장 설정을 확인하세요. 기존 데이터는 보존됩니다.' };
  }
}

function link(entry: Entry) {
  return studyPath + '?' + new URLSearchParams({ study: entry.scene.study, item: entry.id });
}

export function classScene(study: Study, clips: [MotionClip, MotionClip], id: string) {
  const library = readLibrary();
  if (library.error) throw Error(library.error);
  const entry = library.entries.find(item => item.id === id);
  if (!entry) throw Error('이 브라우저에 해당 수업 장면이 없습니다.');
  return validateMotionScene(entry.scene, study, clips);
}

interface Capture { snapshot: () => MotionScene; title: string; pause: () => void }

export function ClassScenes({ capture, current }: { capture?: Capture; current?: string }) {
  const [library, setLibrary] = useState(readLibrary);
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState('');
  const [group, setGroup] = useState('');
  const [title, setTitle] = useState('');
  const list = useId();
  const { entries, error } = library;
  const active = entries.find(entry => entry.id === current);
  const groups = [...new Set(entries.map(entry => entry.group))];
  const members = (name: string) => entries.filter(entry => entry.group === name);
  const order = active ? members(active.group) : [];
  const index = active ? order.indexOf(active) : -1;

  useEffect(() => {
    const refresh = () => { setLibrary(readLibrary()); setConfirm(''); setNotice(''); };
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

  function move(entry: Entry, other: Entry) {
    const next = entries.map(item => item === entry ? other : item === other ? entry : item);
    write(next, '수업 순서를 바꿨습니다.');
  }

  return <section className="class-scenes" aria-label="수업 장면 묶음">
    {active && <nav aria-label="수업 진행">
      <strong>{active.group} · {index + 1}/{order.length}　{active.title}</strong>
      {index > 0 && <a href={link(order[index - 1])}>이전 장면</a>}
      {index + 1 < order.length && <a href={link(order[index + 1])}>다음 장면</a>}
    </nav>}
    <details onToggle={event => { if (event.currentTarget.open) capture?.pause(); }}>
      <summary>수업 장면 묶음 · {groups.length}개{capture && '　＋ 현재 장면 추가'}</summary>
      <p>운동을 멈추고 수업 이름을 입력하세요. 같은 이름으로 추가한 장면을 이 브라우저에서 순서대로 열 수 있습니다.</p>
      {error && <p role="alert">{error}</p>}
      {capture && !error && <form onSubmit={event => {
        event.preventDefault();
        capture.pause();
        const name = group.trim();
        if (!name) { setNotice('수업 이름을 입력하세요.'); return; }
        try {
          const entry = { id: crypto.randomUUID(), group: name, title: title.trim() || capture.title, scene: capture.snapshot() };
          if (write([...entries, entry], '수업에 현재 장면을 추가했습니다.')) setTitle('');
        } catch { setNotice('현재 장면을 확인할 수 없습니다. 보안 연결과 표시 설정을 확인하세요.'); }
      }}>
        <label>수업 이름<input required maxLength={60} value={group} list={list} placeholder="예) 무릎과 발목" onChange={e => setGroup(e.target.value)} /></label>
        <datalist id={list}>{groups.map(name => <option key={name} value={name} />)}</datalist>
        <label>장면 제목<input maxLength={100} value={title} placeholder={capture.title} onChange={e => setTitle(e.target.value)} /></label>
        <button type="submit">수업에 추가</button>
      </form>}
      <div role="status">{notice}</div>
      {!error && !groups.length && <p>아직 저장한 수업이 없습니다.</p>}
      {groups.map(name => <section key={name}>
        <h3>{name}</h3>
        <ol>{members(name).map((entry, i, items) => <li key={entry.id}>
          <div className="motion-controls">
            <a href={link(entry)} aria-current={entry === active ? 'step' : undefined}>{entry.title}</a>
            <button disabled={!i} onClick={() => move(entry, items[i - 1])}>위로</button>
            <button disabled={i === items.length - 1} onClick={() => move(entry, items[i + 1])}>아래로</button>
            {entry.id === confirm ? <>
              <button onClick={() => write(entries.filter(item => item !== entry), '수업에서 장면을 뺐습니다.')}>빼기 확인</button>
              <button onClick={() => setConfirm('')}>취소</button>
            </> : <button onClick={() => setConfirm(entry.id)}>빼기</button>}
          </div>
        </li>)}</ol>
      </section>)}
    </details>
  </section>;
}
