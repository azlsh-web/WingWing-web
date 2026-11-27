import { afterEach, describe, expect, it, vi } from 'vitest';
import { setFetcher } from '../../services/api';
import { createMockPort, memoryStore } from '../mock/mockPort';
import { createHttpPort } from './httpPort';

const SUBJECT = '00000000-0000-4000-8000-0000000000aa';
const run = { scopeIds: ['u1'], book: 'official', bucket: 'unsolved', openBook: false, order: ['q1', 'q2'], quizId: 'q2' };

afterEach(() => setFetcher((...a) => fetch(...a)));

describe('▶ 이어서 — http 통로', () => {
  it('과목의 내 이어서를 받고, 준 칸만 보낸다 (다 풀었음 = run: null도 보낸다)', async () => {
    const calls: { method: string; url: string; body: unknown }[] = [];
    setFetcher(vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ method: init?.method ?? 'GET', url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const row = { format: 'ox', pick: null, run: null, run_at: '2026-11-27T00:00:00Z', updated_at: '2026-11-27T00:00:00Z' };
      return new Response(JSON.stringify({ data: init?.method === 'PUT' ? row : [{ ...row, run }] }), { status: 200 });
    }) as unknown as typeof fetch);
    const port = createHttpPort({ userId: async () => 'me', upload: async () => {} });
    const rows = await port.listQuizResume(SUBJECT);
    expect(rows).toEqual([{ format: 'ox', run, runAt: '2026-11-27T00:00:00Z', updatedAt: '2026-11-27T00:00:00Z' }]);
    const saved = await port.saveQuizResume(SUBJECT, 'ox', { run: null });
    expect(saved).not.toHaveProperty('run'); // DB의 null은 "없음"
    await port.saveQuizResume(SUBJECT, 'mc5', { pick: { scopeIds: ['u1'], book: 'mine' } });
    expect(calls.map((c) => [c.method, c.url.replace(/^.*\/api/, '/api'), c.body])).toEqual([
      ['GET', `/api/subjects/${SUBJECT}/resume`, undefined],
      ['PUT', `/api/subjects/${SUBJECT}/resume/ox`, { run: null }],
      ['PUT', `/api/subjects/${SUBJECT}/resume/mc5`, { pick: { scopeIds: ['u1'], book: 'mine' } }],
    ]);
  });
});

describe('▶ 이어서 — mock 통로 (서버와 같은 규칙)', () => {
  it('유형마다 한 줄, 준 칸만 바뀌고, run: null이면 풀던 자리만 지운다', async () => {
    let t = 0;
    const port = createMockPort({ store: memoryStore(), now: () => `2026-11-27T00:00:0${t++}Z` });
    expect(await port.listQuizResume(SUBJECT)).toEqual([]);
    await port.saveQuizResume(SUBJECT, 'ox', { pick: { scopeIds: ['u1'] } });
    await port.saveQuizResume(SUBJECT, 'ox', { run });
    await port.saveQuizResume(SUBJECT, 'mc3', { run });
    const rows = await port.listQuizResume(SUBJECT);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.format === 'ox')).toMatchObject({ pick: { scopeIds: ['u1'] }, run, runAt: '2026-11-27T00:00:01Z' });
    await port.saveQuizResume(SUBJECT, 'ox', { run: null });
    const ox = (await port.listQuizResume(SUBJECT)).find((r) => r.format === 'ox');
    expect(ox).toMatchObject({ pick: { scopeIds: ['u1'] } });
    expect(ox).not.toHaveProperty('run');
    expect(await port.listQuizResume('other-subject')).toEqual([]);
  });
});
