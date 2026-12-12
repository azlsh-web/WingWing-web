/**
 * Express API 요청 (8주차 client의 services/api.jsx). 실습은 axios, 여기서는 fetch로 같은 일을 한다(의존성 추가 없이).
 * - api: 매 요청 Authorization: Bearer <Supabase access token>
 * - publicApi: 토큰 없이 (공급자 상태 등)
 */
import { apiUrl } from '../config/environment';
import { supabase } from '../config/supabase';
import type { AccessRequest } from '../types/auth';
import type { MaterialPage } from '../types/schema';
import type { AskDone, Billing, PaidPlanId, PayOrder, PayResult, PayReturn } from '../data/port';

const API_BASE_URL = apiUrl.endsWith('/') ? apiUrl.slice(0, -1) : apiUrl;
const TIMEOUT_MS = 30_000; // 실습은 10초. 🪄 반영·Render 무료 서버 깨우기가 더 걸린다

/** 서버 오류 응답 { success:false, message, error:{message} } → userMessage */
export class ApiError extends Error {
  readonly status: number;
  readonly userMessage: string;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.userMessage = message;
  }
}

type Body = Record<string, unknown> | unknown[] | undefined;
type Options = {
  auth?: boolean;
  query?: Record<string, string | number | undefined>;
  /** 저장된 세션 대신 이 토큰으로 (로그아웃: 세션을 지우기 직전에 읽어 둔 토큰) */
  token?: string;
  /** 기다릴 시간(ms). 기본 TIMEOUT_MS */
  timeoutMs?: number;
};

/** 테스트에서 fetch를 바꿔 끼운다 */
let fetcher: typeof fetch = (...args) => fetch(...args);
export function setFetcher(f: typeof fetch) {
  fetcher = f;
}

