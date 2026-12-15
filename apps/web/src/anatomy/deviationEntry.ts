import { deviationSurfaces } from './surfaceEditions';
import type { Study } from './motion';

// The playback pair has different carpal alignment and tendon topology
// from the interactive wrist. Transfer only the signed hand angle.
const original = [
  '7b4bad6b68b9e60141b4adcefac9ec978f5b5b7cf42f2fab82c4580ae1b72c56',
  '2f6e7233f3d36f969d3da50b0cf83e62f8974ca741c88050a58aff6cfb904581',
];

const manifestPairs = [original, deviationSurfaces.map(item => item.manifest)];

export function deviationEntryAngle(study: Study, variant: 0 | 1, frame: number) {
  if (study.id !== 'wrist-deviation' || !Number.isInteger(frame) || frame < 0 || frame > 120 ||
      !manifestPairs.some(pair => pair.every((hash,i) => study.clips[i]?.manifestSha256 === hash &&
        study.clips[i].starts.join(',') === '0,1,48,65,120'))) return undefined;

  // Authored easing checked against the third metacarpal at every frame.
  // The end pose is held through frame 64. Return takes 56 frames.
  const u = Math.min(frame / 48, 1, (120 - frame) / 56);
  return u === 0 ? 0 : (variant === 0 ? 12 : -18) * u * u * (3 - 2 * u);
}
