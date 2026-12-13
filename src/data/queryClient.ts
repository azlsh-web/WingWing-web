import { QueryClient } from '@tanstack/react-query';

/**
 * 받은 데이터를 이만큼은 새것으로 본다. 30초였을 때 창을 오갈 때마다 과목 전체(약 480kB)를 다시 받아 느렸다(2026-11-23).
 * 내 기록은 누를 때 캐시를 바로 고치고(usePatchSnapshot·useMarks·useNotes), 과목 전체는 5분 안에 따라온다.
 */
export const STALE_MS = 5 * 60_000;

/**
 * 다른 사람이 바꾸는 작은 목록은 짧게 보고, 창으로 돌아오면 다시 받는다 (2026-12-13):
 * 과목 목록 · 홈 달력(subjects 아래) · 그룹 · 함께 만드는 사람 · 🔍 공개 과목 · 공개 신청 · 관리자의 모든 과목.
 * 공개 승인 · 반려 · 그룹 변경이 다른 계정 화면에 최대 5분 늦게 보였다. 과목 전체(스냅숏)와 내 기록은 STALE_MS 그대로.
 */
export const SHARED_STALE_MS = 20_000;
export const SHARED_KEYS = [['subjects'], ['groups'], ['members'], ['public-subjects'], ['publish-requests'], ['all-subjects']] as const;

export function makeQueryClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: STALE_MS } } });
  // 키 앞부분이 같으면 적용된다 — ['subjects']는 ['subjects', 'calendars']도
  for (const queryKey of SHARED_KEYS) client.setQueryDefaults(queryKey, { staleTime: SHARED_STALE_MS, refetchOnWindowFocus: true });
  return client;
}
