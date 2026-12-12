// @vitest-environment node
import { readFileSync } from 'node:fs';
import { Mesh, Vector3, Triangle } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { malletShape, positionTip } from './malletFinger';
import { bursaShape } from './bursaTopics';

const vertex = (mesh: Mesh, i: number) =>
  new Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), i);

it('점액낭의 뼈 쪽 면은 고정되고 바깥 면만 각 부위의 바깥 방향으로 부푼다', () => {
  for (const [id, axis] of [
    ['olecranon', new Vector3(0,0,-1)], ['prepatellar', new Vector3(0,0,1)],
    ['trochanteric', new Vector3(-1,0,0)],
  ] as const) {
    const shape = bursaShape(id)!;
    const mesh = shape.group.children[0] as Mesh;
    shape.update(0);
    const rest = Array.from({length:mesh.geometry.getAttribute('position').count}, (_,i)=>vertex(mesh,i));
    for (const t of [.5,1,0]) {
      shape.update(t);
      const shifts = rest.map((p,i)=>vertex(mesh,i).sub(p));
      expect(shifts[0].dot(axis)).toBeGreaterThanOrEqual(8*t);
      expect(shifts.every(d=>d.dot(axis)===d.length())).toBe(true);
      expect(shifts.slice(rest.length/2).every(d=>d.length()===0)).toBe(true);
    }
    shape.dispose();
  }
});

it('끝마디가 굽어도 먼쪽 힘줄은 뼈와 함께 움직이고 복귀 시 절단면이 다시 닫힌다', async () => {
  const bytes = readFileSync('public/anatomy/body.glb');
  const {scene} = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'');
  scene.scale.setScalar(1000);
  const bone = scene.getObjectByName('FJ3196') as Mesh;
  const shape = malletShape();
  const [a,b] = shape.group.children as Mesh[];
  const end = (mesh:Mesh) => mesh.geometry.getAttribute('position').count-20;
  const indices = bone.geometry.index!;
  const face = new Triangle(), nearest = new Vector3();
  let rest: Vector3[] | undefined;
  for (const t of [0,0.5,1,0]) {
    positionTip(bone,t);
    scene.updateMatrixWorld();
    shape.update(t);
    const rim = Array.from({length:20},(_,i)=>bone.worldToLocal(vertex(b,end(b)+i)));
    if (!rest) {
      rest = rim;
      let gap = Infinity;
      for (let j=0;j<indices.count;j+=3) {
        face.set(vertex(bone,indices.getX(j)),vertex(bone,indices.getX(j+1)),vertex(bone,indices.getX(j+2)));
        for (const p of rim) gap=Math.min(gap,face.closestPointToPoint(p,nearest).distanceTo(p));
      }
      expect(gap*1000).toBeLessThan(0.1);
    }
    for (let i=0;i<20;i++) {
      expect(rest[i].distanceTo(rim[i])*1000).toBeLessThan(.001);
      const split=vertex(a,end(a)+i).distanceTo(vertex(b,i));
      if (t) expect(split).toBeGreaterThan(t*3);
      else expect(split).toBe(0);
    }
  }
  positionTip(bone,null);
  expect(bone.position.length()).toBe(0);
  expect(bone.quaternion.w).toBe(1);
  shape.dispose();
});
