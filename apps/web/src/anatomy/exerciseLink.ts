import type { Study } from './motion';

export interface ExerciseTarget {
  study: Study;
  variant: 0 | 1;
  phase: number;
}

export function exerciseFragment({ study, variant, phase }: ExerciseTarget) {
  const source = study.clips[variant];
  return '#' + new URLSearchParams({
    exercise: study.id,
    variant: source.manifestSha256,
    phase: study.phases[phase].label,
  });
}

// Use a fragment so the app receives only the public exercise coordinates.
// Never load a catalog or a file from a link supplied by another product.
export function resolveExercise(studies: Study[], hash: string): ExerciseTarget | null {
  if (!hash.startsWith('#')) return null;
  const params = new URLSearchParams(hash.slice(1));
  if (Array.from(params).length !== 3 || !params.has('phase') || !params.has('variant')) return null;
  const study = studies.find(item => item.id === params.get('exercise'));
  if (!study) return null;
  const match = (index: number) => study.clips[index].manifestSha256 === params.get('variant');
  if (match(0) === match(1)) return null;
  const phase = study.phases.findIndex(step => step.label === params.get('phase'));
  if (phase === -1 || study.phases.some((step, i) => i !== phase && step.label === params.get('phase'))) return null;
  return { study, variant: match(0) ? 0 : 1, phase };
}
