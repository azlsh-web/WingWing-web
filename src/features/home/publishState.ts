/**
 * 과목 공개 상태 → 판에 보일 글 · 버튼 (2026-12-13). 예전엔 '공개 신청' 스위치 앞 점 색으로만 보여, 공개된 뒤에도 '공개 신청'이라 적혀 있었다.
 * 순서: 관리자가 내림(잠김) → 공개됨 → 신청 중 → 반려됨(마지막 검토가 거절) → 비공개
 */
import type { Subject } from '../../types/schema';

export type PublishState = 'locked' | 'on' | 'wait' | 'rejected' | 'off';

export function publishState(s: Pick<Subject, 'published' | 'publishLocked' | 'publishRequestedAt' | 'publishRejectedAt'>): PublishState {
  if (s.publishLocked) return 'locked';
  if (s.published) return 'on';
  if (s.publishRequestedAt) return 'wait';
  if (s.publishRejectedAt) return 'rejected';
  return 'off';
}

/** label = 상태 글, action = 버튼 글(없으면 버튼 없음), tip = 마우스를 올리면 */
export const PUBLISH_TEXT: Record<PublishState, { label: string; action?: string; tip: string }> = {
  off: { label: '비공개', action: '공개 신청', tip: '나만 봐요. 공개 신청을 관리자가 승인하면 아주대 친구들이 🔍 과목 찾기에서 담아 볼 수 있어요' },
  wait: { label: '신청 중', action: '신청 취소', tip: '관리자가 승인하면 공개돼요' },
  on: { label: '공개됨', action: '공개 내리기', tip: '아주대 친구들이 🔍 과목 찾기에서 담아 봐요. 내리면 다시 나만 보고, 다시 공개하려면 다시 신청해요' },
  rejected: { label: '반려됨', action: '다시 신청', tip: '관리자가 공개 신청을 받지 않았어요. 내용을 고친 뒤 다시 신청할 수 있어요' },
  locked: { label: '관리자가 내림', tip: '관리자가 공개를 내렸어요. 다시 신청할 수 없어요. 관리자에게 물어봐 주세요' },
};