async function request<T>(method: string, path: string, body?: Body, { auth = true, query, token, timeoutMs = TIMEOUT_MS }: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (auth) {
    // [이론: HTTP의 무상태성] 이전 로그인 결과가 새 요청에 자동 연결되지 않는다.
    // getSession()은 저장된 세션을 읽고 필요하면 갱신한다. 매 요청 Bearer로 토큰을 제시하고 서버가 검증한다.
    const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const qs = query ? Object.entries(query).filter(([, v]) => v !== undefined).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&') : '';
  let res: Response;
  try {
    res = await fetcher(`${API_BASE_URL}${path}${qs ? `?${qs}` : ''}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ApiError(0, '네트워크 오류가 발생했습니다. 서버에 연결하지 못했습니다.');
  }
  if (res.status === 204) return undefined as T;
  const json = (await res.json().catch(() => null)) as { message?: string; error?: { message?: string } } | null;
  if (!res.ok) throw new ApiError(res.status, json?.message || json?.error?.message || `요청 실패 (${res.status})`);
  return json as T;
}

/** 서버가 흘려 보내는 답(SSE)을 읽는다. 첫 응답은 이만큼(잠든 무료 서버가 깨는 시간 + AI의 첫 조각), 그 뒤로는 조각 사이가 이만큼 끊기면 그만 기다린다 */
const STREAM_FIRST_MS = 60_000;
const STREAM_IDLE_MS = 30_000;

/**
 * POST로 보내고 text/event-stream 응답을 이벤트마다 읽는다 (AI에게 물어보기).
 * EventSource를 쓰지 않는 이유: EventSource는 GET만 되고 Authorization 헤더를 못 붙인다 — 토큰을 주소에 넣어야 해서 로그에 남는다.
 * 시작 전에 실패하면(4xx · 5xx) 다른 요청과 같은 ApiError. 흐르던 중 끊기면 status 0.
 */
export async function postStream(path: string, body: Record<string, unknown>, onEvent: (event: string, data: unknown) => void, signal?: AbortSignal): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'text/event-stream' };
  const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  const control = new AbortController();
  const stop = () => control.abort();
  signal?.addEventListener('abort', stop);
  let idle = setTimeout(stop, STREAM_FIRST_MS);
  const alive = () => { clearTimeout(idle); idle = setTimeout(stop, STREAM_IDLE_MS); };
  const lost = () => new ApiError(0, '네트워크 오류가 발생했습니다. 서버에 연결하지 못했습니다.');
  try {
    let res: Response;
    try {
      res = await fetcher(`${API_BASE_URL}${path}`, { method: 'POST', headers, body: JSON.stringify(body), signal: control.signal });
    } catch {
      throw lost();
    }
    if (!res.ok || !res.body) {
      const json = (await res.json().catch(() => null)) as { message?: string; error?: { message?: string } } | null;
      throw new ApiError(res.status, json?.message || json?.error?.message || `요청 실패 (${res.status})`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    // 이벤트 하나 = "event: 이름\ndata: JSON" + 빈 줄
    const flush = (block: string) => {
      let event = 'message';
      let payload = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) payload += line.slice(5).trim();
      }
      if (!payload) return;
      try { onEvent(event, JSON.parse(payload)); } catch { /* 모양이 틀린 조각은 버린다 */ }
    };
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        alive();
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';
        blocks.forEach(flush);
      }
    } catch {
      throw lost();
    }
    if (buffer.trim()) flush(buffer);
  } finally {
    clearTimeout(idle);
    signal?.removeEventListener('abort', stop);
  }
}

/** 🎧 쌤 목소리 한 문장(audio/wav). 잠든 무료 서버를 깨우는 시간까지 기다리되, 그보다 길면 화면이 브라우저 목소리로 읽는다 */
const SPEECH_MS = 30_000;
export async function postAudio(path: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<Blob> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'audio/wav' };
  const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  const timeout = AbortSignal.timeout(SPEECH_MS);
  let res: Response;
  try {
    res = await fetcher(`${API_BASE_URL}${path}`, { method: 'POST', headers, body: JSON.stringify(body), signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  } catch {
    throw new ApiError(0, '네트워크 오류가 발생했습니다. 서버에 연결하지 못했습니다.');
  }
  if (!res.ok) {
    const json = (await res.json().catch(() => null)) as { message?: string; error?: { message?: string } } | null;
    throw new ApiError(res.status, json?.message || json?.error?.message || `요청 실패 (${res.status})`);
  }
  const blob = await res.blob();
  if (!blob.size) throw new ApiError(502, '목소리를 받지 못했어요.');
  return blob;
}

const api = {
  get: <T>(path: string, opts?: Options) => request<T>('GET', path, undefined, opts),
  post: <T>(path: string, body?: Body, opts?: Options) => request<T>('POST', path, body, opts),
  put: <T>(path: string, body?: Body, opts?: Options) => request<T>('PUT', path, body, opts),
  patch: <T>(path: string, body?: Body, opts?: Options) => request<T>('PATCH', path, body, opts),
  delete: <T>(path: string, body?: Body, opts?: Options) => request<T>('DELETE', path, body, opts),
};
export const publicApi = {
  get: <T>(path: string) => request<T>('GET', path, undefined, { auth: false }),
};

type Row = Record<string, unknown>;
type Data<T> = { data: T };
/** 🛠 관리 화면: 과목 하나와 주인 */
export type OwnedSubject = {
  id: string; name: string; ownerId: string; published: boolean; publishLocked: boolean; publishRequestedAt: string | null; createdAt: string; quizCount: number; usedBytes: number; storageLimitMb: number;
  /** 마지막 공개 검토 — 누가(관리자 id) · 언제 · 무엇을 (승인 · 거절 · 내림 · 잠금 풀기). 검토한 적 없으면 null (2026-12-11) */
  lastReview?: { decision: 'approved' | 'rejected' | 'taken_down' | 'unlocked'; reviewerId: string | null; at: string } | null;
};
/** 기다리는 공개 신청 (관리자 화면) */
export type PublishRequest = { id: string; name: string; code: string | null; professor: string | null; ownerId: string; ownerName: string | null; ownerNickname: string | null; requestedAt: string };
const data = async <T>(p: Promise<Data<T>>) => (await p).data;

/** 열람 신청 (실습의 submissionAPI) */
export const accessRequestAPI = {
  createAccessRequest: (message: string) => data(api.post<Data<AccessRequest>>('/api/access-requests', { message })),
  listMine: () => data(api.get<Data<AccessRequest[]>>('/api/access-requests/mine')),
  listAccessRequests: (status?: string) => data(api.get<Data<AccessRequest[]>>('/api/access-requests', { query: { status } })),
  approveAccessRequest: (id: number) => data(api.post<Data<Row>>(`/api/access-requests/${id}/approve`)),
  rejectAccessRequest: (id: number) => data(api.put<Data<AccessRequest>>(`/api/access-requests/${id}`, { status: 'rejected' })),
  deleteAccessRequest: (id: number) => api.delete<void>(`/api/access-requests/${id}`),
};

/** 과목 열람·자기 기록 — 행은 DB 모양(snake_case) 그대로 */
export const subjectAPI = {
  presence: (where: unknown) => api.post<void>('/api/users/presence', { where }),
  listSubjects: () => data(api.get<Data<Row[]>>('/api/subjects')),
  getSnapshot: (id: string) => data(api.get<Data<Record<string, Row[] | Row> | null>>(`/api/subjects/${id}/snapshot`)),
  calendars: () => data(api.get<Data<Record<string, Row[] | Row>[]>>('/api/subjects/calendars')),
  /** 홈 요약 — units = 이름을 받을 단원 id들(쉼표로) */
  homeStats: (units: string[]) => data(api.get<Data<{ subjects: { subject_id: string; quizzes: Row[]; attempts: Row[] }[]; units: Row[] }>>('/api/subjects/home-stats', { query: { units: units.length ? units.join(',') : undefined } })),
  signedUrls: async (id: string, paths: string[]) => (await data(api.post<Data<{ urls: Record<string, string> }>>(`/api/subjects/${id}/signed-urls`, { paths }))).urls,
  signedUrl: async (id: string, path: string, download?: string) => (await data(api.post<Data<{ url: string }>>(`/api/subjects/${id}/signed-url`, { path, download }))).url,
  listMarks: (id: string) => data(api.get<Data<Row[]>>(`/api/subjects/${id}/marks`)),
  addMark: (id: string, row: Row) => data(api.post<Data<Row>>(`/api/subjects/${id}/marks`, row)),
  deleteMarks: (ids: string[]) => api.delete<void>('/api/marks', { ids }),
  addAttempt: (row: Row) => data(api.post<Data<Row>>('/api/attempts', row)),
  saveQuizState: (quizId: string, row: Row) => data(api.put<Data<Row>>(`/api/quiz-states/${quizId}`, row)),
  saveQuizMemo: (id: string, row: Row) => data(api.put<Data<Row>>(`/api/quiz-memos/${id}`, row)),
  deleteQuizMemo: (id: string) => api.delete<void>(`/api/quiz-memos/${id}`),
  listTextEdits: (id: string) => data(api.get<Data<Row[]>>(`/api/subjects/${id}/text-edits`)),
  saveTextEdit: (id: string, row: Row) => data(api.put<Data<Row>>(`/api/subjects/${id}/text-edits`, row)),
  listTextEditVersions: (id: string, at: { blockId?: string; nodeId?: string }) => data(api.get<Data<Row[]>>(`/api/subjects/${id}/text-edits/versions`, { query: { block_id: at.blockId, node_id: at.nodeId } })),
  deleteTextEdit: (id: string, row: Row) => api.delete<void>(`/api/subjects/${id}/text-edits`, row),
  listNotes: (id: string) => data(api.get<Data<Row[]>>(`/api/subjects/${id}/notes`)),
  createNote: (id: string, row: Row) => data(api.post<Data<Row>>(`/api/subjects/${id}/notes`, row)),
  updateNote: (noteId: string, patch: Row) => data(api.patch<Data<Row>>(`/api/notes/${noteId}`, patch)),
  noteUploadUrl: (id: string) => data(api.post<Data<Upload>>(`/api/subjects/${id}/notes/upload-url`)),
  deleteNote: (noteId: string) => api.delete<void>(`/api/notes/${noteId}`),
  addMyQuizzes: (id: string, quizzes: Row[]) => data(api.post<Data<{ ids: string[] }>>(`/api/subjects/${id}/my-quizzes`, { quizzes })),
  setMyQuizShare: (quizId: string, share: string) => api.put<void>(`/api/my-quizzes/${quizId}/share`, { share }),
  retireMyQuiz: (quizId: string) => api.post<void>(`/api/my-quizzes/${quizId}/retire`),
  reportQuiz: (quizId: string, message: string) => api.post<void>(`/api/my-quizzes/${quizId}/report`, { message }),
  // 🔍 공개 과목 담기 (2026-12-08)
  listPublic: () => data(api.get<Data<Row[]>>('/api/subjects/public')),
  addShelf: (id: string) => api.put<void>(`/api/subjects/${id}/shelf`),
  removeShelf: (id: string) => api.delete<void>(`/api/subjects/${id}/shelf`),
};

/** 요금제 · AI에게 물어보기 */
export const billingAPI = {
  get: () => data(api.get<Data<Billing>>('/api/billing')),
  /** 주문 만들기 — 요금제 이름만 보낸다(금액은 서버가 정한다) */
  order: (plan: PaidPlanId) => data(api.post<Data<PayOrder>>('/api/billing/orders', { plan })),
  /** 승인 — 결제창에서 돌아온 값 그대로. 토스 승인까지 기다린다 */
  confirm: (input: PayReturn) => data(api.post<Data<PayResult>>('/api/billing/confirm', input)),
  /** 답 조각(delta) → 끝(done). 흐르던 중의 오류(error 이벤트)와 끝 이벤트 없이 닫힌 연결은 던진다 */
  ask: async (quizId: string, question: string, onText: (text: string) => void, signal?: AbortSignal): Promise<AskDone> => {
    let done: AskDone | null = null;
    let failed: string | null = null;
    const lost = '지금은 답을 받지 못했어요. 잠시 뒤 다시 물어봐 주세요.';
    await postStream(`/api/quizzes/${quizId}/ask`, { question }, (event, value) => {
      const v = (value ?? {}) as Record<string, unknown>;
      if (event === 'delta' && typeof v.text === 'string') onText(v.text);
      else if (event === 'done') done = { remaining: Number(v.remaining) || 0, limit: Number(v.limit) || 0, grounded: v.grounded === true, sourceBlockIds: Array.isArray(v.sourceBlockIds) ? v.sourceBlockIds.filter((id): id is string => typeof id === 'string') : [] };
      else if (event === 'error') failed = typeof v.message === 'string' ? v.message : lost;
    }, signal).catch((e: unknown) => {
      // 연결이 안 되거나 끊긴 것(status 0)도 물어보기 칸에서는 같은 안내로
      throw e instanceof ApiError && e.status === 0 ? new ApiError(0, lost) : e;
    });
    if (failed) throw new ApiError(502, failed);
    if (!done) throw new ApiError(0, lost);
    return done;
  },
};

/** 🎧 쌤 목소리 (POST /api/tts) — 같은 쌤 · 같은 글은 누구에게나 같은 파일 */
export const ttsAPI = {
  speak: (text: string, voice: string, speaker: string | undefined, signal?: AbortSignal) => postAudio('/api/tts', speaker ? { text, voice, speaker } : { text, voice }, signal),
};

/** 자유 그룹 (2026-12-12 역할 층) — 볼 수 있는 사람 누구나 */
export const groupAPI = {
  list: () => data(api.get<Data<Row[]>>('/api/groups')),
  create: (name: string) => data(api.post<Data<Row>>('/api/groups', { name })),
  remove: (id: string) => api.delete<void>(`/api/groups/${id}`),
  addMember: (id: string, email: string) => data(api.post<Data<Row>>(`/api/groups/${id}/members`, { email })),
  removeMember: (id: string, userId: string) => api.delete<void>(`/api/groups/${id}/members/${userId}`),
  removeSubject: (id: string, subjectId: string) => api.delete<void>(`/api/groups/${id}/subjects/${subjectId}`),
};

/** 서버가 준 서명 업로드 자리 */
export type Upload = { path: string; token: string };

/** 관리자 쓰기 — 기능별 엔드포인트 */
export const adminAPI = {
  createSubject: (row: Row) => data(api.post<Data<Row>>('/api/admin/subjects', row)),
  /** 🛠 개발자: 모든 과목과 주인 (비공개 포함) */
  listAllSubjects: () => data(api.get<Data<OwnedSubject[]>>('/api/admin/subjects/all')),
  updateSubject: (id: string, patch: Row) => data(api.patch<Data<Row>>(`/api/admin/subjects/${id}`, patch)),
  /** 🛠 관리자: 과목 주인 바꾸기 — 새 주인은 아주대 계정 · 관리자 */
  setSubjectOwner: (id: string, ownerId: string) => data(api.put<Data<Row>>(`/api/admin/subjects/${id}/owner`, { owner_id: ownerId })),
  /** 공개 신청 · 취소 (주인) */
  requestPublish: (id: string) => data(api.post<Data<Row>>(`/api/admin/subjects/${id}/publish-request`)),
  /** 함께 만드는 사람 · 그룹에 넣기 (2026-12-12 역할 층) */
  listMembers: (id: string) => data(api.get<Data<Row[]>>(`/api/admin/subjects/${id}/members`)),
  addMember: (id: string, email: string) => data(api.post<Data<Row>>(`/api/admin/subjects/${id}/members`, { email })),
  removeMember: (id: string, userId: string) => api.delete<void>(`/api/admin/subjects/${id}/members/${userId}`),
  setGroup: (id: string, groupId: string | null) => data(api.put<Data<Row>>(`/api/admin/subjects/${id}/group`, { group_id: groupId })),
  cancelPublishRequest: (id: string) => data(api.delete<Data<Row>>(`/api/admin/subjects/${id}/publish-request`)),
  /** 🛠 관리자: 기다리는 공개 신청 · 승인 · 거절 */
  listPublishRequests: () => data(api.get<Data<PublishRequest[]>>('/api/admin/publish-requests')),
  approvePublish: (id: string) => data(api.post<Data<Row>>(`/api/admin/subjects/${id}/publish/approve`)),
  rejectPublish: (id: string) => data(api.post<Data<Row>>(`/api/admin/subjects/${id}/publish/reject`)),
  setStorageLimit: (id: string, limitMb: number) => data(api.put<Data<Row>>(`/api/admin/subjects/${id}/storage-limit`, { storage_limit_mb: limitMb })),
  subjectStorage: (id: string) => data(api.get<Data<{ usedBytes: number; limitMb: number }>>(`/api/admin/subjects/${id}/storage`)),
  deleteSubject: (id: string) => api.delete<void>(`/api/admin/subjects/${id}`),
  reorderSubjects: (ids: string[]) => api.put<void>('/api/admin/subjects/order', { ids }),
  saveExam: (subjectId: string, row: Row) => data(api.post<Data<Row>>(`/api/admin/subjects/${subjectId}/exams`, row)),
  deleteExam: (id: string) => api.delete<void>(`/api/admin/exams/${id}`),
  saveClassEvent: (subjectId: string, row: Row) => data(api.post<Data<Row>>(`/api/admin/subjects/${subjectId}/class-events`, row)),
  deleteClassEvent: (id: string) => api.delete<void>(`/api/admin/class-events/${id}`),
  saveLecture: (subjectId: string, row: Row) => data(api.post<Data<Row>>(`/api/admin/subjects/${subjectId}/lectures`, row)),
  deleteLecture: (id: string) => api.delete<void>(`/api/admin/lectures/${id}`),
  renameNode: (id: string, label: string) => api.patch<void>(`/api/admin/nodes/${id}`, { label }),
  reorderNodes: (subjectId: string, parentId: string | null, ids: string[]) => api.put<void>(`/api/admin/subjects/${subjectId}/nodes/order`, { parent_id: parentId, ids }),
  deleteNode: (id: string) => api.delete<void>(`/api/admin/nodes/${id}`),
  createPostit: (nodeId: string, row: Row) => data(api.post<Data<Row>>(`/api/admin/nodes/${nodeId}/postits`, row)),
  listRevisions: (blockId: string) => data(api.get<Data<Row[]>>(`/api/admin/blocks/${blockId}/revisions`)),
  saveRevision: (blockId: string, row: Row) => data(api.post<Data<Row>>(`/api/admin/blocks/${blockId}/revisions`, row)),
  deleteBlock: (id: string) => api.delete<void>(`/api/admin/blocks/${id}`),
  retireQuiz: (id: string) => api.post<void>(`/api/admin/quizzes/${id}/retire`),
  listQuizRequests: () => data(api.get<Data<Row[]>>('/api/admin/quiz-requests')),
  // 👁 이 사람으로 보기 (읽기만)
  snapshotAs: (userId: string, subjectId: string) => data(api.get<Data<Record<string, Row[] | Row> | null>>(`/api/admin/users/${userId}/subjects/${subjectId}/snapshot`)),
  recordsAs: (kind: 'marks' | 'notes' | 'edits', userId: string, subjectId: string) => data(api.get<Data<Row[]>>(`/api/admin/users/${userId}/subjects/${subjectId}/${kind}`)),
  reviewQuiz: (id: string, approve: boolean) => api.post<void>(`/api/admin/quizzes/${id}/review`, { approve }),
  listQuizReports: () => data(api.get<Data<Row[]>>('/api/admin/quiz-reports')),
  resolveQuizReport: (id: string, action: string) => api.post<void>(`/api/admin/quiz-reports/${id}/resolve`, { action }),
  applyPlan: (subjectId: string, p: Row) => data(api.post<Data<Row>>(`/api/admin/subjects/${subjectId}/apply`, { p })),
  keptOnReapply: (subjectId: string, body: { blockIds: string[]; nodeIds: string[] }) => data(api.post<Data<{ blocks: string[]; nodes: string[] }>>(`/api/admin/subjects/${subjectId}/kept`, body)),
  undoApplyJob: (jobId: string) => api.post<void>(`/api/admin/apply-jobs/${jobId}/undo`),
  listApplyJobs: (subjectId: string) => data(api.get<Data<Row[]>>(`/api/admin/subjects/${subjectId}/apply-jobs`)),
  materialUploadUrls: (subjectId: string, parts: number, bytes: number) => data(api.post<Data<{ id: string; uploads: Upload[] }>>(`/api/admin/subjects/${subjectId}/materials/upload-urls`, { parts, bytes })),
  createMaterial: (subjectId: string, row: Row) => data(api.post<Data<Row>>(`/api/admin/subjects/${subjectId}/materials`, row)),
  materialPages: (id: string, from: number, to?: number) => data(api.get<Data<MaterialPage[]>>(`/api/admin/materials/${id}/pages`, { query: { from, to } })),
  saveMaterialPages: (id: string, pages: MaterialPage[]) => api.put<void>(`/api/admin/materials/${id}/pages`, { pages }),
  deleteMaterial: (id: string) => api.delete<void>(`/api/admin/materials/${id}`),
  updateMaterial: (id: string, row: Row) => api.patch<void>(`/api/admin/materials/${id}`, row),
  getWorkbench: (subjectId: string) => data(api.get<Data<{ data: Row; updatedAt: string | null }>>(`/api/admin/subjects/${subjectId}/workbench`)),
  saveWorkbench: (subjectId: string, body: Row) => data(api.put<Data<{ updatedAt: string }>>(`/api/admin/subjects/${subjectId}/workbench`, body)),
  assetUploadUrl: (subjectId: string) => data(api.post<Data<Upload & { id: string }>>(`/api/admin/subjects/${subjectId}/assets/upload-url`)),
  createAsset: (subjectId: string, row: Row) => data(api.post<Data<Row>>(`/api/admin/subjects/${subjectId}/assets`, row)),
  assetFillUrl: (assetId: string) => data(api.post<Data<Upload>>(`/api/admin/assets/${assetId}/fill-url`)),
  assetFilled: (assetId: string) => data(api.post<Data<Row>>(`/api/admin/assets/${assetId}/filled`)),
  removeFiles: (subjectId: string, paths: string[]) => (paths.length ? api.post<void>(`/api/admin/subjects/${subjectId}/files/remove`, { paths }) : Promise.resolve()),
};

export default api;
