/** 접속 현황 목록 묶기 (Presence.tsx) — 화면 없는 계산이라 따로 둔다(테스트 · 빠른 새로고침) */
import type { PresencePerson } from '../types/schema';

export const PRESENCE_KEY = ['presence'] as const;

/** 과목별로 묶는다: 사람이 많은 과목부터, 과목 밖(홈 · 못 보는 과목)은 맨 뒤 */
export function groupPresence(people: PresencePerson[]): { subject: string | null; people: PresencePerson[] }[] {
  const by = new Map<string | null, PresencePerson[]>();
  for (const p of people) by.set(p.subject, [...(by.get(p.subject) ?? []), p]);
  return [...by].map(([subject, list]) => ({ subject, people: list }))
    .sort((a, b) => (a.subject === null ? 1 : 0) - (b.subject === null ? 1 : 0) || b.people.length - a.people.length);
}
