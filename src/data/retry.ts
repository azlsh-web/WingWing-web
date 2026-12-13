import { ApiError } from '../services/api';

/** 과목 조회는 무거워서(몇 MB) 되풀이가 서버를 더 누른다: 시간 초과면 다시 하지 않고, 그 밖의 실패는 한 번만 (2026-12-14, 기본은 3번) */
export const retrySubject = (failures: number, error: unknown) => failures < 1 && !(error instanceof ApiError && error.timedOut);

/**
 * 과목을 나눠 받다가 실패하면 예전처럼 getSnapshot으로 받아 계속한다 — 학생은 차이를 모른다.
 * 시간 초과만은 그대로 실패로 둔다: 서버가 바쁜 것이라 더 무거운 요청을 얹으면 더 늦어진다 (retrySubject와 같은 까닭)
 */
export async function orWhole<T>(light: Promise<T>, whole: () => Promise<T>): Promise<T> {
  try {
    return await light;
  } catch (e) {
    if (e instanceof ApiError && e.timedOut) throw e;
    return whole();
  }
}
