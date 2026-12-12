import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { supplementIntegrity, areas, displayName, focusFor, initialArea } from './atlas';

describe('전신 지도', () => {
  it('부위별 카메라가 좌우를 구분하고 모르는 부위는 전신으로 연다', () => {
    expect(initialArea('elbow')).toBe('elbow');
    expect(initialArea('constructor')).toBe('all');
    expect(focusFor('elbow',true).center[0]).toBeGreaterThan(0);
    expect(focusFor('elbow',false).center[0]).toBeLessThan(0);
    expect(focusFor('upper-back',false).back).toBe(true);
  });
  it('모든 부위에 실제 표면과 좌우·출처 정보가 있고 인덱스가 유효하다', () => {
    const seen = new Set<string>();
    const names = new Set<string>();
    const ids = new Set<string>();
    for (const file of ['body.glb','body-extra.glb']) {
      const data = readFileSync('public/anatomy/' + file);
      const size = data.readUInt32LE(12);
      expect(data.readUInt32LE(8)).toBe(data.length);
      const glb = JSON.parse(data.toString('utf8',20,20+size));
      expect(glb.asset.copyright).toContain('BodyParts3D');
      expect(glb.nodes.length).toEqual(file === 'body.glb' ? 269 : 107);
      if (file === 'body-extra.glb') {
        expect('sha256-' + createHash('sha256').update(data).digest('base64')).toBe(supplementIntegrity);
        expect(glb.nodes.filter((n: {extras:{layer:string}}) => n.extras.layer === 'disc')).toHaveLength(13);
      }
      for (const { name, extras, mesh } of glb.nodes) {
        expect(name).toMatch(/^FJ\d+M?$/);
        expect(extras.concept).toMatch(/^FMA\d+$/);
        seen.add(extras.area);
        names.add(displayName(extras));
        ids.add(name);
        const p = glb.meshes[mesh].primitives[0];
        const vertices = glb.accessors[p.attributes.POSITION];
        const indices = glb.accessors[p.indices];
        expect(vertices.count).toBeGreaterThan(3);
        if (/^FJ320[4-8]$/.test(name)) {
          const level = Number(name.slice(2)) - 3199;
          expect(extras).toMatchObject({ area: 'upper-back', layer: 'disc', label: `척추사이원반 T${level}–T${level+1}` });
          expect(vertices.count).toBe(590);
          expect(indices.count).toBe(1176 * 3);
        }
        if (name === 'FJ1595') expect(vertices.max[0]).toBeLessThanOrEqual(0.004);
        if (extras.side === 'right') expect(vertices.min[0]).toBeLessThan(0);
        if (extras.side === 'left') expect(vertices.max[0]).toBeGreaterThan(0);
        expect(indices.count % 3).toBe(0);
        const start = 28 + size + glb.bufferViews[indices.bufferView].byteOffset;
        for (let i = 0; i < indices.count; i++) {
          if (data.readUInt32LE(start + 4*i) >= vertices.count) throw Error(name);
        }
      }
    }
    expect(names.size).toEqual(376);
    expect(ids.size).toEqual(376);
    expect(seen).toEqual(new Set(areas.map(a => a.id)));
  });
});
