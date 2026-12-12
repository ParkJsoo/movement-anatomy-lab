import { expect, it, vi } from 'vitest';
import { bindTap } from './bindTap';

function gestures() {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const pick = vi.fn();
  const unbind = bindTap(canvas, pick);
  const dispose = () => { unbind(); canvas.remove(); };
  const send = (type: string, pointerId = 1, clientX = 0, button = 0) => {
    canvas.dispatchEvent(Object.assign(new Event(type), {
      pointerId, isPrimary: pointerId === 1, button, clientX, clientY: 0,
    }));
  };
  return { send, pick, dispose };
}

it('회전 후 원래 위치로 돌아오거나 두 손가락으로 확대하면 선택하지 않는다', () => {
  const { send, pick, dispose } = gestures();
  send('pointerdown'); send('pointermove', 1, 50); send('pointermove'); send('pointerup');
  send('pointerdown'); send('pointerup', 1, 10);
  send('pointerdown'); send('pointerdown', 2); send('pointerup', 2); send('pointerup');
  send('pointerdown'); send('pointerdown', 2); send('pointerup'); send('pointerup', 2);
  expect(pick).not.toHaveBeenCalled();
  send('pointerdown'); send('pointerup', 1, 3);
  expect(pick).toHaveBeenCalledTimes(1);
  dispose();
});

it('취소·포인터 캡처 해제·다른 손가락·보조 버튼·뷰어 해제 뒤에는 선택하지 않는다', () => {
  const { send, pick, dispose } = gestures();
  send('pointerdown'); send('pointercancel'); send('pointerup');
  send('pointerdown'); send('lostpointercapture'); send('pointerup');
  send('pointerdown', 1, 0, 2); send('pointerup', 1, 0, 2);
  send('pointerdown'); send('pointerup', 2);
  dispose();
  send('pointerdown'); send('pointerup');
  expect(pick).not.toHaveBeenCalled();
});

it('비교 장면의 다른 모형에 두 번째 손가락이 닿아도 처음 터치를 취소한다', () => {
  const left = gestures();
  const right = gestures();
  left.send('pointerdown');
  right.send('pointerdown', 2);
  right.send('pointermove', 2, 45);
  right.send('pointerup', 2, 45);
  left.send('pointerup');
  expect(left.pick).not.toHaveBeenCalled();
  expect(right.pick).not.toHaveBeenCalled();
  left.dispose();
  right.send('pointerdown'); right.send('pointerup');
  expect(right.pick).toHaveBeenCalledTimes(1);
  right.dispose();
});
