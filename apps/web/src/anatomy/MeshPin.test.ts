import { describe, expect, it } from 'vitest';
import { OrthographicCamera, Vector3 } from 'three';
import { meshPin } from './MeshPin';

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
