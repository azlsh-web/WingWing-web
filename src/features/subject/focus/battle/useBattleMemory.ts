import { useCallback, useEffect, useMemo, useState } from 'react';
import { battleMemoryChanges, type FirstAnswer, type MemoryChange } from './memory';
import { loadMemoryBook, saveConceptMemory } from './memoryStorage';

/**
 * 전투에서 개념마다 처음 고른 답을 기억 단계에 반영한다.
 * 전투를 연 순간의 기억을 기준으로 다시 계산해 덮어쓰므로, 답을 고를 때마다 불러도 한 전투는 한 번만 반영된다.
 * 중간에 나가도 그때까지 고른 답은 남는다.
 */
export function useBattleMemory(firstAnswers: readonly FirstAnswer[], examAt?: number): { changes: MemoryChange[]; at: number; rebase: () => void } {
  const [base, setBase] = useState(() => ({ book: loadMemoryBook(), at: Date.now() }));
  const changes = useMemo(() => battleMemoryChanges(base.book, firstAnswers, base.at, examAt), [base, firstAnswers, examAt]);
  useEffect(() => {
    for (const change of changes) saveConceptMemory(change.nodeId, change.after);
  }, [changes]);
  /** 다시 도전: 방금 판의 결과를 기준으로 새 판을 센다 */
  const rebase = useCallback(() => setBase({ book: loadMemoryBook(), at: Date.now() }), []);
  return { changes, at: base.at, rebase };
}
