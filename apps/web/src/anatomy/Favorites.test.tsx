import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLASS_KEY, Favorites, favoriteScene } from './Favorites';
import { MOTION_SCENE_KEY, motionStudyVersion, type MotionScene } from './motionScene';
import type { MotionClip, Study } from './motion';

const identity = { clip: 'a', explanation: 'b', asset: 'c' };
const source = { identity, manifest: 'url', manifestSha256: 'a'.repeat(64), starts: [0], label: '기본', condition: '앉기' };
const study: Study = { id: 'elbow', region: '팔', observation: '관찰', label: '굽힘', phases: [{ label: '시작', explanation: '펴기' }],
  clips: [source, source], attributions: [] };
const clip: MotionClip = { identity, frameCount: 2, fps: 24, structures: [], bounds: [[0,0,0],[1,1,1]], writeWorldPositions() {} };
const scene: MotionScene = { version: 1, study: study.id, clips: [identity, identity], content: motionStudyVersion(study),
  variant: 1, compare: true, layers: ['bones'], frame: 1, selected: null, camera: { position: [0,0,40], target: [0,0,0] } };
const capture = { pause: vi.fn(), title: '굽힘', snapshot: () => scene };

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

const entries = () => JSON.parse(localStorage.getItem(CLASS_KEY)!).entries;
const save = () => fireEvent.click(screen.getByText('장면 저장'));
function open() {
  const dialog = document.querySelector('dialog')!;
  dialog.showModal = () => { dialog.open = true; };
  fireEvent.click(screen.getByRole('button', {name:/즐겨찾기/}));
}
describe('운동 즐겨찾기', () => {
  it('빈 목록은 장면을 저장할 수 있는 화면을 구분한다',()=>{
    render(<Favorites/>);
    open();
    expect(screen.getByRole('dialog')).toHaveTextContent('전신 3D 운동은 저장할 수 없습니다');
  });
  it('이름 없이 저장하고 중복과 다른 프레임을 구분하며 확인한 항목만 삭제한다', () => {
    render(<Favorites capture={capture} />);
    save(); save();
    expect(entries()).toHaveLength(1);
    expect(capture.pause).toHaveBeenCalled();
    const other = { ...scene, frame:0 };
    const view = screen.getByText('장면 저장');
    expect(view).toBeEnabled();
    const { id } = entries()[0];
    expect(favoriteScene(study,[clip,clip],id)).toEqual(scene);
    cleanup();
    render(<Favorites capture={{...capture, snapshot:()=>other}} />);
    save(); open();
    expect(entries()).toHaveLength(2);
    fireEvent.click(screen.getAllByText('삭제')[0]);
    fireEvent.click(screen.getByText('취소'));
    expect(entries()).toHaveLength(2);
    fireEvent.click(screen.getAllByText('삭제')[0]);
    fireEvent.click(screen.getByText('삭제 확인'));
    expect(entries().map((e:{id:string})=>e.id)).toEqual([id]);
  });
  it('카메라 복원 오차만 무시하고 다른 각도는 이름을 구분한다', () => {
    let x = 1467.1831476080667;
    const snapshot = (): MotionScene => ({...scene, camera:{position:[x,1589,1618], target:[-84,593,52]}});
    render(<Favorites capture={{...capture, snapshot}} />);
    save();
    x = 1467.1831476080672;
    save();
    expect(entries()).toHaveLength(1);
    x = 120;
    save();
    expect(entries().map((e:{title:string})=>e.title)).toEqual(['굽힘 (2)','굽힘']);
  });
  it('기존 묶음 링크와 단일 장면을 보존하고 버전이 달라지면 열지 않는다', () => {
    const entry = { id:'old',group:'기존 그룹',title:'옛 장면',scene };
    localStorage.setItem(CLASS_KEY, JSON.stringify({ version:1,entries:[entry] }));
    localStorage.setItem(MOTION_SCENE_KEY,JSON.stringify(scene));
    render(<Favorites capture={capture} />);
    save(); open();
    expect(screen.getByRole('link',{name:/옛 장면/})).toHaveAttribute('href','/anatomy/studies?study=elbow&item=old');
    expect(screen.getByRole('link',{name:/이전 저장/})).toHaveAttribute('href','/anatomy/studies?study=elbow&saved=1');
    expect(entries()[0]).toEqual(entry);
    for (const id of [null,'old']) {
      expect(favoriteScene(study,[clip,clip],id)).toEqual(scene);
      expect(() => favoriteScene({...study,label:'변경'},[clip,clip],id)).toThrow(/버전/);
      expect(() => favoriteScene({...study,id:'knee'},[clip,clip],id)).toThrow();
    }
    expect(() => favoriteScene(study,[clip,clip],'missing')).toThrow();
    expect(localStorage.getItem(MOTION_SCENE_KEY)).toBe(JSON.stringify(scene));
  });
  it('다른 탭의 변경, 저장 실패와 손상된 데이터를 덮어쓰지 않는다', () => {
    const view = render(<Favorites capture={capture} />);
    save();
    const raw = localStorage.getItem(CLASS_KEY)!;
    localStorage.removeItem(CLASS_KEY);
    save();
    expect(screen.getByText(/목록이 바뀌/)).toBeInTheDocument();
    expect(localStorage.getItem(CLASS_KEY)).toBeNull();
    vi.spyOn(Storage.prototype,'setItem').mockImplementationOnce(()=>{throw Error();});
    save();
    expect(screen.getByText(/저장하지 못했/)).toBeInTheDocument();
    view.unmount();
    localStorage.setItem(CLASS_KEY,raw.slice(1));
    render(<Favorites capture={capture} />);
    open();
    expect(screen.getByRole('alert')).toHaveTextContent('기존 데이터는 보존');
    expect(screen.getByText('장면 저장')).toBeDisabled();
  });
});
