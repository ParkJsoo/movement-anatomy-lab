// @vitest-environment node
import { readFileSync } from 'node:fs';
import { DoubleSide, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { insertionShape } from './insertionTopics';

const vertex = (mesh: Mesh, i: number) =>
  new Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), i);

describe('무릎힘줄과 앞목말종아리인대', () => {
  it('무릎뼈에 가까운 힘줄 일부만 두꺼워진다', () => {
    expect(insertionShape('unknown')).toBeUndefined();
    const shape = insertionShape('patellar')!;
    const mesh = shape.group.children[0] as Mesh;
    shape.update(0);
    const rest = Array.from({ length: mesh.geometry.getAttribute('position').count }, (_, i) => vertex(mesh,i));
    shape.update(1);
    let peak = 0;
    rest.forEach((point,i) => {
      const delta = vertex(mesh,i).sub(point);
      if (!delta.length()) return;
      expect(i%18).toBeGreaterThanOrEqual(9);
      expect(point.y).toBeGreaterThan(347);
      expect(point.y).toBeLessThan(366);
      expect([delta.x,delta.y]).toEqual([0,0]);
      expect(delta.z).toBeGreaterThan(0);
      peak = Math.max(peak,delta.z);
    });
    expect(peak).toBeGreaterThan(4);
    shape.dispose();
  });

  it('발목 인대의 절단면 전체가 벌어졌다가 다시 맞닿는다', () => {
    const shape = insertionShape('atfl')!;
    const [a,b] = shape.group.children as Mesh[];
    const last = a.geometry.getAttribute('position').count-18;
    for (const t of [0,0.5,1,0]) {
      shape.update(t);
      for (let j=0;j<18;j++) {
        const gap = vertex(a,last+j).distanceTo(vertex(b,j));
        if (t) expect(gap).toBeGreaterThan(5*t);
        else expect(gap).toBe(0);
      }
      for (const mesh of [a,b]) {
        const { drawRange,index } = mesh.geometry;
        expect(drawRange.count === index!.count).toBe(t>0);
      }
    }
    shape.dispose();
  });

  it('양쪽 부착면은 원본 뼈의 굴곡을 따르고 변형 중에도 고정된다', async () => {
    const bytes = readFileSync('public/anatomy/body.glb');
    const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
    scene.scale.setScalar(1000);
    scene.updateMatrixWorld();
    for (const [id,start,end,firstRows,lastRows] of [
      ['patellar','FJ3381','FJ3387',4,8], ['atfl','FJ3366','FJ3385',3,4],
    ] as const) {
      const shape = insertionShape(id)!;
      const direction = id==='atfl' ? new Vector3(1,0,0) : new Vector3(0,0,-1);
      for (const boneId of [start,end]) {
        const mesh = shape.group.children.at(boneId===start ? 0 : -1) as Mesh;
        const bone = scene.getObjectByName(boneId) as Mesh;
        (bone.material as MeshStandardMaterial).side = DoubleSide;
        const count = mesh.geometry.getAttribute('position').count;
        const rows = boneId===start ? firstRows : lastRows;
        const offset = boneId===start ? 0 : count-18*rows;
        const sample = () => Array.from({ length: rows*9 }, (_,i) =>
          vertex(mesh,offset+18*Math.floor(i/9)+i%9));
        shape.update(0);
        const rest = sample();
        const gap = rest.map(p =>
          new Raycaster(p,direction).intersectObject(bone,false)[0]?.distance ?? Infinity).sort((a,b)=>a-b);
        // Atlas regression bounds, in model mm.
        expect(gap[0]).toBeGreaterThan(0);
        expect(gap[Math.floor(gap.length/2)]).toBeLessThan(0.09);
        expect(Math.max(...gap)).toBeLessThan(0.38);
        for (const t of [0.25,0.5,0.75,1]) {
          shape.update(t);
          expect(sample()).toEqual(rest);
        }
      }
      shape.dispose();
    }
  });
});
