/**
 * Express API 클라이언트 (server/). 모든 요청에 Authorization: Bearer <supabase access token>.
 * 서버는 DB 행(snake_case)을 그대로 주고, 여기서 앱 타입(camelCase)으로 바꾼다.
 */
import type { Profile, UserNote } from '../../types/auth';
import type { Id } from '../../types/schema';
import { fromRow, fromRows, toRow } from '../supabase/rows';

type Row = Record<string, unknown>;

/** status: 401 로그인 필요 · 403 권한 없음(code: pending/rejected/not_admin…) */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export type Api = ReturnType<typeof createApi>;
/** 서버가 준 서명 업로드 자리 */
export type Upload = { path: string; token: string };

export function createApi(baseUrl: string, getToken: () => Promise<string | null>, fetchFn: typeof fetch = (...a) => fetch(...a)) {
  const base = baseUrl.replace(/\/$/, '');

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await getToken();
    if (!token) throw new ApiError(401, 'unauthenticated', '로그인이 필요합니다.');
    let res: Response;
    try {
      res = await fetchFn(`${base}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, 'network', '서버에 연결하지 못했습니다. 잠시 뒤 다시 해 주세요.');
    }
    if (res.status === 204) return undefined as T;
    const json = (await res.json().catch(() => null)) as (T & { error?: { code: string; message: string } }) | null;
    if (!res.ok) throw new ApiError(res.status, json?.error?.code ?? 'error', json?.error?.message ?? `요청 실패 (${res.status})`);
    return json as T;
  }

  return {
    async me(): Promise<Profile | null> {
      const { profile } = await call<{ profile: Row | null }>('GET', '/api/auth/me');
      return profile ? fromRow<Profile>(profile) : null;
    },

    // 열람
    async listSubjects<T>(): Promise<T[]> {
      return fromRows<T>((await call<{ subjects: Row[] }>('GET', '/api/subjects')).subjects);
    },
    /** get_snapshot 결과 그대로 (snapshotFromRaw로 바꾼다) */
    async snapshot(subjectId: Id): Promise<Record<string, Row[] | Row> | null> {
      return (await call<{ snapshot: Record<string, Row[] | Row> | null }>('GET', `/api/subjects/${subjectId}/snapshot`)).snapshot;
    },
    async signedUrl(subjectId: Id, path: string, download?: string): Promise<string> {
      return (await call<{ url: string }>('POST', `/api/subjects/${subjectId}/signed-url`, { path, download })).url;
    },

    // 자기 기록
    async listMarks<T>(subjectId: Id): Promise<T[]> {
      return fromRows<T>((await call<{ marks: Row[] }>('GET', `/api/subjects/${subjectId}/marks`)).marks);
    },
    async addMark<T>(subjectId: Id, input: object): Promise<T> {
      return fromRow<T>((await call<{ mark: Row }>('POST', `/api/subjects/${subjectId}/marks`, toRow(input))).mark);
    },
    async deleteMarks(ids: Id[]): Promise<void> {
      await call('DELETE', '/api/marks', { ids });
    },
    async addAttempt<T>(input: object): Promise<T> {
      return fromRow<T>((await call<{ attempt: Row }>('POST', '/api/attempts', toRow(input))).attempt);
    },
    async saveQuizState<T>(quizId: Id, input: { bookmarked?: boolean; feedbackMemo?: string }): Promise<T> {
      return fromRow<T>((await call<{ state: Row }>('PUT', `/api/quiz-states/${quizId}`, toRow(input))).state);
    },
    async listNotes(subjectId: Id): Promise<UserNote[]> {
      return fromRows<UserNote>((await call<{ notes: Row[] }>('GET', `/api/subjects/${subjectId}/notes`)).notes);
    },
    async createNote(subjectId: Id, input: { nodeId?: Id | null; blockId?: Id | null; markdown: string }): Promise<UserNote> {
      return fromRow<UserNote>((await call<{ note: Row }>('POST', `/api/subjects/${subjectId}/notes`, toRow(input))).note);
    },
    async updateNote(id: Id, markdown: string): Promise<UserNote> {
      return fromRow<UserNote>((await call<{ note: Row }>('PATCH', `/api/notes/${id}`, { markdown })).note);
    },
    async deleteNote(id: Id): Promise<void> {
      await call('DELETE', `/api/notes/${id}`);
    },

    // 관리자 쓰기 (2단계) — 기능별 엔드포인트. 행은 DB 모양(snake_case) 그대로 주고받는다
    admin: {
      createSubject: async (row: Row) => (await call<{ subject: Row }>('POST', '/api/admin/subjects', row)).subject,
      updateSubject: async (id: Id, patch: Row) => (await call<{ subject: Row }>('PATCH', `/api/admin/subjects/${id}`, patch)).subject,
      deleteSubject: (id: Id) => call<void>('DELETE', `/api/admin/subjects/${id}`),
      reorderSubjects: (ids: Id[]) => call<void>('PUT', '/api/admin/subjects/order', { ids }),
      saveExam: async (subjectId: Id, row: Row) => (await call<{ row: Row }>('POST', `/api/admin/subjects/${subjectId}/exams`, row)).row,
      deleteExam: (id: Id) => call<void>('DELETE', `/api/admin/exams/${id}`),
      saveClassEvent: async (subjectId: Id, row: Row) => (await call<{ row: Row }>('POST', `/api/admin/subjects/${subjectId}/class-events`, row)).row,
      deleteClassEvent: (id: Id) => call<void>('DELETE', `/api/admin/class-events/${id}`),
      renameNode: (id: Id, label: string) => call<void>('PATCH', `/api/admin/nodes/${id}`, { label }),
      deleteNode: (id: Id) => call<void>('DELETE', `/api/admin/nodes/${id}`),
      listRevisions: async (blockId: Id) => (await call<{ revisions: Row[] }>('GET', `/api/admin/blocks/${blockId}/revisions`)).revisions,
      saveRevision: async (blockId: Id, body: Row) => (await call<{ revision: Row }>('POST', `/api/admin/blocks/${blockId}/revisions`, body)).revision,
      createPostit: async (nodeId: Id, body: Row) => (await call<{ block: Row }>('POST', `/api/admin/nodes/${nodeId}/postits`, body)).block,
      deleteBlock: (id: Id) => call<void>('DELETE', `/api/admin/blocks/${id}`),
      retireQuiz: (id: Id) => call<void>('POST', `/api/admin/quizzes/${id}/retire`),
      saveLecture: async (subjectId: Id, row: Row) => (await call<{ lecture: Row }>('POST', `/api/admin/subjects/${subjectId}/lectures`, row)).lecture,
      deleteLecture: (id: Id) => call<void>('DELETE', `/api/admin/lectures/${id}`),
      apply: async (subjectId: Id, p: Row) => (await call<{ job: Row }>('POST', `/api/admin/subjects/${subjectId}/apply`, { p })).job,
      undoApply: (jobId: Id) => call<void>('POST', `/api/admin/apply-jobs/${jobId}/undo`),
      listApplyJobs: async (subjectId: Id) => (await call<{ jobs: Row[] }>('GET', `/api/admin/subjects/${subjectId}/apply-jobs`)).jobs,
      // 자료·그림: ① 올릴 곳 → ② Storage에 직접 → ③ 행
      materialUploads: (subjectId: Id, parts: number) => call<{ id: Id; uploads: Upload[] }>('POST', `/api/admin/subjects/${subjectId}/materials/upload-urls`, { parts }),
      saveMaterial: async (subjectId: Id, row: Row) => (await call<{ material: Row }>('POST', `/api/admin/subjects/${subjectId}/materials`, row)).material,
      materialPages: async (id: Id, from: number, to?: number) =>
        (await call<{ pages: { page: number; text: string }[] }>('GET', `/api/admin/materials/${id}/pages?from=${from}${to === undefined ? '' : `&to=${to}`}`)).pages,
      deleteMaterial: (id: Id) => call<void>('DELETE', `/api/admin/materials/${id}`),
      assetUpload: (subjectId: Id) => call<Upload & { id: Id }>('POST', `/api/admin/subjects/${subjectId}/assets/upload-url`),
      saveAsset: async (subjectId: Id, body: { id: Id; key: string; caption?: string }) => (await call<{ asset: Row }>('POST', `/api/admin/subjects/${subjectId}/assets`, body)).asset,
      assetFillUpload: (assetId: Id) => call<Upload>('POST', `/api/admin/assets/${assetId}/fill-url`),
      assetFilled: async (assetId: Id) => (await call<{ asset: Row }>('POST', `/api/admin/assets/${assetId}/filled`)).asset,
      removeFiles: (subjectId: Id, paths: string[]) => (paths.length ? call<void>('POST', `/api/admin/subjects/${subjectId}/files/remove`, { paths }) : Promise.resolve()),
    },

    // 관리자
    async listAccessRequests(status: 'pending' | 'approved' | 'rejected' | 'all' = 'pending'): Promise<Profile[]> {
      return fromRows<Profile>((await call<{ requests: Row[] }>('GET', `/api/admin/access-requests?status=${status}`)).requests);
    },
    async review(userId: Id, action: 'approve' | 'reject'): Promise<{ profile: Profile; changed: boolean }> {
      const r = await call<{ profile: Row; changed: boolean }>('POST', `/api/admin/users/${userId}/${action}`);
      return { profile: fromRow<Profile>(r.profile), changed: r.changed };
    },
    async setPublished<T>(subjectId: Id, published: boolean): Promise<T> {
      return fromRow<T>((await call<{ subject: Row }>('PATCH', `/api/admin/subjects/${subjectId}`, { published })).subject);
    },
  };
}
