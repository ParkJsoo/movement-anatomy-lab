import { Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Vector2, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindElbowInput } from './elbowInput';

const cleanup: Array<() => void> = [];
afterEach(() => { while (cleanup.length) cleanup.pop()!(); });

function setup(initial = 0, direction = new Vector3(-1, 0, 0)) {
  const host = document.createElement('div');
  const wrist = document.createElement('button');
  wrist.dataset.wrist = '';
  host.append(wrist);
  document.body.append(host);
  host.getBoundingClientRect = () => new DOMRect(10, 20, 400, 400);
  const camera = new OrthographicCamera(-200, 200, 200, -200, 1, 1000);
  camera.position.copy(direction).multiplyScalar(500);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const meshes: Mesh[] = [];
  const pose = {
    pivot: new Vector3(), wrist: new Vector3(0, -100, 0),
    rotate: (p: Vector3, degrees: number) => p.clone().applyAxisAngle(new Vector3(-1, 0, 0), degrees * Math.PI / 180),
    angleAt: vi.fn(), write: vi.fn(),
  };
  let angle = initial;
  const api = {
    camera, pose, meshes, angle: () => angle, setAngle: vi.fn((degrees: number) => { angle = degrees; }),
    pick: vi.fn(), dragging: vi.fn(), rotate: vi.fn(), zoom: vi.fn(), sideHint: vi.fn(),
  };
  const dispose = bindElbowInput(host, api);
  cleanup.push(() => {
    dispose(); host.remove();
    for (const m of meshes) { m.geometry.dispose(); (m.material as MeshBasicMaterial).dispose(); }
  });
  const project = (point: Vector3) => {
    const p = point.clone().project(camera);
    return new Vector2(210 + 200 * p.x, 220 - 200 * p.y);
  };
  const handle = (degrees: number) => project(pose.rotate(pose.wrist, degrees));
  const add = (name: string, point: Vector3, opacity = 1) => {
    const mesh = new Mesh(new PlaneGeometry(10, 10), new MeshBasicMaterial({ opacity }));
    mesh.name = name;
    mesh.position.copy(point);
    mesh.quaternion.copy(camera.quaternion);
    mesh.updateMatrixWorld();
    meshes.push(mesh);
    return project(point);
  };
  const send = (type: string, p: Vector2, target: HTMLElement = host, pointerId = 1) => {
    target.dispatchEvent(Object.assign(new Event('pointer' + type, { bubbles: true }),
      { button: 0, pointerId, clientX: p.x, clientY: p.y }));
  };
  return { ...api, host, wrist, send, project, add, handle, dispose };
}

