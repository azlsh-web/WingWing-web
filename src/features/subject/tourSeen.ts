// 사용법 안내를 이 브라우저에서 봤는지 (저장이 막힌 브라우저는 매번 뜬다)
const DONE_KEY = 'wingwing:tour-v1';

export function tourSeen(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markTourSeen() {
  try {
    localStorage.setItem(DONE_KEY, '1');
  } catch {
    // 저장이 막혀도 안내는 닫는다
  }
}
