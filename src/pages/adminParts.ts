/** 관리자 화면의 칸 — #/admin?part=<key>면 그 칸 하나만. 🪄 · 펜툴은 과목 주인 판으로, '🪄 만들기 신청'은 '공개 신청'(승인 · 거절)으로 (2026-12-08) */
export const ADMIN_PARTS = [
  { key: 'requests', label: '공개 신청' },
  { key: 'subjects', label: '공개 과목' },
  { key: 'reports', label: '🚩 신고된 문제' },
  { key: 'users', label: '사용자' },
] as const;
export type AdminPart = (typeof ADMIN_PARTS)[number]['key'];
