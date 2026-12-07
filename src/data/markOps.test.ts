import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { TextMark } from '../types/schema';
import { markOps, type MarkInput } from './markOps';

const key = ['marks', 's1'];
const base: MarkInput = { subjectId: 's1', blockId: 'b1', quote: '커널', occurrence: 0, style: 'highlight', color: 'yellow' };
const saved = (id: string, input: MarkInput): TextMark => ({ ...input, id, userId: 'u1', createdAt: '2026-11-23T00:00:00Z' });

/** 서버 흉내: 기다렸다가 돌려준다. release()를 부를 때까지 addMark가 끝나지 않는다 */
function fakePort() {
  let n = 0;
  const waits: (() => void)[] = [];
  const port = {
    addMark: vi.fn((input: MarkInput) => new Promise<TextMark>((ok) => { waits.push(() => ok(saved(`real-${++n}`, input))); })),
    deleteMarks: vi.fn(async (ids: string[]) => { void ids; }),
  };
  const release = async () => { while (waits.length) waits.shift()!(); await new Promise((r) => setTimeout(r, 0)); };
  return { port, release };
}
const list = (c: QueryClient) => c.getQueryData<TextMark[]>(key) ?? [];

describe('펜 표시 바꾸기', () => {
  it('색을 바꾸면 서버를 기다리지 않고 바로 바뀌고, 서버 결과로 진짜 id가 된다', async () => {
    const c = new QueryClient();
    c.setQueryData(key, [saved('old', base)]);
    const { port, release } = fakePort();
    const done = markOps(c, key, port).replace(['old'], [{ ...base, color: 'blue' }]);
    expect(list(c).map((m) => m.color)).toEqual(['blue']); // 먼저 화면에
    expect(list(c)[0]!.id.startsWith('tmp-')).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    await release();
    await done;
    expect(port.deleteMarks).toHaveBeenCalledWith(['old']);
    expect(list(c)).toMatchObject([{ id: 'real-1', color: 'blue' }]);
  });

  it('저장이 끝나기 전에 또 바꾸면 앞의 것은 서버에서도 지워 유령이 남지 않는다', async () => {
    const c = new QueryClient();
    c.setQueryData(key, [saved('old', base)]);
    const { port, release } = fakePort();
    const ops = markOps(c, key, port);
    const first = ops.replace(['old'], [{ ...base, color: 'blue' }]);
    const tempId = list(c)[0]!.id;
    const second = ops.replace([tempId], [{ ...base, style: 'underline', color: 'blue' }]);
    await new Promise((r) => setTimeout(r, 0));
    await release();
    await Promise.all([first, second]);
    await new Promise((r) => setTimeout(r, 0));
    expect(list(c)).toHaveLength(1);
    expect(list(c)[0]).toMatchObject({ style: 'underline', color: 'blue' });
    const kept = list(c)[0]!.id;
    const deleted = port.deleteMarks.mock.calls.flatMap(([ids]) => ids);
    expect(deleted).toContain('old');
    expect(deleted).not.toContain(kept);
    expect(deleted.filter((id) => id.startsWith('real-'))).toHaveLength(1); // 첫 번째 바꾸기로 생긴 것
  });

  it('저장이 실패하면 원래대로 돌린다', async () => {
    const c = new QueryClient();
    c.setQueryData(key, [saved('old', base)]);
    const port = { addMark: vi.fn(async () => { throw new Error('안 됨'); }), deleteMarks: vi.fn(async () => {}) };
    await expect(markOps(c, key, port).replace(['old'], [{ ...base, color: 'pink' }])).rejects.toThrow('안 됨');
    expect(list(c)).toMatchObject([{ id: 'old', color: 'yellow' }]);
  });

  it('저장 중에 펜 목록을 서버에서 다시 받아도(창으로 돌아옴) 방금 칠한 표시를 서버에서 지우지 않는다', async () => {
    const c = new QueryClient();
    c.setQueryData(key, []);
    const { port, release } = fakePort();
    const done = markOps(c, key, port).replace([], [base]);
    await new Promise((r) => setTimeout(r, 0));
    c.setQueryData(key, [saved('real-1', base)]); // 다시 받은 목록: 저장은 됐고 임시 표시는 빠짐
    await release();
    await done;
    expect(port.deleteMarks).not.toHaveBeenCalled();
    expect(list(c)).toMatchObject([{ id: 'real-1' }]);
  });

  it('다시 받은 목록에 아직 없으면 저장된 표시를 목록에 더한다', async () => {
    const c = new QueryClient();
    c.setQueryData(key, []);
    const { port, release } = fakePort();
    const done = markOps(c, key, port).replace([], [base]);
    await new Promise((r) => setTimeout(r, 0));
    c.setQueryData(key, []); // 저장 전에 받은 목록
    await release();
    await done;
    expect(port.deleteMarks).not.toHaveBeenCalled();
    expect(list(c)).toMatchObject([{ id: 'real-1' }]);
  });

  it('저장 중인 표시를 지우개로 지우면 저장이 끝난 뒤 서버에서도 지운다', async () => {
    const c = new QueryClient();
    c.setQueryData(key, []);
    const { port, release } = fakePort();
    const ops = markOps(c, key, port);
    const done = ops.replace([], [base]);
    const tempId = list(c)[0]!.id;
    await ops.remove([tempId]);
    await new Promise((r) => setTimeout(r, 0));
    await release();
    await done;
    await new Promise((r) => setTimeout(r, 0));
    expect(list(c)).toHaveLength(0);
    expect(port.deleteMarks).toHaveBeenCalledWith(['real-1']);
  });
});
