import { describe, expect, it } from 'vitest';
import { diffLines, foldSame, type DiffRow, type LineDiff } from './lineDiff';

/** 보기 쉽게: 같은 줄은 ' ', 더한 줄은 '+', 뺀 줄은 '-' */
const show = (d: LineDiff[]) => d.map((l) => `${l.kind === 'same' ? ' ' : l.kind === 'add' ? '+' : '-'}${l.text}`);

describe('줄 단위 차이', () => {
  it('같은 글이면 모두 같은 줄', () => {
    expect(show(diffLines('가\n나', '가\n나'))).toEqual([' 가', ' 나']);
  });

  it('가운데 줄을 바꾸면 뺀 줄 다음에 더한 줄', () => {
    expect(show(diffLines('가\n나\n다', '가\n너\n다'))).toEqual([' 가', '-나', '+너', ' 다']);
  });

  it('더하기만 · 빼기만', () => {
    expect(show(diffLines('가\n다', '가\n나\n다'))).toEqual([' 가', '+나', ' 다']);
    expect(show(diffLines('가\n나\n다', '가\n다'))).toEqual([' 가', '-나', ' 다']);
  });

  it('빈 글은 줄이 없다 — 처음 쓴 글은 모두 더한 줄, 다 지운 글은 모두 뺀 줄', () => {
    expect(diffLines('', '')).toEqual([]);
    expect(show(diffLines('', '가\n나'))).toEqual(['+가', '+나']);
    expect(show(diffLines('가\n나', ''))).toEqual(['-가', '-나']);
  });

  it('떨어진 여러 곳이 바뀌어도 공통 줄은 그대로 맞춘다', () => {
    const before = ['# 세포막', '- 인지질 이중층', '- 단백질', '- 콜레스테롤', '끝'].join('\n');
    const after = ['# 세포막!', '- 인지질 이중층', '- 콜레스테롤', '- 탄수화물', '끝'].join('\n');
    expect(show(diffLines(before, after))).toEqual(['-# 세포막', '+# 세포막!', ' - 인지질 이중층', '-- 단백질', ' - 콜레스테롤', '+- 탄수화물', ' 끝']);
  });

  it('윈도 줄바꿈(\\r\\n)도 같은 줄로 본다', () => {
    expect(show(diffLines('가\r\n나', '가\n나'))).toEqual([' 가', ' 나']);
  });

  it('차이를 따라 before를 고치면 after가 된다', () => {
    const before = 'a\nb\nc\nd\ne\nf\ng';
    const after = 'x\nb\nd\ny\ne\ng\nz';
    const d = diffLines(before, after);
    expect(d.filter((l) => l.kind !== 'add').map((l) => l.text).join('\n')).toBe(before);
    expect(d.filter((l) => l.kind !== 'del').map((l) => l.text).join('\n')).toBe(after);
    // 공통 줄(b · d · e · g)은 하나도 빠지지 않는다
    expect(d.filter((l) => l.kind === 'same').map((l) => l.text)).toEqual(['b', 'd', 'e', 'g']);
  });

  it('아주 긴 글은 가운데를 통째로 뺀 줄 → 더한 줄로 (멈추지 않게)', () => {
    const a = Array.from({ length: 3000 }, (_, i) => `a${i}`);
    const b = Array.from({ length: 3000 }, (_, i) => `b${i}`);
    const d = diffLines(['머리', ...a, '꼬리'].join('\n'), ['머리', ...b, '꼬리'].join('\n'));
    expect(d).toHaveLength(6002);
    expect(d[0]).toEqual({ kind: 'same', text: '머리' });
    expect(d[1]).toEqual({ kind: 'del', text: 'a0' });
    expect(d[3001]).toEqual({ kind: 'add', text: 'b0' });
    expect(d.at(-1)).toEqual({ kind: 'same', text: '꼬리' });
  });
});

describe('같은 줄 접기', () => {
  const rows = (d: DiffRow[]) => d.map((r) => (r.kind === 'skip' ? `…${r.count}` : `${r.kind === 'same' ? ' ' : r.kind === 'add' ? '+' : '-'}${r.text}`));
  const lines = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `줄${i + from}`);

  it('바뀐 줄 앞뒤 두 줄만 남기고 먼 같은 줄은 개수로', () => {
    const before = lines(10).join('\n');
    const after = lines(10).map((l) => (l === '줄5' ? '줄5!' : l)).join('\n');
    expect(rows(foldSame(diffLines(before, after)))).toEqual(['…2', ' 줄3', ' 줄4', '-줄5', '+줄5!', ' 줄6', ' 줄7', '…3']);
  });

  it('접을 줄이 한 줄뿐이면 그대로 둔다', () => {
    const before = lines(4).join('\n');
    const after = ['줄1', '줄2', '줄3', '줄4!'].join('\n');
    expect(rows(foldSame(diffLines(before, after)))).toEqual([' 줄1', ' 줄2', ' 줄3', '-줄4', '+줄4!']);
  });

  it('떨어진 두 곳은 사이만 접는다', () => {
    const before = lines(12).join('\n');
    const after = lines(12).map((l) => (l === '줄1' ? '첫' : l === '줄12' ? '끝' : l)).join('\n');
    expect(rows(foldSame(diffLines(before, after), 1))).toEqual(['-줄1', '+첫', ' 줄2', '…8', ' 줄11', '-줄12', '+끝']);
  });

  it('바뀐 줄이 없으면 빈 목록', () => {
    expect(foldSame(diffLines('가\n나', '가\n나'))).toEqual([]);
    expect(foldSame([])).toEqual([]);
  });
});
