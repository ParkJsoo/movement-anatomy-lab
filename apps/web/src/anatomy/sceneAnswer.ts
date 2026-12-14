import type { LoadedClips, Study } from './motion';
import { LESSONS, type LessonId } from './physiology';

export type SceneTarget = { scope?: 'single'; variant: 0 | 1; phase: number; move: boolean } & (
  | { kind: 'phase' | 'compare' }
  | { kind: 'structure'; structure: string }
  | { kind: 'physiology'; lesson: LessonId }
);
export type Answer = SceneTarget | { kind: 'unsupported' | 'limit'; move: false };

export function readAnswer(value: unknown, study: Study, clips: LoadedClips): Answer {
  const invalid = new Error('자료에 없는 요청을 받았습니다. 단계나 구조 이름을 확인해 주세요.');
  if (!value || typeof value !== 'object') throw invalid;
  const { kind, move, phase, variant, lesson, structure, scope } = value as Record<string, unknown>;
  if ((kind === 'limit' || kind === 'unsupported') && move === false) return { kind, move };
  if (typeof move !== 'boolean' || typeof phase !== 'number' || !Number.isInteger(phase)
    || !study.phases[phase] || (variant !== 0 && variant !== 1)) throw invalid;
  if (scope !== undefined && (scope !== 'single' || move || kind === 'compare')) throw invalid;
  const target = { variant, phase, move, ...(scope === 'single' ? { scope: 'single' as const } : {}) } as const;
  if (kind === 'phase' || kind === 'compare') return { kind, ...target };
  if (kind === 'structure' && typeof structure === 'string'
    && clips[variant]?.structures.some(item => item.id === structure)) return { kind, ...target, structure };
  if (kind === 'physiology' && typeof lesson === 'string' && Object.hasOwn(LESSONS, lesson)
    && (!move || study.phases[phase].lessons?.some(link => link.id === lesson))) {
    return { kind, ...target, lesson: lesson as LessonId };
  }
  throw invalid;
}
