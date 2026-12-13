import { useState, useSyncExternalStore } from 'react';
import { localDate, quizTally, type QuizTally } from '../../core';
import { useHomeStats } from '../../data/DataProvider';
import { DEFAULT_VOICE, type HomeStats, type HomeUnit, type Id, type PetVoice } from '../../types/schema';
import { loadLastSubject, loadLastUnits, loadPet, pickContinue, subscribePet, summarize, type HomeSummary } from './today';

/** 이름을 받을 단원 수 (서버 한도와 같다 — 과목마다 하나씩 기억한다) */
const MAX_UNITS = 40;

type Numbers = {
  /** 홈 요약을 받는 중 */
  pending: boolean;
  /** 보고 있는 학기 과목들의 요약. 못 받았으면 null */
  summary: HomeSummary | null;
  /** 맨 위 카드에 올릴 과목과 지난 단원 */
  resume: { subjectId: Id; unitId?: Id } | null;
  resumeUnit?: HomeUnit;
  resumeTally?: QuizTally;
  pet: PetVoice;
};

// 같은 재료면 다시 세지 않는다: 홈은 30초마다 다시 그려지는데(수업 중 빨간 점) 풀이 줄은 그대로다
let cache: { data: HomeStats; key: string; summary: HomeSummary } | null = null;
function summaryOf(data: HomeStats, termIds: Id[], now: Date): HomeSummary {
  const key = `${localDate(now)} ${termIds.join(' ')}`;
  if (cache?.data === data && cache.key === key) return cache.summary;
  const ids = new Set(termIds);
  const summary = summarize(data.subjects.filter((x) => ids.has(x.subjectId)), now);
  cache = { data, key, summary };
  return summary;
}

/**
 * 홈의 숫자: 얼마나 했는지(홈 요약 = 내 풀이 줄에서 센다)와 어디서 이어 갈지.
 * 지난번 보던 단원은 과목 화면이 이 브라우저에 기억해 둔 것 — 이름만 홈 요약과 같이 받는다.
 * termIds = 보고 있는 학기의 과목 — 숫자도 맨 위 카드 후보도 이 과목들만 (빈 학기에 다른 학기 과목을 올리지 않는다, 2026-12-13).
 * 펫쌤 그림은 ⚙에서 바꾸면 바로 다시 읽는다(subscribePet).
 */
export function useHomeNumbers(termIds: Id[], now: Date): Numbers {
  const [lastUnits] = useState(loadLastUnits);
  const [lastSubject] = useState(loadLastSubject);
  const pet = useSyncExternalStore(subscribePet, loadPet, () => DEFAULT_VOICE);
  const [unitIds] = useState(() => [...new Set(lastUnits.values())].sort().slice(0, MAX_UNITS));
  const { data, isPending } = useHomeStats(unitIds);
  const summary = data ? summaryOf(data, termIds, now) : null;
  const resume = pickContinue(termIds, lastUnits, lastSubject, data);
  const one = data?.subjects.find((x) => x.subjectId === resume?.subjectId);
  return {
    pending: isPending,
    summary,
    resume,
    resumeUnit: data?.units.find((u) => u.id === resume?.unitId && u.subjectId === resume?.subjectId),
    // 보고 있는 학기 과목이면 이미 센 값을 쓴다
    resumeTally: one ? (summary?.tallies.get(one.subjectId) ?? quizTally(one.quizzes, one.attempts)) : undefined,
    pet,
  };
}
