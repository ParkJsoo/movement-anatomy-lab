import { describe, expect, it } from 'vitest';
import { BoxGeometry, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Vector3 } from 'three';
import { meshPin, visiblePoint } from './MeshPin';

describe('운동 중 선택한 표면의 표시점', () => {
  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 10);
  function plane(width: number, z: number) {
    const mesh = new Mesh(new PlaneGeometry(width, 1.8, 8, 8), new MeshBasicMaterial());
    mesh.position.z = z;
    mesh.updateMatrixWorld();
    return mesh;
  }

  it('가운데만 가리면 보이는 표면을 찾고 모두 가리면 선을 연결하지 않는다', () => {
    const muscle = plane(1.8, -2);
    const obstacle = plane(.7, -1);
    const point = visiblePoint(muscle, camera, [muscle, obstacle]);
    expect(point?.z).toBeCloseTo(-2);
    expect(Math.abs(point!.x)).toBeGreaterThan(.35);
    expect(visiblePoint(muscle, camera, [plane(2, -1)])).toBeNull();
  });

  it('숨기거나 반투명하게 만든 앞 구조와 뒤 구조는 막지 않는다', () => {
    const tissue = new Mesh(new BoxGeometry(1, 1, 1));
    tissue.position.z = -3;
    tissue.updateMatrixWorld();
    const hidden = plane(2, -1);
    hidden.visible = false;
    const faded = plane(2, -2);
    faded.material.opacity = .25;
    expect(visiblePoint(tissue, camera, [hidden, faded, plane(2, -5)])?.toArray()).toEqual([0, 0, -2.5]);
  });

  it('확대 후 중심이 화면 밖이어도 화면 안의 부분에 붙이고 벗어나면 숨긴다', () => {
    const mesh = plane(1, -2);
    mesh.position.x = 1.2; mesh.updateMatrixWorld();
    const point = visiblePoint(mesh, camera, []);
    expect(point?.x).toBeGreaterThan(.7);
    expect(point?.x).toBeLessThan(1);
    mesh.position.x = 2; mesh.updateMatrixWorld();
    expect(visiblePoint(mesh, camera, [])).toBeNull();
  });
});

describe('좁은 비교 화면 이름표', () => {
  it('운동의 긴 명칭에 공간을 주고 표시점과 화면 경계를 유지한다', () => {
    const host = document.createElement('div');
    Object.defineProperties(host, {clientWidth:{value:132}, clientHeight:{value:300}});
    const pin = meshPin(host);
    const camera = new OrthographicCamera(-1,1,1,-1,0,2);
    for (const x of [-.98,-.01,.01,.98]) {
      pin.show('오른쪽 긴발가락폄근', new Vector3(x,0,-1), camera);
      const label = host.querySelector('span')!;
      const room = parseFloat(label.style.maxWidth);
      const offset = parseFloat(label.style.transform.split('(')[1]);
      expect(room).toBeGreaterThanOrEqual(100);
      expect(x > 0 ? offset-room : offset).toBeGreaterThanOrEqual(4.99);
      expect(x > 0 ? offset : offset+room).toBeLessThanOrEqual(127.01);
      expect(host.querySelector('i')!.style.transform).toContain(`translate(${(x+1)*66}px,150px)`);
    }
    pin.dispose();
  });
});
