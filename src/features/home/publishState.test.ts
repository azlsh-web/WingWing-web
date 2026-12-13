import { describe, expect, it } from 'vitest';
import { PUBLISH_TEXT, publishState } from './publishState';

describe('공개 상태 글 (판의 공개 줄)', () => {
  it('잠김 → 공개됨 → 신청 중 → 반려됨 → 비공개 순으로 정한다', () => {
    expect(publishState({ publishLocked: true, published: false })).toBe('locked');
    expect(publishState({ published: true, publishRejectedAt: '2026-12-12T00:00:00Z' })).toBe('on');
    expect(publishState({ publishRequestedAt: '2026-12-13T00:00:00Z', publishRejectedAt: '2026-12-12T00:00:00Z' })).toBe('wait');
    expect(publishState({ publishRejectedAt: '2026-12-12T00:00:00Z' })).toBe('rejected');
    expect(publishState({})).toBe('off');
  });
  it('공개된 뒤엔 버튼이 "공개 신청"이 아니다 · 잠기면 버튼이 없다', () => {
    expect(PUBLISH_TEXT.on).toMatchObject({ label: '공개됨', action: '공개 내리기' });
    expect(PUBLISH_TEXT.wait.action).toBe('신청 취소');
    expect(PUBLISH_TEXT.rejected).toMatchObject({ label: '반려됨', action: '다시 신청' });
    expect(PUBLISH_TEXT.locked.action).toBeUndefined();
    // 화면 문구에 대시를 쓰지 않는다
    for (const t of Object.values(PUBLISH_TEXT)) expect(`${t.label}${t.action ?? ''}${t.tip}`).not.toMatch(/[—–]/);
  });
});
