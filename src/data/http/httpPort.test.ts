import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, setFetcher } from '../../services/api';
import type { DataPort } from '../port';
import { createHttpPort, READ_ONLY_MESSAGE } from './httpPort';

const SUBJECT = '00000000-0000-4000-8000-0000000000aa';
const BASE = 'http://localhost:3000'; // VITE_API_BASE_URL이 없을 때 (config/environment)

type Call = { method: string; url: string; body: unknown };
function fakeFetch(respond: (c: Call) => { status: number; body?: unknown }) {
  const calls: Call[] = [];
  setFetcher(vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const call = { method: init?.method ?? 'GET', url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const r = respond(call);
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch);
  return calls;
}
afterEach(() => setFetcher((...a) => fetch(...a)));

const setup = (role?: 'user' | 'admin') => {
  const calls = fakeFetch((c) => {
    if (c.url.endsWith('/snapshot')) return { status: 200, body: { data: { subject: { id: SUBJECT, name: '생명과학', schedule: [] }, nodes: [], quiz_states: [] } } };
    if (c.url.endsWith('/api/attempts')) return { status: 201, body: { data: { id: 'a', quiz_id: 'q', is_correct: true } } };
    if (c.url.endsWith('/signed-url')) return { status: 200, body: { data: { url: 'https://signed/x' } } };
    if (c.url.endsWith('/signed-urls')) return { status: 200, body: { data: { urls: Object.fromEntries((c.body as { paths: string[] }).paths.map((p) => [p, `https://signed/${p.split('/').pop()}`])) } } };
    if (c.url.endsWith('/assets/upload-url')) return { status: 200, body: { data: { id: 'g1', path: `${SUBJECT}/g1`, token: 'up-tok' } } };
    if (c.url.endsWith(`/api/admin/subjects/${SUBJECT}/assets`)) return { status: 201, body: { data: { ...(c.body as object), subject_id: SUBJECT, storage_path: `${SUBJECT}/g1` } } };
    if (c.url.endsWith('/api/admin/subjects') && c.method === 'POST') return { status: 201, body: { data: { id: 's', ...(c.body as object) } } };
    if (c.url.includes('/api/admin/nodes/')) return { status: 204 };
    if (c.url.endsWith(`/api/admin/subjects/${SUBJECT}/apply`)) return { status: 200, body: { data: { id: 'job', subject_id: SUBJECT } } };
    if (c.url.endsWith('/api/subjects')) return { status: 403, body: { success: false, message: '관리자 승인 후 볼 수 있습니다.', error: { message: '관리자 승인 후 볼 수 있습니다.' } } };
    return { status: 200, body: { data: [] } };
  });
  const uploads: { path: string; token: string }[] = [];
  const port = createHttpPort({
    role: role ? () => role : undefined,
    userId: async () => 'me',
    upload: async (path, token) => void uploads.push({ path, token }),
  });
  return { calls, uploads, port };
};

describe('Express API 요청 (services/api)', () => {
  it('서버 오류 응답 { success:false, message }는 ApiError(status, userMessage)', async () => {
    const { port } = setup('user');
    const err = await port.listSubjects().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 403, userMessage: '관리자 승인 후 볼 수 있습니다.' });
  });
});

