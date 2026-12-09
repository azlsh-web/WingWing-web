// 과목 만들기 워크플로 (docs/WORKFLOW.md): 결과 형식 읽기 → 검사 → 반영 계획
export * from './format';
export * from './check';
export * from './plan';
export * from './merge';
export * from './mine';
export * from './game';

import { checkResult, type WfConfig, type WfParsed, type WfReport } from './check';
import { EMPHASIS_FILE, PET_FILES, parseQuizzes, parseSkeleton, parseSupplements } from './format';
import { PET_VOICES, type PetVoice } from '../../types/schema';

/**
 * 결과 파일(없는 파일은 빈 글)을 한 번에 읽고 검사한다.
 * pets = 쌤마다 펫쌤_<쌤>.md (브릿지·설명), emphasis = 강조.md (세 쌤 공통), supplements = 옛 펫쌤.md(목소리 없음)
 */
export function readResult(files: { skeleton: string; supplements?: string; pets?: Partial<Record<PetVoice, string>>; emphasis?: string; quizzes?: string }, cfg: WfConfig): { parsed: WfParsed; report: WfReport } {
  const s = parseSkeleton(files.skeleton);
  const p = parseSupplements(files.supplements ?? '');
  const more = [
    ...PET_VOICES.map((v) => ({ v, r: parseSupplements(files.pets?.[v] ?? '', PET_FILES[v]) })),
    { v: undefined, r: parseSupplements(files.emphasis ?? '', EMPHASIS_FILE) },
  ];
  for (const { v, r } of more) {
    if (v) for (const x of r.supplements) x.voice = v;
    p.supplements.push(...r.supplements);
    p.problems.push(...r.problems);
  }
  const q = parseQuizzes(files.quizzes ?? '');
  const parsed: WfParsed = { chapters: s.chapters, supplements: p.supplements, quizzes: q.quizzes, problems: [...s.problems, ...p.problems, ...q.problems] };
  return { parsed, report: checkResult(parsed, cfg) };
}
