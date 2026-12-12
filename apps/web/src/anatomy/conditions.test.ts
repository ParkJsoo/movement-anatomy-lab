// @vitest-environment node
import { changePoint } from './MeshPin';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { areas } from './atlas';
import { conditionAt, conditions, stages } from './conditions';
import { conditionShape } from './conditionShape';
import { Mesh } from 'three';

describe('부위별 부상 설명', () => {
  it('원본에 있는 관련 구조와 문헌을 연결하며 팔꿈치 양쪽을 구분한다', () => {
    const data = readFileSync('public/anatomy/body.glb');
    const glb = JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
    const names = new Set(glb.nodes.map((node: { name: string }) => node.name));
    expect(new Set(conditions.map(item => item.id)).size).toBe(13);
    expect(() => conditionShape('unknown')).toThrow();
    for (const item of conditions) {
      expect(item.contrast[0]).not.toBe(item.contrast[1]);
      expect(item.overlay.length).toBeGreaterThan(0);
      expect(areas.some(area => area.id === item.area)).toBe(true);
      expect(item.structures.every(id => names.has(id))).toBe(true);
      expect(item.structures).toContain(item.highlight);
      expect(new URL(item.source).hostname).toBe(item.id === 'patellar' ? 'my.clevelandclinic.org' : 'orthoinfo.aaos.org');
    }
    expect(conditionAt('tennis')!.target[0]).toBeLessThan(conditionAt('golf')!.target[0]);
    expect(conditionAt('unknown')).toBeUndefined();
  });
  it('위치, 구조, 변화 순으로 확대하고 끝에서 되돌린 표면을 복구한다', async () => {
    const bytes = readFileSync('public/anatomy/body.glb');
    const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
    const original = (scene.getObjectByName('FJ1405') as Mesh).geometry;
    expect([0,52,120].map(f => stages(f).step)).toEqual([0,1,2]);
    for (let frame=0;frame<=120;frame++) {
      const state = stages(frame);
      if (state.change > 0) expect(state.zoom).toBe(1);
    }
    for (const item of conditions) {
      const model = conditionShape(item.id, original);
      const point = changePoint(model);
      const start = point();
      function pose(t: number) {
        model.update(t);
        return model.group.children.flatMap(m => Array.from((m as Mesh).geometry.getAttribute('position').array));
      }
      const before = pose(0);
      expect(before.length).toBeGreaterThan(0);
      expect(pose(0.5).every(Number.isFinite)).toBe(true);
      expect(pose(1)).not.toEqual(before);
      expect(start.distanceTo(point())).toBeGreaterThan(0);
      expect(pose(0)).toEqual(before);
      model.dispose();
    }
  });
});

it('엄지 쪽 두 힘줄은 유지하고 힘줄집의 가운데만 안팎으로 두껍게 한다', () => {
  const model = conditionShape('dequervain');
  const [first,second,wall] = model.group.children as Mesh[];
  function sample(t: number) {
    model.update(t);
    const p = wall.geometry.getAttribute('position');
    const stride = 66;
    const center = 16*stride;
    return {
      tendons: [first,second].map(m => m.geometry.getAttribute('position').array.slice()),
      edge: p.array.slice(0,stride*3),
      outer: p.getX(center+16),
      inner: p.getX(center+stride-1-16),
    };
  }
  const start = sample(0);
  for (const t of [0.25,0.5,1]) {
    const changed = sample(t);
    expect(changed.tendons).toEqual(start.tendons);
    expect(changed.edge).toEqual(start.edge);
    expect(changed.outer).toBeGreaterThan(start.outer);
    expect(changed.inner).toBeLessThan(start.inner);
  }
  model.dispose();
});
