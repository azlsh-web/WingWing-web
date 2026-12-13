import { useCallback, useEffect, useMemo, useState } from 'react';
import { battleMemoryChanges, settledChanges, tidyBook, type FirstAnswer, type MemoryChange, type SeenAnswer } from './memory';
import { loadMemoryBook, saveConceptMemory } from './memoryStorage';
import { loadBattleProgress } from './storage';

/** 전투를 연 순간의 기준: 기억 기록, 시각, 그리고 이미 깬 개념 (기록 없이 깬 개념의 첫 점검을 가리는 데 쓴다) */
function readBase(examAt?: number) {
  const known = new Set(loadBattleProgress().clearedKeys.flatMap((key) => key.startsWith('node:') ? [key.slice(5)] : []));
  const at = Date.now();
  return { book: tidyBook(loadMemoryBook(), at, examAt), at, known };
}

const NO_SEEN: readonly SeenAnswer[] = [];

/**
 * 전투에서 개념마다 처음 고른 답을 기억 단계에 반영한다.
 * 전투를 연 순간의 기억을 기준으로 다시 계산해 덮어쓰므로, 답을 고를 때마다 불러도 한 전투는 한 번만 반영된다.
 * 틀리거나 힌트를 본 결과는 바로 남긴다. 맞힌 결과는 이번 판에서 그 개념의 칸을 모두 답한 뒤에 남긴다
 * (세 문제짜리 몹에서 첫 문제만 맞히고 나가도 단계가 오르지 않게).
 * 오답 노트(뗀 문제 · 방금 본 시각)는 칸이 남아 있어도 바로 남긴다.
 * roundNodeIds = 이번 판의 칸별 개념 id. seenAnswers = 재출제를 포함해 답한 모든 문제.
 */
export function useBattleMemory(firstAnswers: readonly FirstAnswer[], roundNodeIds: readonly string[], examAt?: number, seenAnswers: readonly SeenAnswer[] = NO_SEEN): { changes: MemoryChange[]; at: number; rebase: () => void } {
  const [base, setBase] = useState(() => readBase(examAt));
  const changes = useMemo(() => battleMemoryChanges(base.book, firstAnswers, base.at, examAt, base.known, seenAnswers), [base, firstAnswers, examAt, seenAnswers]);
  useEffect(() => {
    for (const change of settledChanges(changes, firstAnswers, roundNodeIds)) saveConceptMemory(change.nodeId, change.after);
  }, [changes, firstAnswers, roundNodeIds]);
  /** 다시 도전: 방금 판의 결과를 기준으로 새 판을 센다 */
  const rebase = useCallback(() => setBase(readBase(examAt)), [examAt]);
  return { changes, at: base.at, rebase };
}
