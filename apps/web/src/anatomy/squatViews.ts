import type { MotionClip, Study } from './motion';

export const footAnchors = ['FJ3360', 'FJ3192'] as const;
export const squatViews = [
  { label: '전체 자세', target: null },
  { label: '큰볼기근', target: 'FJ1418' },
  { label: '무릎 앞', target: 'FJ3381' },
  { label: '발 지지', target: footAnchors[0] },
] as const;
export type SquatTarget = typeof squatViews[number]['target'];

export function supportsSquatViews(study: Study, clips: MotionClip[]) {
  if (study.id !== 'squat' || !clips.length || !study.focusStructures?.includes('FJ3381')) return false;
  return clips.every(clip => {
    const has = (id: string, layer: string) => clip.structures.some(s => s.id === id && s.layer === layer);
    return clip.supportReference && footAnchors.every(id => has(id, 'bones')) &&
      has('FJ1418', 'superficial') && has('FJ3381', 'bones') && has('FJ3152', 'bones') &&
      has('UM_quadricepsTendon', 'tendons') && has('UM_ligament', 'ligaments');
  });
}
