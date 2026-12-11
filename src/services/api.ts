/**
 * Express API 요청 (8주차 client의 services/api.jsx). 실습은 axios, 여기서는 fetch로 같은 일을 한다(의존성 추가 없이).
 * - api: 매 요청 Authorization: Bearer <Supabase access token>
 * - publicApi: 토큰 없이 (공급자 상태 등)
 */
import { apiUrl } from '../config/environment';
import { supabase } from '../config/supabase';
import type { AccessRequest } from '../types/auth';
import type { MaterialPage } from '../types/schema';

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
