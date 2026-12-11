/**
 * 로그인 안 한 사람이 홈 주소로 왔을 때 무엇을 보여 줄지 (2026-12-11).
 * - wait: 로그인 확인 중 (스켈레톤)
 * - app: 로그인한 사람의 화면
 * - guest: 샘플 과목 둘러보기 — 로그인 화면으로 보내지 않는다
 * - login: 세션은 있는데 확인에 실패한 사람(서버가 잠듦 · 계정 문제). 로그인 화면이 이유를 보여 준다 — 샘플을 보여 주면 내 과목이 사라진 줄 안다
 */
export type Entry = 'wait' | 'app' | 'guest' | 'login';

export function entryFor({ loading, signedIn, authError }: { loading: boolean; signedIn: boolean; authError: string }): Entry {
  if (loading) return 'wait';
  if (signedIn) return 'app';
  return authError ? 'login' : 'guest';
}
