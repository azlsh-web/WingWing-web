import { describe, expect, it } from 'vitest';
import { groupPresence } from './presenceGroups';

const p = (nickname: string, subject: string | null, me = false) => ({ nickname, subject, unit: null, me });

describe('접속 현황 묶기', () => {
  it('과목별로 묶고 사람이 많은 과목부터, 과목 밖(홈 · 못 보는 과목)은 맨 뒤', () => {
    const groups = groupPresence([p('나', null, true), p('가', '오픈소스'), p('나나', '생명과학 NEW'), p('다', '생명과학 NEW')]);
    expect(groups.map((g) => [g.subject, g.people.map((x) => x.nickname)])).toEqual([
      ['생명과학 NEW', ['나나', '다']],
      ['오픈소스', ['가']],
      [null, ['나']],
    ]);
  });
  it('아무도 없으면 빈 목록', () => {
    expect(groupPresence([])).toEqual([]);
  });
});
