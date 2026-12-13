import { describe, expect, it } from 'vitest';
import { ADMIN_PARTS, adminPublishLabel } from './adminParts';

describe('관리자 화면 모든 과목', () => {
  it('칸 이름이 내용과 같다 (비공개 과목도 보이니 공개 과목이 아니라 모든 과목)', () => {
    expect(ADMIN_PARTS.find((p) => p.key === 'subjects')?.label).toBe('모든 과목');
  });
  it('공개 상태를 점 색만이 아니라 글로도 보인다 (잠김 → 공개됨 → 신청 중 → 비공개 순으로 본다)', () => {
    const base = { published: false, publishLocked: false, publishRequestedAt: null };
    expect(adminPublishLabel(base)).toEqual({ cls: '', label: '비공개' });
    expect(adminPublishLabel({ ...base, publishRequestedAt: '2026-12-13T00:00:00Z' })).toEqual({ cls: 'wait', label: '신청 중' });
    expect(adminPublishLabel({ ...base, published: true, publishRequestedAt: '2026-12-13T00:00:00Z' })).toEqual({ cls: 'on', label: '공개됨' });
    expect(adminPublishLabel({ ...base, published: true, publishLocked: true })).toEqual({ cls: 'locked', label: '내려서 잠김' });
  });
});
