import { describe, expect, it } from 'vitest';
import { groupConfirm } from './groupConfirm';

describe('그룹 묻는 창 글', () => {
  it('나가기와 지우기가 서로 다른 제목 · 버튼을 쓴다', () => {
    const leave = groupConfirm('leave', '생명과학 스터디');
    const del = groupConfirm('delete', '생명과학 스터디');
    expect(leave).toMatchObject({ title: '그룹에서 나갈까요?', action: '나가기' });
    expect(del).toMatchObject({ title: '그룹을 지울까요?', action: '지우기' });
    expect(leave.body).toContain('생명과학 스터디');
    expect(del.body).toContain('든 과목은 그대로');
  });
  it('화면 글에 대시를 쓰지 않는다', () => {
    for (const kind of ['leave', 'delete'] as const) {
      expect(Object.values(groupConfirm(kind, '그룹')).join(' ')).not.toMatch(/[—–]/);
    }
  });
});
