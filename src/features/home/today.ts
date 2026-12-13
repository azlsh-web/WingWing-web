/**
 * 홈 맨 위 "이어서 공부하기 · 최근 7일"의 셈과 이 브라우저 기억 (2026-12-11).
 * 저장하는 값은 없다 — 풀이 기록(홈 요약)과 과목 화면이 이미 기억해 둔 "지난번 보던 단원"으로 그린다.
 */
import { activityByDay, quizTally, studyStreak, type DayActivity, type QuizTally } from '../../core';
import { DEFAULT_VOICE, isPetVoice, type HomeStats, type HomeSubjectStats, type Id, type PetVoice } from '../../types/schema';

// 과목 화면(features/subject)이 쓰는 키 그대로 읽는다 — feature끼리 import하지 않아 글자로 맞춘다. 키가 바뀌면 이어서 카드가 "공부 시작하기"로만 보인다
const LAST_UNIT = 'wingwing.lastUnit.';
const VOICE_KEY = 'wingwing:pet-voice';
/** 홈에서 마지막으로 연 과목 — 어느 과목의 지난 단원을 맨 위에 올릴지 고를 때만 쓴다 */
const LAST_SUBJECT = 'wingwing.home.lastSubject';

/** 과목 id → 지난번 보던 단원 id (이 브라우저에 기억된 것 전부) */
export function loadLastUnits(): Map<Id, Id> {
  const out = new Map<Id, Id>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(LAST_UNIT)) continue;
      const unit = localStorage.getItem(key);
      if (unit) out.set(key.slice(LAST_UNIT.length), unit);
    }
  } catch { /* 저장소가 막혀 있으면 기억이 없는 것과 같다 */ }
  return out;
}
export function loadLastSubject(): Id | null {
  try { return localStorage.getItem(LAST_SUBJECT); } catch { return null; }
}
export function saveLastSubject(id: Id) {
  try { localStorage.setItem(LAST_SUBJECT, id); } catch { /* 기억 못 해도 과목은 열린다 */ }
}

/** 고른 펫쌤 (과목 안 ⚙에서 고른 값). 그림은 public/pets */
export function loadPet(): PetVoice {
  try {
    const v = localStorage.getItem(VOICE_KEY);
    return isPetVoice(v) ? v : DEFAULT_VOICE;
  } catch { return DEFAULT_VOICE; }
}
/**
 * 펫쌤이 바뀌면 다시 읽게 알려 준다: 같은 탭의 ⚙에서 바꾸면 과목 화면(saveVoice)이 이 이름의 알림을 보내고,
 * 다른 탭에서 바꾸면 storage 알림이 온다. 전에는 홈이 처음 한 번만 읽어서 ⚙에서 바꿔도 그림이 그대로였다 (2026-12-13)
 */
const VOICE_EVENT = 'wingwing:pet-voice';
export function subscribePet(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === VOICE_KEY) onChange(); };
  window.addEventListener(VOICE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => { window.removeEventListener(VOICE_EVENT, onChange); window.removeEventListener('storage', onStorage); };
}
export const PET_IMG: Record<PetVoice, string> = { ttak: '/pets/ttak.svg', dajeong: '/pets/dajeong.svg', yaya: '/pets/yaya.svg' };

const lastSolvedAt = (s: HomeSubjectStats) => s.attempts.reduce((max, a) => Math.max(max, Date.parse(a.at) || 0), 0);

/**
 * 맨 위에 올릴 과목: 홈에서 마지막으로 연 과목 → 가장 최근에 문제를 푼 과목 → 지난 단원이 기억된 첫 과목 → 첫 과목.
 * subjectIds = 보고 있는 학기의 과목(보여 줄 순서). 다른 학기 과목은 넣지 않는다.
 */
export function pickContinue(subjectIds: Id[], lastUnits: ReadonlyMap<Id, Id>, lastSubject: Id | null, stats?: HomeStats): { subjectId: Id; unitId?: Id } | null {
  if (!subjectIds.length) return null;
  const withUnit = (subjectId: Id) => ({ subjectId, ...(lastUnits.has(subjectId) ? { unitId: lastUnits.get(subjectId)! } : {}) });
  if (lastSubject && subjectIds.includes(lastSubject)) return withUnit(lastSubject);
  const solved = (stats?.subjects ?? [])
    .filter((s) => subjectIds.includes(s.subjectId) && s.attempts.length)
    .sort((a, b) => lastSolvedAt(b) - lastSolvedAt(a))[0];
  if (solved) return withUnit(solved.subjectId);
  return withUnit(subjectIds.find((id) => lastUnits.has(id)) ?? subjectIds[0]!);
}

export type HomeSummary = {
  /** 과목마다 지금 쓰는 문제 중 맞은 · 틀린 수 */
  tallies: Map<Id, QuizTally>;
  /** 최근 7일 날짜별 풀이 (오래된 날이 먼저, 마지막이 오늘) */
  week: DayActivity[];
  /**
   * 최근 7일에 푼 문제 수 · 그중 맞힌 수 — 위 막대(week)를 더한 값이다.
   * 전에는 지금까지 전부를 세어서 막대는 비었는데 아래는 "푼 문제 10 · 정답률 80%"로 보였다 (2026-12-13)
   */
  solved: number;
  right: number;
  /** 연속으로 공부한 날 */
  streak: number;
  /** 풀이 기록이 한 줄이라도 있나 (7일보다 오래된 것까지) */
  any: boolean;
};

/** 과목들의 홈 요약을 한데 센다 (과목 화면과 같은 src/core 함수로) */
export function summarize(subjects: HomeSubjectStats[], now: Date): HomeSummary {
  const tallies = new Map(subjects.map((s) => [s.subjectId, quizTally(s.quizzes, s.attempts)]));
  const attempts = subjects.flatMap((s) => s.attempts);
  const week = activityByDay(attempts, 7, now);
  const solved = week.reduce((n, d) => n + d.solved, 0);
  const right = week.reduce((n, d) => n + d.correct, 0);
  return { tallies, week, solved, right, streak: studyStreak(attempts, now), any: attempts.length > 0 };
}

/** 펫쌤 한마디 — 버튼 · 막대에 이미 있는 숫자는 되풀이하지 않는다 */
export function petLine(tally: QuizTally | undefined, hasUnit: boolean): string {
  if (tally && tally.wrong > 0) return '틀린 문제부터 다시 풀어 볼까요?';
  if (tally && tally.total > 0 && tally.right === tally.total) return '문제를 다 맞혔어요. 개념을 한 번 더 훑어봐요.';
  if (tally && tally.right > 0) return '지난번 보던 곳이에요. 이어서 가 봐요.';
  return hasUnit ? '지난번 보던 곳이에요. 읽고 나서 문제도 풀어 봐요.' : '여기부터 시작해 봐요.';
}
