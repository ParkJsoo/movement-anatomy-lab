import { describe, expect, it } from 'vitest';
import { CLIP_VERSION, DURATION, EXPLANATION_VERSION, liftAt, phaseAt, type Manifest } from './content';
import { validateScene, type SceneState } from './scene';
const manifest = { assetVersion: 'asset-1', structures: [{ id: 'FJ1437', layer: 'deep' }] } as Manifest;
const scene: SceneState = { schemaVersion: 1, assetVersion: 'asset-1', clipVersion: CLIP_VERSION, explanationVersion: EXPLANATION_VERSION, time: 4, phase: 'lower', selected: 'FJ1437', layers: ['deep'], isolated: true, preview: true, camera: { position: [200, 0, 0], target: [0, 0, 0] } };
describe('phase and preview timeline', () => {
  it('assigns boundaries to the next phase, including the final endpoint', () => {
    expect([0, 1 - 1e-9, 1, 3 - 1e-9, 3, 4, 7, 8].map(t => phaseAt(t).id)).toEqual(['start', 'start', 'rise', 'rise', 'hold', 'lower', 'end', 'end']);
    expect(() => phaseAt(NaN)).toThrow();
    expect(() => phaseAt(8.1)).toThrow();
  });
  it('has continuous turns and a closed loop', () => {
    expect(liftAt(0)).toBe(liftAt(DURATION));
    for (const t of [1, 3, 4, 7]) expect(Math.abs(liftAt(t - 1e-6) - liftAt(t + 1e-6))).toBeLessThan(1e-8);
    expect(liftAt(3.5)).toBe(1);
  });
});
describe('saved scene compatibility', () => {
  it('restores an exact version and state', () => expect(validateScene(JSON.parse(JSON.stringify(scene)), manifest)).toEqual(scene));
  it.each([
    { assetVersion: 'asset-2' }, { clipVersion: 'new' }, { explanationVersion: 'new' }, { schemaVersion: 2 },
    { selected: 'missing' }, { phase: 'hold' }, { time: Infinity }, { time: -1 }, { layers: ['skin'] },
    { layers: [] }, { preview: false }, { camera: { position: [0, 0, 0], target: [0, 0, 0] } },
  ])('rejects incompatible state without mutating the input: %j', patch => {
    const input = { ...scene, ...patch };
    const before = JSON.stringify(input);
    expect(() => validateScene(input, manifest)).toThrow();
    expect(JSON.stringify(input)).toBe(before);
  });
});
