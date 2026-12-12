import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLASS_KEY, ClassScenes, classScene } from './ClassScenes';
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
function add(group: string, title: string) {
  fireEvent.change(screen.getByLabelText('수업 이름'), { target: { value: group } });
  fireEvent.change(screen.getByLabelText('장면 제목'), { target: { value: title } });
  fireEvent.click(screen.getByText('수업에 추가'));
}
const entries = () => JSON.parse(localStorage.getItem(CLASS_KEY)!).entries;
describe('수업 장면', () => {
  it('같은 제목도 고유하게 저장하고 수업별 순서를 변경하며 확인 후 뺀다', () => {
    localStorage.setItem(MOTION_SCENE_KEY, '이전 저장');
    const view = render(<ClassScenes capture={capture} />);
    add(' A ', ''); add('B', '다른 수업'); add('A', '굽힘');
    const [first, other, last] = entries();
    expect(first.id).not.toEqual(last.id);
    fireEvent.click(screen.getAllByText('위로')[1]);
    expect(entries()).toEqual([last, other, first]);
    view.rerender(<ClassScenes current={last.id} />);
    expect(screen.getByText('다음 장면')).toHaveAttribute('href', '/anatomy/studies?study=elbow&item=' + first.id);
    fireEvent.click(screen.getAllByText('빼기')[0]);
    fireEvent.click(screen.getByText('취소'));
    expect(entries()).toHaveLength(3);
    fireEvent.click(screen.getAllByText('빼기')[0]);
    fireEvent.click(screen.getByText('빼기 확인'));
    expect(entries()).toEqual([other, first]);
    expect(localStorage.getItem(MOTION_SCENE_KEY)).toBe('이전 저장');
  });
  it('버전 불일치, 삭제됐거나 다른 운동인 항목을 열지 않는다', () => {
    render(<ClassScenes capture={capture} />);
    add('팔', '예시');
    const [{id}] = entries();
    expect(classScene(study, [clip, clip], id)).toEqual(scene);
    expect(() => classScene({ ...study, label: '변경' }, [clip, clip], id)).toThrow(/버전/);
    expect(() => classScene({ ...study, id: 'knee' }, [clip, clip], id)).toThrow();
    expect(() => classScene(study, [clip, clip], 'missing')).toThrow();
    expect(entries()[0].scene).toEqual(scene);
  });
  it('다른 탭의 변경, 저장 실패와 손상된 데이터를 덮어쓰지 않는다', () => {
    const view = render(<ClassScenes capture={capture} />);
    add('팔', '예시');
    const raw = localStorage.getItem(CLASS_KEY)!;
    localStorage.removeItem(CLASS_KEY);
    add('팔', '두번째');
    expect(screen.getByText(/목록이 바뀌/)).toBeInTheDocument();
    expect(localStorage.getItem(CLASS_KEY)).toBeNull();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw Error(); });
    add('팔', '재시도');
    expect(screen.getByText(/저장하지 못했/)).toBeInTheDocument();
    view.unmount();
    localStorage.setItem(CLASS_KEY, raw.slice(1));
    render(<ClassScenes capture={capture} />);
    expect(screen.getByRole('alert')).toHaveTextContent('기존 데이터는 보존');
    expect(screen.queryByText('수업에 추가')).toBeNull();
  });
});
