import type { Workbench } from './workbench';

export const MAKE_PARTS = ['개념', '설명', '문제'] as const;
export type MakePart = (typeof MAKE_PARTS)[number];
export const PART_FILES: Record<MakePart, string[]> = {
  개념: ['개념.md'],
  설명: ['설명_딱쌤.md', '설명_다정쌤.md', '설명_야야쌤.md'],
  문제: ['문제.md'],
};

export type LearningPlan = {
  /** 옛 범위 편집기(11-22)가 고른 장 — 12-08부터 읽지 않는다(장 범위는 사이트가 정함). 데이터만 남긴다 */
  chapters?: string[];
  /** 옛 편집기의 '수업 블록도 만들기' — 12-08부터 새 전사본은 늘 함께 만든다. 데이터만 남긴다 */
  includeLectures: boolean;
  /** 다음 생성에도 계속 반영할 과목별 학습 피드백 */
  feedback: string;
  /** 반영에 성공한 장만 요청을 지운다. 피드백 원문은 남긴다. */
  pending: Record<string, MakePart[]>;
};

export const defaultLearningPlan = (): LearningPlan => ({ includeLectures: false, feedback: '', pending: {} });

export function resultFiles(files: Record<string, string> = {}): Record<string, string> {
  return {
    ...files,
    '개념.md': files['개념.md'] ?? files['뼈대.md'] ?? '',
    ...Object.fromEntries(['딱쌤', '다정쌤', '야야쌤'].map((s) => [`설명_${s}.md`, files[`설명_${s}.md`] ?? files[`펫쌤_${s}.md`] ?? ''])),
  };
}

export function neededParts(wb: Workbench, chapter: string): MakePart[] {
  const files = resultFiles(wb.results[chapter]);
  return MAKE_PARTS.filter((p) => PART_FILES[p].some((f) => !files[f]?.trim()) || wb.learning?.pending[chapter]?.includes(p));
}

/** 만들 장 = 사이트가 정한다 (make: false인 장만 뺀다) */
export const selectedChapters = (wb: Workbench): string[] =>
  Object.keys(wb.processed.chapters).filter((c) => wb.processed.chapters[c]?.make !== false);
