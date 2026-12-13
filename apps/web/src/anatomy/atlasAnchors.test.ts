import { readFileSync } from 'node:fs';
import { OrthographicCamera, Raycaster, Vector2 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { projectJoints } from './atlasAnchors';

const bones = new Set(['FJ3368', 'FJ3349']);
const muscles = new Set(['FJ1486', 'FJ1496']);
function front() {
  const camera = new OrthographicCamera(-640, 640, 910, -910, 1, 9000);
  camera.position.set(0, 775, 3468);
  camera.lookAt(0, 775, 68);
  return camera;
}

describe('전신에서 직접 움직일 수 있는 관절 표지', () => {
  it('투영한 표지의 중심이 실제 오른팔의 뼈와 근육 표면 위에 놓인다', async () => {
    const data = readFileSync('public/anatomy/body.glb');
    const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(data).buffer, '');
    scene.scale.setScalar(1000);
    scene.updateMatrixWorld(true);
    const camera = front();
    const result = projectJoints(camera, 1280, 1820, bones)!;
    expect(projectJoints(camera, 1280, 1820, muscles)).toEqual(result);
    const ids = ([x, y]: number[]) => {
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(x / 640 - 1, 1 - y / 910), camera);
      return ray.intersectObject(scene, true).map(hit => hit.object.name);
    };
    expect(ids(result.elbow)).toEqual(expect.arrayContaining(['FJ3368', 'FJ1486', 'FJ3391']));
    expect(ids(result.wrist)).toEqual(expect.arrayContaining(['FJ3349', 'FJ1496', 'FJ3383']));
  });

  it('화면 크기와 확대 배율을 반영하고 표지가 밖으로 밀리면 둘 다 거둔다', () => {
    const camera = front();
    expect(projectJoints(camera, 1280, 1820, bones)).toEqual({ elbow: [425, 645], wrist: [381, 875] });
    camera.zoom = 2;
    camera.updateProjectionMatrix();
    expect(projectJoints(camera, 640, 910, bones)).toEqual({ elbow: [105, 190], wrist: [61, 420] });
    camera.zoom = 3;
    camera.updateProjectionMatrix();
    expect(projectJoints(camera, 640, 910, bones)).toBeNull();
  });

  it('구조가 없거나 회전해 가려지면 위치를 추측하지 않는다', () => {
    const camera = front();
    expect(projectJoints(camera, 640, 910, new Set(['FJ3349']))).toBeNull();
    expect(projectJoints(camera, 640, 910, new Set(['FJ1486']))).toBeNull();
    camera.position.set(3400, 775, 68);
    camera.lookAt(0, 775, 68);
    expect(projectJoints(camera, 640, 910, bones)).toBeNull();
    camera.position.set(0, 775, -3332);
    camera.lookAt(0, 775, 68);
    expect(projectJoints(camera, 640, 910, bones)).toBeNull();
  });
});
