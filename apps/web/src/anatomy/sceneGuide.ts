import type { Study } from './motion';

// Unscoped observations may describe either side of the comparison, including in archived catalogs.
export function sceneGuide(study: Study, variant: 0 | 1, phase: number, compare: boolean, id?: string | null) {
  const step = study.phases[phase];
  const note = step.structureNotes?.find(item => item.structureId === id);
  const clip = study.clips[variant];
  const single = clip.guide?.phases[phase];
  const observations = single?.observations;
  const observation = compare ? note?.observation :
    note && observations && Object.hasOwn(observations, note.structureId) ? observations[note.structureId] : undefined;
  return {
    scope: compare ? '두 조건 비교' : clip.label,
    overview: compare ? study.observation : clip.guide?.observation,
    explanation: compare ? step.explanation : single?.explanation,
    note, observation,
    demand: (compare ? study.clips : [clip]).flatMap(source => {
      const text = source.guide?.phases[phase].demand;
      return text ? [{ label: source.label, text }] : [];
    }),
  };
}

export type SceneGuide = ReturnType<typeof sceneGuide>;
