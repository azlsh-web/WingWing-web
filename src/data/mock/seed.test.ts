import { describe, expect, it } from 'vitest';
import { activityByDay } from '../../core';
import { createMockPort, memoryStore } from './mockPort';
import { createSeed, SEED_SUBJECT_ID } from './seed';

const times = (rows: { at: string }[]) => rows.map((a) => Date.parse(a.at));

describe('샘플 풀이 기록 날짜 (로그인 전 둘러보기)', () => {
  it('기본은 고정 날짜 그대로 (테스트가 기댄다)', () => {
    expect(times(createSeed().attempts)).toEqual(times(createSeed().attempts));
    expect(Math.max(...times(createSeed().attempts))).toBeLessThan(Date.parse('2026-11-10T00:00:00+09:00'));
  });

  it('recentTo를 주면 하루 단위로 통째 옮긴다: 마지막 풀이는 그 시각 전, 날 간격은 그대로', () => {
    const to = new Date('2026-12-13T09:30:00+09:00');
    const fixed = times(createSeed().attempts);
    const moved = times(createSeed({ recentTo: to }).attempts);
    const shift = moved[0]! - fixed[0]!;
    expect(shift % 86_400_000).toBe(0);
    expect(moved.map((t, i) => t - fixed[i]!)).toEqual(fixed.map(() => shift));
    const last = Math.max(...moved);
    expect(last).toBeLessThan(to.getTime());
    expect(to.getTime() - last).toBeLessThan(86_400_000 + 3_600_000);
  });

  it('둘러보기 목업은 최근 7일 막대에 풀이가 보인다', async () => {
    const now = new Date('2026-12-13T09:30:00+09:00');
    const port = createMockPort({ store: memoryStore(), now: () => now.toISOString(), recentAttempts: true });
    const home = (await port.getHomeStats([])).subjects.find((s) => s.subjectId === SEED_SUBJECT_ID)!;
    const week = activityByDay(home.attempts, 7, now);
    expect(week.reduce((n, d) => n + d.solved, 0)).toBeGreaterThan(0);
  });
});
