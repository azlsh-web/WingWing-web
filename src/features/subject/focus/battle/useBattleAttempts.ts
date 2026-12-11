import { useEffect, useRef } from 'react';
import { track } from '../../../../analytics';
import { useData, usePatchSnapshot } from '../../../../data/DataProvider';
import { useToast } from '../../../../ui';
import type { BattleFeedback } from './useBattleEngine';

type Solve = { id: string; peeked: boolean; saving: Promise<void> };

export function useBattleAttempts(feedback: BattleFeedback | null) {
  const port = useData();
  const { addAttempt } = usePatchSnapshot();
  const toast = useToast();
  const reported = useRef<BattleFeedback | null>(null);
  const solves = useRef(new Map<string, Solve>());

  useEffect(() => {
    const quiz = feedback?.question.studyQuiz;
    if (!feedback || !quiz || reported.current === feedback) return;
    reported.current = feedback;
    let solve = solves.current.get(quiz.id);
    if (!solve) {
      solve = { id: crypto.randomUUID(), peeked: false, saving: Promise.resolve() };
      solves.current.set(quiz.id, solve);
    }
    if (feedback.zone === 0) {
      solve.peeked = true;
      return;
    }
    const pickedO = feedback.zone > 0;
    const input = {
      quizId: quiz.id,
      solveId: solve.id,
      selectedChoice: pickedO ? 0 : 1,
      isCorrect: feedback.question.answer === pickedO,
      peeked: solve.peeked,
      contentHash: quiz.contentHash,
    };
    // 한 문제를 여러 번 골라도 먼저 누른 답을 먼저 저장해야 첫 풀이 결과가 맞는다.
    solve.saving = solve.saving.then(async () => {
      const row = await port.addAttempt(input);
      addAttempt(quiz.subjectId, row);
      // 문제집 풀이와 같은 이름으로 센다 (어디서 풀었는지만 다르다)
      track('quiz_solved', { format: 'ox', correct: input.isCorrect, peeked: input.peeked, mode: 'battle' });
    }).catch(() => toast('이 답을 학습 기록에 저장하지 못했어요.', 'error'));
  }, [feedback, port, addAttempt, toast]);

  return () => solves.current.clear();
}
