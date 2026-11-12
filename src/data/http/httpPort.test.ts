import { describe, expect, it, vi } from 'vitest';
import type { Role } from '../../types/auth';
import type { DataPort } from '../port';
import { ApiError, createApi } from './api';
import { createHttpPort, READ_ONLY_MESSAGE } from './httpPort';

const SUBJECT = '00000000-0000-4000-8000-0000000000aa';

type Call = { method: string; url: string; auth: string | null; body: unknown };

function fakeFetch(respond: (c: Call) => { status: number; body?: unknown }) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const call = { method: init?.method ?? 'GET', url: String(url), auth: headers.get('Authorization'), body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const r = respond(call);
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe('Express API 클라이언트', () => {
  it('모든 요청에 Bearer 토큰, 오류는 ApiError(status, code)', async () => {
    const f = fakeFetch(() => ({ status: 403, body: { error: { code: 'pending', message: '관리자 승인을 기다리고 있어요.' } } }));
    const api = createApi('http://api.test/', async () => 'tok', f.fn);
    const err = await api.listSubjects().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 403, code: 'pending', message: '관리자 승인을 기다리고 있어요.' });
    expect(f.calls[0]).toMatchObject({ method: 'GET', url: 'http://api.test/api/subjects', auth: 'Bearer tok' });
  });
  it('토큰이 없으면 서버에 가지 않고 401', async () => {
    const f = fakeFetch(() => ({ status: 200, body: {} }));
    const api = createApi('http://api.test', async () => null, f.fn);
    await expect(api.me()).rejects.toMatchObject({ status: 401 });
    expect(f.calls).toHaveLength(0);
  });
  it('snake_case 행을 camelCase로 바꾼다', async () => {
    const f = fakeFetch(() => ({ status: 200, body: { profile: { id: 'u', email: 'a@b.kr', display_name: null, role: 'user', status: 'pending', created_at: 't' } } }));
    const api = createApi('http://api.test', async () => 'tok', f.fn);
    expect(await api.me()).toEqual({ id: 'u', email: 'a@b.kr', role: 'user', status: 'pending', createdAt: 't' });
  });
});