describe('HTTP 데이터 포트', () => {
  it('스냅숏은 API에서 읽어 앱 모양으로', async () => {
    const { port, calls } = setup('user');
    const snap = await port.getSnapshot(SUBJECT);
    expect(snap.subject.name).toBe('생명과학');
    expect(snap.blocks).toEqual([]);
    expect(calls[0]?.url).toBe(`${BASE}/api/subjects/${SUBJECT}/snapshot`);
  });
  it('풀이는 API로 (user_id는 보내지 않는다 — 서버가 토큰으로 정한다)', async () => {
    const { port, calls } = setup('user');
    const a = await port.addAttempt({ quizId: 'q', solveId: 's', peeked: false, selectedChoice: 2, isCorrect: true, contentHash: 'h' });
    expect(a).toMatchObject({ id: 'a', quizId: 'q', isCorrect: true });
    expect(calls[0]?.body).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/), quiz_id: 'q', solve_id: 's', peeked: false, selected_choice: 2, is_correct: true, content_hash: 'h' });
  });
  it('풀이 · 포스트잇: 응답을 못 받으면 같은 id로 한 번만 다시 보낸다 (서버에는 한 줄), 서버가 답한 오류는 다시 안 보낸다', async () => {
    let fail = 1;
    const calls = fakeFetch((c) => {
      if (fail-- > 0) throw new TypeError('network');
      if (c.url.endsWith('/api/attempts')) return { status: 201, body: { data: { id: (c.body as { id: string }).id, quiz_id: 'q', is_correct: true } } };
      if (c.url.endsWith('/notes')) return { status: 201, body: { data: { id: (c.body as { id: string }).id, markdown: 'm' } } };
      return { status: 409, body: { success: false, message: '이미 쓰인 ID입니다.' } };
    });
    const port = createHttpPort({ userId: async () => 'me', upload: async () => undefined });
    const a = await port.addAttempt({ quizId: 'q', solveId: 's', peeked: false, selectedChoice: 2, isCorrect: true, contentHash: 'h' });
    expect(calls).toHaveLength(2);
    expect((calls[0]!.body as { id: string }).id).toBe((calls[1]!.body as { id: string }).id);
    expect(a.id).toBe((calls[1]!.body as { id: string }).id);
    fail = 1;
    const n = await port.addNote({ subjectId: SUBJECT, nodeId: 'n', markdown: 'm' });
    expect(calls).toHaveLength(4);
    expect((calls[2]!.body as { id: string }).id).toBe(n.id);
    expect((calls[3]!.body as { id: string }).id).toBe(n.id);
    // 두 번 다 못 받으면 그 오류를 그대로 (세 번째는 없다)
    fail = 2;
    await expect(port.addAttempt({ quizId: 'q', solveId: 's', peeked: false, selectedChoice: 2, isCorrect: true, contentHash: 'h' })).rejects.toMatchObject({ status: 0 });
    expect(calls).toHaveLength(6);
  });
  it('그림 주소는 서버가 서명하고, 동시에 부른 그림은 요청 하나로, 같은 그림은 다시 묻지 않는다', async () => {
    const { port, calls } = setup('user');
    const asset = { id: 'g', subjectId: SUBJECT, key: 'k', storagePath: `${SUBJECT}/g`, createdAt: 't' } as Parameters<DataPort['getAssetUrl']>[0];
    const urls = await Promise.all([port.getAssetUrl(asset), port.getAssetUrl({ ...asset, storagePath: `${SUBJECT}/h` })]);
    expect(urls).toEqual(['https://signed/g', 'https://signed/h']);
    expect(await port.getAssetUrl(asset)).toBe('https://signed/g');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toEqual({ paths: [`${SUBJECT}/g`, `${SUBJECT}/h`] });
    expect(await port.getAssetUrl({ ...asset, storagePath: '' })).toBe('');
  });
  it('role을 넘기면 열람자는 고치기를 서버까지 보내지 않는다', async () => {
    const { port, calls } = setup('user');
    await expect(port.renameNode('n', '새 이름')).rejects.toThrow(READ_ONLY_MESSAGE);
    expect(calls).toHaveLength(0);
  });
  it('관리자 쓰기는 기능별 엔드포인트로', async () => {
    const { port, calls } = setup();
    await port.renameNode('n', '새 이름');
    expect(calls[0]).toMatchObject({ method: 'PATCH', url: `${BASE}/api/admin/nodes/n`, body: { label: '새 이름' } });
    await port.createSubject({ name: '생명과학', schedule: [], exams: [{ name: '중간', examType: 'open-book', scopeNodeIds: [] }] });
    expect(calls[1]?.body).toEqual({ name: '생명과학', schedule: [], exams: [{ name: '중간', exam_type: 'open-book', scope_node_ids: [] }] });
    const job = await port.applyPlan({ job: { id: 'job', subjectId: SUBJECT }, nodes: [], summaryUpdates: [], blocks: [], revisions: [], blockPointers: [], quizzes: [] } as unknown as Parameters<DataPort['applyPlan']>[0]);
    expect(job).toMatchObject({ id: 'job', subjectId: SUBJECT });
    expect(calls[2]?.url).toBe(`${BASE}/api/admin/subjects/${SUBJECT}/apply`);
    expect((calls[2]?.body as { p: { summary_updates: unknown[] } }).p.summary_updates).toEqual([]);
  });
  it('그림 올리기: 서버가 정한 자리 → Storage에 직접 → 행 저장', async () => {
    const { port, calls, uploads } = setup('admin');
    const asset = await port.uploadAsset({ subjectId: SUBJECT, key: 'fig1', blob: new Blob(['x'], { type: 'image/png' }) });
    expect(uploads).toEqual([{ path: `${SUBJECT}/g1`, token: 'up-tok' }]);
    expect(calls.map((c) => c.url)).toEqual([`${BASE}/api/admin/subjects/${SUBJECT}/assets/upload-url`, `${BASE}/api/admin/subjects/${SUBJECT}/assets`]);
    expect(calls[1]?.body).toEqual({ id: 'g1', key: 'fig1' });
    expect(asset).toMatchObject({ subjectId: SUBJECT, key: 'fig1', storagePath: `${SUBJECT}/g1` });
  });
});
