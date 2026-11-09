import type { Exam, ExamType } from '../../types/schema';

/**
 * 풀이 레이아웃의 기준 시험: 아직 안 본 시험 중 가장 가까운 것 → 날짜 미정 시험 → 가장 최근에 본 시험.
 * 등록 순서가 아니라 날짜로 고른다(중간이 끝나면 기말 방식으로 바뀌어야 한다).
 */
export function currentExam(exams: Exam[], now: number = Date.now()): Exam | undefined {
  const at = (e: Exam) => (e.date ? Date.parse(e.date) : NaN);
  const upcoming = exams.filter((e) => at(e) >= now).sort((a, b) => at(a) - at(b));
  if (upcoming[0]) return upcoming[0];
  const undated = exams.find((e) => Number.isNaN(at(e)));
  if (undated) return undated;
  return [...exams].sort((a, b) => at(b) - at(a))[0];
}

export const EXAM_TYPE_LABEL: Record<ExamType, string> = { 'open-book': '오픈북', 'closed-book': '클로즈북', undecided: '방식 미정' };
