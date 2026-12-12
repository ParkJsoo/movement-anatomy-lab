export const LESSONS = {
  action: '힘과 근육 길이',
  sarcomere: '근육에서 근절까지',
  demand: '같은 자세, 다른 힘 요구',
} as const;

export type LessonId = keyof typeof LESSONS;
export interface LessonLink { id: LessonId; prompt: string }

export const PHYSIOLOGY_VERSION = 'muscle-concepts-1';
export const PHYSIOLOGY_SOURCES = {
  muscle: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle',
  contraction: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/10-3-muscle-fiber-contraction-and-relaxation',
  tension: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/10-4-nervous-system-control-of-muscle-tension',
};
