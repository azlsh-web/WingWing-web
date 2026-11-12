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

/** 관리자 전용 메서드가 불렸는지 보는 가짜 Supabase 포트 */
function fakeBase() {
  const used: string[] = [];
  return {
    used,
    port: new Proxy({}, { get: (_t, prop) => async () => { used.push(String(prop)); return prop === 'currentUserId' ? 'me' : {}; } }) as DataPort,
  };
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
      return { status: 200, body: { subjects: [] } };
    });
    const base = fakeBase();
    const port = createHttpPort({ api: createApi('http://api.test', async () => 'tok', f.fn), base: base.port, role: () => role });
    return { f, base, port };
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
    const { port, base, f } = setup('user');
    await expect(port.renameNode('n', '새 이름')).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(port.createSubject({ name: 'x', schedule: [] })).rejects.toThrow(READ_ONLY_MESSAGE);
    expect(base.used).toEqual([]);
    expect(f.calls).toHaveLength(0);
  });
  it('관리자 쓰기는 1단계에서 기존 Supabase 포트로', async () => {
    const { port, base } = setup('admin');
    await port.renameNode('n', '새 이름');
    expect(base.used).toEqual(['renameNode']);
  });
});
