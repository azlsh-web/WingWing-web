import { track } from '../../../analytics';
import { useData, usePatchSnapshot } from '../../../data/DataProvider';
import type { Id, Quiz, QuizAttempt } from '../../../types/schema';
import { useToast } from '../../../ui';
import { playSfx } from '../sound/audio';

/** 선택은 바로 표시하고 저장에 실패하면 다시 고를 수 있게 한다. */
export function useSaveQuizAttempt() {
  const port = useData();
  const patchSnap = usePatchSnapshot();
  const toast = useToast();
  return async (quiz: Quiz, solveId: Id, selectedChoice: number | null, isCorrect: boolean, peeked: boolean,
    onChange: (id: Id, row: QuizAttempt | null) => void) => {
    const input = { quizId: quiz.id, solveId, selectedChoice, isCorrect, peeked, contentHash: quiz.contentHash };
    const temp: QuizAttempt = { ...input, id: 'tmp-' + crypto.randomUUID(), userId: '', at: new Date().toISOString() };
    onChange(temp.id, temp);
    playSfx(isCorrect ? 'correct' : 'wrong');
    try {
      const row = await port.addAttempt(input);
      onChange(temp.id, row);
      patchSnap.addAttempt(quiz.subjectId, row);
      // 저장에 성공한 풀이만 센다. 문제 유형 · 맞았는지 · 답을 미리 봤는지만 — 어떤 문제인지 · 고른 답은 보내지 않는다
      track('quiz_solved', { format: quiz.format, correct: isCorrect, peeked, mode: 'workbook' });
    } catch {
      onChange(temp.id, null);
      toast('저장하지 못했어요. 선지를 다시 골라 주세요.', 'error');
    }
  };
}
