/** 서버가 다루는 모양. 브라우저 쪽 같은 타입은 src/types/auth.ts */
export type Role = 'admin' | 'user';
export type AccessStatus = 'pending' | 'approved' | 'rejected';

/** public.profiles 한 행 (DB 열 이름 그대로) */
export type ProfileRow = {
  id: string;
  email: string | null;
  display_name: string | null;
  role: Role;
  status: AccessStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

/** 미들웨어가 확인한 요청자. 사용자 id는 여기서만 정한다 (요청 본문의 userId는 믿지 않는다) */
export type AuthContext = {
  id: string;
  email: string | null;
  role: Role;
  status: AccessStatus;
  /** 사용자 토큰 — 이 사람 권한(RLS)으로 DB를 부를 때 쓴다 */
  token: string;
};

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

type Row = Record<string, unknown>;

/** 사용자 토큰으로 부르는 DB 일 — RLS가 그대로 걸려 두 번 막힌다 */
export interface UserData {
  listSubjects(opts: { ownerId?: string; publishedOnly?: boolean }): Promise<Row[]>;
  /** get_snapshot RPC 결과 그대로. 못 읽으면 null */
  getSnapshot(subjectId: string): Promise<Row | null>;
  signFile(path: string, download?: string): Promise<string | null>;
  listMarks(subjectId: string): Promise<Row[]>;
  addMark(row: Row): Promise<Row>;
  deleteMarks(ids: string[]): Promise<void>;
  addAttempt(row: Row): Promise<Row>;
  saveQuizState(row: Row): Promise<Row>;
  listNotes(subjectId: string): Promise<Row[]>;
  createNote(row: Row): Promise<Row>;
  updateNote(id: string, markdown: string): Promise<Row | null>;
  deleteNote(id: string): Promise<void>;
}

/** 관리자 쓰기 (2단계) — 사용자 토큰으로. 표·함수 이름은 라우트에서 허락한 것만 온다 */
export interface AdminData {
  rpc(fn: string, args: Row): Promise<unknown>;
  select(table: string, q: { filters: (readonly [string, string])[]; orders: { col: string; ascending: boolean }[]; select?: string }): Promise<Row[]>;
  insert(table: string, rows: Row[], opts: { upsert: boolean; select?: string }): Promise<Row[]>;
  update(table: string, id: string, patch: Row): Promise<Row | null>;
  remove(table: string, id: string): Promise<void>;
  ownsSubject(subjectId: string, adminId: string): Promise<boolean>;
  uploadUrl(path: string, upsert: boolean): Promise<{ path: string; token: string; signedUrl: string }>;
  removeFiles(paths: string[]): Promise<void>;
}

/** secret 키로 부르는 일 — 토큰 확인·프로필·관리자 일 */
export interface Services {
  verifyToken(token: string): Promise<{ id: string; email: string | null } | null>;
  getProfile(userId: string): Promise<ProfileRow | null>;
  forUser(token: string): UserData;
  forAdmin(token: string): AdminData;
  listAccessRequests(status: AccessStatus | 'all'): Promise<ProfileRow[]>;
  /** review_access_request RPC (한 트랜잭션, 중복 요청이면 changed: false) */
  reviewAccess(reviewerId: string, userId: string, decision: 'approved' | 'rejected'): Promise<{ profile: ProfileRow; changed: boolean }>;
  setPublished(adminId: string, subjectId: string, published: boolean): Promise<Row | null>;
}
