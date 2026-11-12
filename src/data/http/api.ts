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

    // 관리자 쓰기 (2단계) — 행·인자는 DB 모양(snake_case) 그대로
    async rpc<T = unknown>(fn: string, args: Row): Promise<T> {
      return (await call<{ data: T }>('POST', `/api/admin/rpc/${fn}`, args)).data;
    },
    async rows(table: string, query: Record<string, string> = {}): Promise<Row[]> {
      const qs = new URLSearchParams(query).toString();
      return (await call<{ rows: Row[] }>('GET', `/api/admin/rows/${table}${qs ? `?${qs}` : ''}`)).rows;
    },
    async insertRows(table: string, rows: Row | Row[], opts: { upsert?: boolean; select?: string } = {}): Promise<Row[]> {
      return (await call<{ rows: Row[] }>('POST', `/api/admin/rows/${table}`, { rows, ...opts })).rows;
    },
    async updateRow(table: string, id: Id, patch: Row): Promise<Row> {
      return (await call<{ row: Row }>('PATCH', `/api/admin/rows/${table}/${id}`, patch)).row;
    },
    async deleteRow(table: string, id: Id): Promise<void> {
      await call('DELETE', `/api/admin/rows/${table}/${id}`);
    },
    async uploadUrl(path: string, upsert = false): Promise<{ path: string; token: string }> {
      return call('POST', '/api/admin/storage/upload-url', { path, upsert });
    },
    async removeFiles(paths: string[]): Promise<void> {
      if (paths.length) await call('POST', '/api/admin/storage/remove', { paths });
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