describe('HTTP 데이터 포트', () => {
  const setup = (role: Role | null) => {
    const f = fakeFetch((c) => {
      if (c.url.endsWith('/snapshot')) return { status: 200, body: { snapshot: { subject: { id: SUBJECT, name: '생명과학', schedule: [] }, nodes: [], quiz_states: [] } } };
      if (c.url.endsWith('/api/attempts')) return { status: 201, body: { attempt: { id: 'a', quiz_id: 'q', is_correct: true } } };
      if (c.url.endsWith('/signed-url')) return { status: 200, body: { url: 'https://signed/x' } };
      if (c.url.endsWith('/assets/upload-url')) return { status: 200, body: { id: 'g1', path: `${SUBJECT}/g1`, token: 'up-tok' } };
      if (c.url.endsWith(`/api/admin/subjects/${SUBJECT}/assets`)) return { status: 201, body: { asset: { ...(c.body as object), subject_id: SUBJECT, storage_path: `${SUBJECT}/g1` } } };
      if (c.url.endsWith('/api/admin/subjects') && c.method === 'POST') return { status: 201, body: { subject: { id: 's', ...(c.body as object) } } };
      if (c.url.includes('/api/admin/nodes/')) return { status: 204 };
      if (c.url.endsWith(`/api/admin/subjects/${SUBJECT}/apply`)) return { status: 200, body: { job: { id: 'job', subject_id: SUBJECT } } };
      return { status: 200, body: { subjects: [] } };
    });
    const uploads: { path: string; token: string }[] = [];
    const port = createHttpPort({
      api: createApi('http://api.test', async () => 'tok', f.fn),
      role: () => role,
      userId: async () => 'me',
      upload: async (path, token) => void uploads.push({ path, token }),
    });
    return { f, uploads, port };
  };

  it('스냅숏은 API에서 읽어 앱 모양으로', async () => {
    const { port, f } = setup('user');
    const snap = await port.getSnapshot(SUBJECT);
    expect(snap.subject.name).toBe('생명과학');
    expect(snap.quizStates).toEqual([]);
    expect(snap.blocks).toEqual([]);
    expect(f.calls[0]?.url).toBe(`http://api.test/api/subjects/${SUBJECT}/snapshot`);
  });
  it('풀이는 API로 (user_id는 보내지 않는다 — 서버가 토큰으로 정한다)', async () => {
    const { port, f } = setup('user');
    const a = await port.addAttempt({ quizId: 'q', selectedChoice: 2, isCorrect: true, contentHash: 'h' });
    expect(a).toMatchObject({ id: 'a', quizId: 'q', isCorrect: true });
    expect(f.calls[0]?.body).toEqual({ quiz_id: 'q', selected_choice: 2, is_correct: true, content_hash: 'h' });
  });
  it('그림 주소는 서버가 서명하고, 같은 그림은 다시 묻지 않는다', async () => {
    const { port, f } = setup('user');
    const asset = { id: 'g', subjectId: SUBJECT, key: 'k', storagePath: `${SUBJECT}/g`, createdAt: 't' } as Parameters<DataPort['getAssetUrl']>[0];
    expect(await port.getAssetUrl(asset)).toBe('https://signed/x');
    expect(await port.getAssetUrl(asset)).toBe('https://signed/x');
    expect(f.calls).toHaveLength(1);
    expect(await port.getAssetUrl({ ...asset, storagePath: '' })).toBe('');
  });
  it('열람자는 내용 고치기를 서버까지 보내지 않고 막는다', async () => {
    const { port, f } = setup('user');
    await expect(port.renameNode('n', '새 이름')).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(port.createSubject({ name: 'x', schedule: [] })).rejects.toThrow(READ_ONLY_MESSAGE);
    expect(f.calls).toHaveLength(0);
  });
  it('관리자 쓰기는 기능별 엔드포인트로', async () => {
    const { port, f } = setup('admin');
    await port.renameNode('n', '새 이름');
    expect(f.calls[0]).toMatchObject({ method: 'PATCH', url: 'http://api.test/api/admin/nodes/n', body: { label: '새 이름' } });
    await port.createSubject({ name: '생명과학', schedule: [], exams: [{ name: '중간', examType: 'open-book', scopeNodeIds: [] }] });
    expect(f.calls[1]?.body).toEqual({ name: '생명과학', schedule: [], exams: [{ name: '중간', exam_type: 'open-book', scope_node_ids: [] }] });
    const job = await port.applyPlan({ job: { id: 'job', subjectId: SUBJECT }, nodes: [], summaryUpdates: [], blocks: [], revisions: [], blockPointers: [], quizzes: [] } as unknown as Parameters<DataPort['applyPlan']>[0]);
    expect(job).toMatchObject({ id: 'job', subjectId: SUBJECT });
    expect(f.calls[2]?.url).toBe(`http://api.test/api/admin/subjects/${SUBJECT}/apply`);
    expect((f.calls[2]?.body as { p: { summary_updates: unknown[] } }).p.summary_updates).toEqual([]);
  });
  it('그림 올리기: 서버가 정한 자리 → Storage에 직접 → 행 저장', async () => {
    const { port, f, uploads } = setup('admin');
    const asset = await port.uploadAsset({ subjectId: SUBJECT, key: 'fig1', blob: new Blob(['x'], { type: 'image/png' }) });
    expect(uploads).toEqual([{ path: `${SUBJECT}/g1`, token: 'up-tok' }]);
    expect(f.calls.map((c) => c.url)).toEqual([`http://api.test/api/admin/subjects/${SUBJECT}/assets/upload-url`, `http://api.test/api/admin/subjects/${SUBJECT}/assets`]);
    expect(f.calls[1]?.body).toEqual({ id: 'g1', key: 'fig1' });
    expect(asset).toMatchObject({ subjectId: SUBJECT, key: 'fig1', storagePath: `${SUBJECT}/g1` });
  });
});
