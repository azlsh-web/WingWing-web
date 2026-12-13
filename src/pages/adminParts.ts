/** 관리자 화면의 칸 — #/admin?part=<key>면 그 칸 하나만. 🪄 · 펜툴은 과목 주인 판으로, '🪄 만들기 신청'은 '공개 신청'(승인 · 거절)으로 (2026-12-08) */
export const ADMIN_PARTS = [
  { key: 'requests', label: '공개 신청' },
  { key: 'subjects', label: '모든 과목' },
  { key: 'reports', label: '🚩 신고된 문제' },
  { key: 'users', label: '사용자' },
] as const;
export type AdminPart = (typeof ADMIN_PARTS)[number]['key'];

/** 관리자 화면 '모든 과목'의 공개 상태 글 (점 색 cls와 함께) — 과목 판의 상태 글과 같은 말 (2026-12-13) */
export function adminPublishLabel(s: { published: boolean; publishLocked: boolean; publishRequestedAt: string | null }): { cls: '' | 'on' | 'wait' | 'locked'; label: string } {
  if (s.publishLocked) return { cls: 'locked', label: '내려서 잠김' };
  if (s.published) return { cls: 'on', label: '공개됨' };
  if (s.publishRequestedAt) return { cls: 'wait', label: '신청 중' };
  return { cls: '', label: '비공개' };
}
