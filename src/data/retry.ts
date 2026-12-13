import { ApiError } from '../services/api';

/** 과목 조회는 무거워서(몇 MB) 되풀이가 서버를 더 누른다: 시간 초과면 다시 하지 않고, 그 밖의 실패는 한 번만 (2026-12-14, 기본은 3번) */
export const retrySubject = (failures: number, error: unknown) => failures < 1 && !(error instanceof ApiError && error.timedOut);
