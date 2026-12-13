import { describe, expect, it } from 'vitest';
import { SHARED_STALE_MS, STALE_MS, makeQueryClient } from './queryClient';

describe('캐시 신선도 (다른 계정이 바꾼 것이 늦게 보이지 않게)', () => {
  const client = makeQueryClient();
  const of = (key: readonly unknown[]) => client.defaultQueryOptions({ queryKey: key });

  it('과목 목록 · 홈 달력 · 그룹 · 함께 만드는 사람 · 공개 과목 · 공개 신청은 20초 + 창으로 돌아오면 다시', () => {
    for (const key of [['subjects'], ['subjects', 'calendars'], ['groups'], ['members', 's1'], ['public-subjects'], ['publish-requests'], ['all-subjects']]) {
      expect(of(key)).toMatchObject({ staleTime: SHARED_STALE_MS, refetchOnWindowFocus: true });
    }
    expect(SHARED_STALE_MS).toBeGreaterThanOrEqual(15_000);
    expect(SHARED_STALE_MS).toBeLessThanOrEqual(30_000);
  });

  it('과목 전체(스냅숏) · 내 기록은 5분 그대로', () => {
    for (const key of [['snapshot', 's1'], ['marks', 's1'], ['notes', 's1'], ['billing']]) expect(of(key).staleTime).toBe(STALE_MS);
  });
});
