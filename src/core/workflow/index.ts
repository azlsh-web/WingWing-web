// 과목 만들기 워크플로 (docs/WORKFLOW.md): 결과 형식 읽기 → 검사 → 반영 계획
export * from './format';
export * from './check';
export * from './plan';
export * from './mine';

import { checkResult, type WfConfig, type WfParsed, type WfReport } from './check';
import { parseQuizzes, parseSkeleton, parseSupplements } from './format';

/** 결과 파일 셋(없는 파일은 빈 글)을 한 번에 읽고 검사한다 */
/** supplementsHype = 🔥 도파민 펫쌤(펫쌤_도파민.md). 같은 형식, 강조는 교과서 쪽에만 둔다 */
export function readResult(files: { skeleton: string; supplements?: string; supplementsHype?: string; quizzes?: string }, cfg: WfConfig): { parsed: WfParsed; report: WfReport } {
  const s = parseSkeleton(files.skeleton);
  const p = parseSupplements(files.supplements ?? '');
  const h = parseSupplements(files.supplementsHype ?? '', '펫쌤_도파민.md');
  for (const x of h.supplements) x.voice = 'hype';
  p.supplements.push(...h.supplements);
  p.problems.push(...h.problems);
  const q = parseQuizzes(files.quizzes ?? '');
  const parsed: WfParsed = { chapters: s.chapters, supplements: p.supplements, quizzes: q.quizzes, problems: [...s.problems, ...p.problems, ...q.problems] };
  return { parsed, report: checkResult(parsed, cfg) };
}