describe('팔꿈치 직접 움직이기', () => {
  it('손목의 고정뼈는 누르면 선택하고 끌면 선택과 각도를 유지한 채 시점만 돌린다',()=>{
    for (const name of ['FJ3368','FJ3349','FJ3391']) {
      const t=setup(13);
      Object.assign(t.pose,{limit:26});
      const p=t.add(name,new Vector3(0,-50,40));
      t.send('down',p);
      t.send('up',p);
      expect(t.pick).toHaveBeenCalledWith(name);
      t.send('down',p);
      t.send('up',p.clone().addScalar(24));
      expect(t.pick).toHaveBeenCalledOnce();
      expect(t.rotate).toHaveBeenCalledWith(24,24);
      expect(t.angle()).toBe(13);
      t.dispose();
    }
  });

  it('아래팔을 돌릴 때 고정된 자뼈는 선택만 하고 노뼈는 회전한다', () => {
    for (const name of ['FJ3391', 'FJ3349']) {
      const t=setup();
      Object.assign(t.pose, {kind:'turn',min:0,max:30,axis:new Vector3(-1,0,0),
        handleAt:(degrees:number)=>t.pose.rotate(t.pose.wrist,degrees)});
      const p=t.add(name,new Vector3(0,-50,40));
      const q=p.clone().add(t.handle(25)).sub(t.handle(0));
      t.send('down',p);
      t.send('up',p);
      expect(t.pick).toHaveBeenCalledWith(name);
      t.send('down',p);
      t.send('move',p.clone().lerp(q,.4));
      t.send('move',p.clone().lerp(q,.8));
      t.send('move',q);
      t.send('up',q);
      expect(t.angle()).toBeCloseTo(name==='FJ3391'?0:25,5);
      expect(t.pick).toHaveBeenCalledTimes(name==='FJ3391'?1:2);
      t.dispose();
    }
  });

  it('손목을 비껴 잡아도 정지 자세에서 출발하고 끝을 넘거나 반전해도 회전하지 않는다', () => {
    for (const direction of [new Vector3(-1, 0, 0), new Vector3(.8, .35, .3)]) {
      const t = setup(32, direction);
      const at = (degree: number) => t.handle(degree).add(new Vector2(15, 10));
      t.send('down', at(32), t.wrist);
      expect(t.setAngle).not.toHaveBeenCalled();
      for (const degree of [17, 32, 58, 75, 93, 130, 93, 58, 0, -20, 32.75]) {
        t.send('move', at(degree));
        expect(t.angle()).toBeCloseTo(Math.min(75, Math.max(0, degree)), 6);
      }
      t.send('up', at(32.75));
      expect(t.dragging.mock.calls).toEqual([[true], [false]]);
      expect(t.rotate).not.toHaveBeenCalled();
      expect(t.pick).not.toHaveBeenCalled();
      t.dispose();
    }
  });

  it('손목과 떨어진 근육을 잡아도 손목 호의 이동량을 보존하고 희미한 근육을 건너뛴다', () => {
    for (const name of ['FJ1478', 'FJ1512', 'FJ1486', 'FJ1487', 'FJ1477']) {
      const t = setup(17);
      const p = t.add(name, new Vector3(0, 65, 5));
      t.add('FJ1478', new Vector3(-10, 65, 5), .15);
      const move = p.clone().add(t.handle(58)).sub(t.handle(17));
      t.send('down', p);
      t.send('move', move);
      t.send('up', move);
      expect(t.pick.mock.calls).toEqual([[name]]);
      expect(t.angle()).toBeCloseTo(58, 6);
      expect(t.rotate).not.toHaveBeenCalled();
      t.dispose();
    }
  });

  it('자뼈와 노뼈는 잡은 지점의 호를 따라가고 손뼈를 끌면 선택을 유지한다', () => {
    for (const name of ['FJ3391', 'FJ3349', 'FJ3374']) {
      const t = setup(32);
      const point = new Vector3(-15, -50, 40);
      const p = t.add(name, point);
      const q = t.project(t.pose.rotate(point, 12));
      t.send('down', p);
      t.send('move', q);
      t.send('up', q);
      expect(t.pick.mock.calls).toEqual(name === 'FJ3374' ? [] : [[name]]);
      expect(t.angle()).toBeCloseTo(44, 6);
      t.dispose();
    }
  });

  it('정면·축 가까이는 옆 시점으로 안내하고 화면을 돌리거나 각도를 바꾸지 않는다', () => {
    for (const direction of [new Vector3(-1, 0, 0), new Vector3(0, 0, 1)]) {
      const t = setup(32, direction);
      const p = t.add('FJ3349', new Vector3(0, direction.x ? -4 : -70, 0));
      t.send('down', p);
      t.send('up', p);
      expect(t.pick).toHaveBeenCalledWith('FJ3349');
      t.send('down', p);
      t.send('move', p.clone().addScalar(32));
      t.send('up', p);
      expect(t.sideHint).toHaveBeenCalledOnce();
      expect(t.rotate).not.toHaveBeenCalled();
      expect(t.setAngle).not.toHaveBeenCalled();
      t.dispose();
    }
  });

  it('축을 가로질러 반대편으로 넘어가도 자세가 튀지 않는다', () => {
    const t = setup(17);
    t.send('down', t.handle(17), t.wrist);
    t.send('move', t.project(t.pose.pivot));
    t.send('move', t.handle(190));
    expect(t.angle()).toBe(17);
    t.send('up', t.handle(32));
    expect(t.angle()).toBeCloseTo(32);
  });

  it('두 손가락이면 각도 조작을 풀고 확대만 하며 한 손이 남아도 재개하지 않는다', () => {
    const t = setup();
    t.send('down', t.handle(0), t.wrist);
    t.send('move', t.handle(32));
    const second = new Vector2(50, 0);
    t.send('down', t.handle(32).add(second), t.host, 2);
    t.send('move', t.handle(32).add(second.multiplyScalar(2)), t.host, 2);
    t.send('up', t.handle(32).add(second), t.host, 2);
    t.send('move', t.handle(58));
    t.send('up', t.handle(58));
    expect(t.dragging.mock.calls).toEqual([[true], [false]]);
    expect(t.zoom).toHaveBeenCalledWith(2);
    expect(t.angle()).toBeCloseTo(32);
    expect(t.rotate).not.toHaveBeenCalled();
    const wheel = new WheelEvent('wheel', { deltaY: -100, cancelable: true });
    t.host.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(true);
    expect(t.zoom.mock.calls[1][0]).toBeGreaterThan(1);
  });

  it('취소·화면 이탈·회전·포인터 해제 뒤 빈 곳에서 카메라를 다시 돌릴 수 있다', () => {
    for (const type of ['pointercancel', 'lostpointercapture', 'blur', 'resize', 'orientationchange', 'outside']) {
      const t = setup();
      t.send('down', t.handle(0), t.wrist);
      t.send('move', t.handle(17));
      if (type === 'outside') t.send('move', new Vector2(-1, 0));
      else if (type.includes('pointer')) t.host.dispatchEvent(Object.assign(new Event(type), { pointerId: 1 }));
      else window.dispatchEvent(new Event(type));
      t.send('move', t.handle(58));
      expect(t.angle()).toBeCloseTo(17);
      expect(t.dragging.mock.calls).toEqual([[true], [false]]);
      t.send('down', new Vector2(70, 90));
      t.send('move', new Vector2(95, 80));
      expect(t.rotate.mock.calls).toEqual([[25, -10]]);
      t.dispose();
      t.send('up', new Vector2(100, 100));
      expect(t.rotate).toHaveBeenCalledOnce();
    }
  });
});
