import type { ExamType } from '../../types/schema';

export const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
export const EXAM_TYPE_LABEL: Record<ExamType, string> = { 'open-book': '오픈북', 'closed-book': '클로즈북', undecided: '방식 미정' };
