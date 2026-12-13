import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, setFetcher } from '../../services/api';
import type { DataPort } from '../port';
import { createHttpPort, READ_ONLY_MESSAGE } from './httpPort';
import { retrySubject } from '../retry';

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
  it('그림이 300장을 넘으면 묶음을 동시에 보내고, 먼저 온 묶음부터 돌려준다', async () => {
    const release: (() => void)[] = [];
    const sent: string[][] = [];
    setFetcher(vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      sent.push(paths);
      await new Promise<void>((done) => release.push(done));
      return new Response(JSON.stringify({ data: { urls: Object.fromEntries(paths.map((p) => [p, `https://signed/${p.split('/').pop()}`])) } }), { status: 200 });
    }) as unknown as typeof fetch);
    const port = createHttpPort({ userId: async () => 'me', upload: async () => undefined });
    const got = new Map<number, string>();
    const all = Array.from({ length: 301 }, (_, i) => port.getAssetUrl({ id: `${i}`, subjectId: SUBJECT, key: `k${i}`, storagePath: `${SUBJECT}/${i}`, createdAt: 't' } as Parameters<DataPort['getAssetUrl']>[0]).then((url) => void got.set(i, url)));
    await vi.waitFor(() => expect(sent).toHaveLength(2)); // 앞 요청의 답을 기다리지 않는다
    expect(sent.map((p) => p.length)).toEqual([300, 1]);
    release[1]!();
    await vi.waitFor(() => expect(got.get(300)).toBe('https://signed/300'));
    expect(got.size).toBe(1);
    release[0]!();
    await Promise.all(all);
    expect(got.size).toBe(301);
  });
  it('기다릴 시간을 넘겨 끊긴 것은 ApiError.timedOut (과목 조회는 다시 시도하지 않는다)', async () => {
    const stopped = new AbortController();
    stopped.abort();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(stopped.signal);
    setFetcher(vi.fn(async () => { throw new DOMException('timed out', 'TimeoutError'); }) as unknown as typeof fetch);
    const port = createHttpPort({ userId: async () => 'me', upload: async () => undefined });
    const slow = await port.getSnapshot(SUBJECT).catch((e: unknown) => e);
    expect(slow).toMatchObject({ status: 0, timedOut: true });
    timeout.mockRestore();
    const offline = await port.getSnapshot(SUBJECT).catch((e: unknown) => e);
    expect(offline).toMatchObject({ status: 0, timedOut: false });
    expect(retrySubject(0, slow)).toBe(false);
    expect(retrySubject(0, offline)).toBe(true);
    expect(retrySubject(1, offline)).toBe(false);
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

describe('요금제 · AI에게 물어보기', () => {
  const QUIZ = '00000000-0000-4000-8000-0000000000bb';
  /** 서버가 흘려 보내는 것처럼 조각을 나눠 보낸다 (이벤트 경계가 조각 중간에 걸려도 읽어야 한다) */
  function streamFetch(status: number, chunks: string[], json?: unknown) {
    const calls: { url: string; init?: RequestInit }[] = [];
    setFetcher(vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (json !== undefined) return new Response(JSON.stringify(json), { status });
      const enc = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({ start(c) { chunks.forEach((x) => c.enqueue(enc.encode(x))); c.close(); } });
      return new Response(body, { status, headers: { 'Content-Type': 'text/event-stream' } });
    }) as unknown as typeof fetch);
    return calls;
  }
  const port = () => createHttpPort({ userId: async () => 'me', upload: async () => undefined });

  it('요금제는 서버가 준 표 그대로 (화면에 숫자를 따로 두지 않는다)', async () => {
    const billing = { plans: [{ id: 'free', name: '무료', price: 0, aiPerDay: 5, storageMb: 250, subjects: 1 }], passDays: 30, current: { plan: 'free', endsAt: null }, ai: { ready: true, usedToday: 2, limit: 5 }, pay: { ready: false } };
    const calls = fakeFetch(() => ({ status: 200, body: { data: billing } }));
    expect(await port().getBilling()).toEqual(billing);
    expect(calls[0]).toMatchObject({ method: 'GET', url: `${BASE}/api/billing` });
  });

  it('결제: 주문은 요금제 이름만 보내고(금액은 서버가 정한다), 승인은 결제창에서 돌아온 값 그대로', async () => {
    const calls = fakeFetch((c) => (c.url.endsWith('/orders')
      ? { status: 201, body: { data: { orderId: 'ww_0123456789', orderName: 'WingWing 프로 30일 이용권', amount: 12900, customerKey: 'k'.repeat(43) } } }
      : { status: 200, body: { data: { plan: 'pro', endsAt: '2027-01-10T00:00:00.000Z', already: false } } }));
    const order = await port().startPayment('pro');
    expect(order.amount).toBe(12900);
    expect(calls[0]).toMatchObject({ method: 'POST', url: `${BASE}/api/billing/orders`, body: { plan: 'pro' } });
    const back = { paymentKey: 'pk_1', orderId: order.orderId, amount: order.amount };
    expect(await port().confirmPayment(back)).toEqual({ plan: 'pro', endsAt: '2027-01-10T00:00:00.000Z', already: false });
    expect(calls[1]).toMatchObject({ method: 'POST', url: `${BASE}/api/billing/confirm`, body: back });
  });

  it('물어보기: 문제 id와 질문만 보내고, 흘러온 조각을 차례로 넘긴 뒤 남은 횟수를 돌려준다', async () => {
    const calls = streamFetch(200, [
      'event: delta\ndata: {"text":"정답은 "}\n\nevent: del',
      'ta\ndata: {"text":"2번"}\n\n',
      `event: done\ndata: {"remaining":3,"limit":5,"grounded":true,"sourceBlockIds":["b1"]}\n\n`,
    ]);
    const pieces: string[] = [];
    const done = await port().askQuiz(QUIZ, '왜 2번인가요?', (t) => pieces.push(t));
    expect(pieces).toEqual(['정답은 ', '2번']);
    expect(done).toEqual({ remaining: 3, limit: 5, grounded: true, sourceBlockIds: ['b1'] });
    expect(calls[0]?.url).toBe(`${BASE}/api/quizzes/${QUIZ}/ask`);
    expect(calls[0]?.init?.method).toBe('POST');
    // 정답 · 해설 · 근거 글은 서버가 DB에서 찾는다 — 화면이 보낸 것을 믿지 않게 질문만 간다
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ question: '왜 2번인가요?' });
  });

  it('시작 전에 거절되면(횟수 초과 등) 서버의 안내를 그대로 던진다', async () => {
    streamFetch(429, [], { success: false, message: '오늘 물어볼 수 있는 횟수(5번)를 다 썼어요.' });
    const err = await port().askQuiz(QUIZ, '질문', () => undefined).catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 429, userMessage: '오늘 물어볼 수 있는 횟수(5번)를 다 썼어요.' });
  });

  it('흐르던 중의 오류(error 이벤트) · 끝 이벤트 없이 닫힌 연결은 실패다', async () => {
    streamFetch(200, ['event: delta\ndata: {"text":"앞부분"}\n\n', 'event: error\ndata: {"message":"지금은 답을 받지 못했어요. 잠시 뒤 다시 물어봐 주세요."}\n\n']);
    const pieces: string[] = [];
    await expect(port().askQuiz(QUIZ, '질문', (t) => pieces.push(t))).rejects.toMatchObject({ userMessage: '지금은 답을 받지 못했어요. 잠시 뒤 다시 물어봐 주세요.' });
    expect(pieces).toEqual(['앞부분']);
    streamFetch(200, ['event: delta\ndata: {"text":"앞부분"}\n\n']);
    await expect(port().askQuiz(QUIZ, '질문', () => undefined)).rejects.toBeInstanceOf(ApiError);
  });

  it('서버에 연결하지 못해도 같은 안내', async () => {
    setFetcher(vi.fn(async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch);
    await expect(port().askQuiz(QUIZ, '질문', () => undefined)).rejects.toMatchObject({ status: 0, userMessage: '지금은 답을 받지 못했어요. 잠시 뒤 다시 물어봐 주세요.' });
  });
});
