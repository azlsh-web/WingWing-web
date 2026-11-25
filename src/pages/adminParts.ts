/** 개발자 화면의 칸 — ⚙️ 개발자 모드 버튼과 #/admin?part=<key>가 같은 목록을 쓴다 */
export const ADMIN_PARTS = [
  { key: 'magic', label: '🪄 마술봉' },
  { key: 'requests', label: '🪄 만들기 신청' },
  { key: 'reports', label: '🚩 신고된 문제' },
  { key: 'subjects', label: '과목 공개' },
  { key: 'users', label: '사용자' },
] as const;
export type AdminPart = (typeof ADMIN_PARTS)[number]['key'];
