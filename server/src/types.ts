/** 서버가 다루는 모양. 브라우저 쪽 같은 타입은 src/types/auth.ts */
export type Role = 'admin' | 'user';
export type AccessStatus = 'pending' | 'approved' | 'rejected';
export type Row = Record<string, unknown>;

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
};

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

/** 거르기: 값이 배열이면 "그 중 하나"(in), 아니면 같음(eq) */
export type Filters = Record<string, string | number | boolean | null | string[]>;

/**
 * DB 저장소 — 모두 secret 키로 부른다(RLS를 건너뛴다). 그래서 누가 무엇을 할 수 있는지는 라우트(컨트롤러)가 먼저 정한다.
 * 표 이름·열 이름은 라우트 코드가 정한 것만 들어온다(요청에서 그대로 받지 않는다).
 */
export interface Repo {
  verifyToken(token: string): Promise<{ id: string; email: string | null } | null>;
  find(table: string, filters: Filters, opts?: { select?: string; order?: { col: string; ascending?: boolean }[] }): Promise<Row[]>;
  insert(table: string, rows: Row[], opts?: { upsert?: boolean; select?: string }): Promise<Row[]>;
  update(table: string, filters: Filters, patch: Row): Promise<Row[]>;
  remove(table: string, filters: Filters): Promise<void>;
  /** DB 함수를 그대로 */
  rpc(fn: string, args: Row): Promise<unknown>;
  /** DB 함수를 "그 사용자로" (run_as_user: auth.uid() = userId) */
  rpcAs(userId: string, fn: string, args: Row): Promise<unknown>;
  signUrl(path: string, download?: string): Promise<string | null>;
  uploadUrl(path: string, upsert: boolean): Promise<{ path: string; token: string }>;
  removeFiles(paths: string[]): Promise<void>;
}
