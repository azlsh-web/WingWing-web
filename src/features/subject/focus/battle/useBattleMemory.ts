import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { recordDaily, type DailyEvent } from './dailyLog';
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
 * 단계가 남을 때 하루 기록(오늘 새로 만난 개념 · 복습한 개념 · 오답 노트에서 뗀 문제)에도 적는다.
 */
export function useBattleMemory(firstAnswers: readonly FirstAnswer[], roundNodeIds: readonly string[], examAt?: number, seenAnswers: readonly SeenAnswer[] = NO_SEEN): { changes: MemoryChange[]; at: number; rebase: () => void } {
  const [base, setBase] = useState(() => readBase(examAt));
  const changes = useMemo(() => battleMemoryChanges(base.book, firstAnswers, base.at, examAt, base.known, seenAnswers), [base, firstAnswers, examAt, seenAnswers]);
  // 이 전투에서 이미 하루 기록에 센 '뗀 문제' (답을 고를 때마다 다시 계산해도 한 번만 세게)
  const countedNotes = useRef(new Set<string>());
  useEffect(() => {
    const events: DailyEvent[] = [];
    for (const change of settledChanges(changes, firstAnswers, roundNodeIds)) {
      saveConceptMemory(change.nodeId, change.after);
      // 단계까지 남은 변화만 '만났다 · 복습했다'로 센다 (오답 노트만 먼저 남긴 변화는 아직 아니다)
      if (change.after.lastAt !== change.before?.lastAt) {
        events.push({ kind: !change.before && !base.known.has(change.nodeId) ? 'met' : 'reviewed', nodeId: change.nodeId });
      }
      // 맞혀서 뗀 문제만 센다 (노트가 넘쳐서 밀려난 문제는 뗀 게 아니다)
      const lifted = (change.before?.missed ?? []).filter((id) => !change.after.missed.includes(id)
        && firstAnswers.some((answer) => answer.nodeId === change.nodeId && answer.questionId === id && (answer.outcome === 'sure-right' || answer.outcome === 'unsure-right'))
        && !countedNotes.current.has(`${change.nodeId}:${id}`));
      for (const id of lifted) countedNotes.current.add(`${change.nodeId}:${id}`);
      if (lifted.length) events.push({ kind: 'note-cleared', count: lifted.length });
    }
    if (events.length) recordDaily(events, Date.now());
  }, [changes, firstAnswers, roundNodeIds, base]);
  /** 다시 도전: 방금 판의 결과를 기준으로 새 판을 센다 */
  const rebase = useCallback(() => { countedNotes.current = new Set(); setBase(readBase(examAt)); }, [examAt]);
  return { changes, at: base.at, rebase };
}
