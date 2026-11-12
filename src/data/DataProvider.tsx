/* eslint-disable react-refresh/only-export-components -- 훅과 Provider를 한 파일에 둔다 */
import { QueryClient, QueryClientProvider, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Viewer } from '../types/auth';
import type { Id, SubjectSnapshot, TextMark } from '../types/schema';
import { createAuthService, type AuthService } from './auth';
import { createApi } from './http/api';
import { createHttpPort } from './http/httpPort';
import type { DataPort } from './port';
import { createMockPort } from './mock/mockPort';
import { createSupabasePort } from './supabase';
import { accessToken, getSupabase } from './supabase/client';

const DataContext = createContext<DataPort | null>(null);
const AuthContext = createContext<AuthService | null>(null);

/**
 * 데이터 소스 (VITE_DATA_SOURCE)
 * - mock: 브라우저 IndexedDB. 로그인 없음 (개발·보드)
 * - supabase: 로그인 후 Supabase에 직접 (관리자 혼자 쓸 때)
 * - api: 로그인 후 업무 데이터는 모두 Express API(VITE_API_BASE_URL)로. 열람자(친구)는 이 모드에서만 된다
 */
type Source = { port: DataPort; auth: AuthService | null };

// 앱 전체에 하나만: StrictMode가 초기화를 두 번 불러도 Supabase 로그인 클라이언트가 둘 생기지 않게
let defaultSource: Source | null = null;
function createSource(): Source {
  if (defaultSource) return defaultSource;
  const mode = import.meta.env.VITE_DATA_SOURCE as string | undefined;
  if (mode !== 'supabase' && mode !== 'api') return (defaultSource = { port: createMockPort(), auth: null });
  const sb = getSupabase();
  if (mode === 'supabase') return (defaultSource = { port: createSupabasePort(sb), auth: createAuthService(sb, null) });
  const apiUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (!apiUrl) throw new Error('VITE_DATA_SOURCE=api 인데 .env.local에 VITE_API_BASE_URL이 없습니다.');
  const api = createApi(apiUrl, accessToken);
  const auth = createAuthService(sb, api);
  const port = createHttpPort({
    api,
    role: () => auth.profile()?.role ?? null,
    userId: async () => {
      const s = await auth.session();
      if (!s) throw new Error('로그인이 필요합니다. 다시 로그인해 주세요.');
      return s.user.id;
    },
    // 서버가 준 서명 업로드 토큰으로 Storage에 직접 (원본이 서버를 거치지 않게)
    upload: async (path, token, blob) => {
      const { error } = await sb.storage.from('assets').uploadToSignedUrl(path, token, blob, { contentType: blob.type || 'application/octet-stream' });
      if (error) throw new Error(`파일 올리기: ${error.message}`);
    },
  });
  return (defaultSource = { port, auth });
}

/** port를 넘기면(테스트·보드 ?db=memory) 로그인 없이 그 포트를 쓴다 */
export function DataProvider({ port, children }: { port?: DataPort; children: ReactNode }) {
  const [value] = useState<Source>(() => (port ? { port, auth: null } : createSource()));
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } }));
  return (
    <DataContext.Provider value={value.port}>
      <AuthContext.Provider value={value.auth}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </AuthContext.Provider>
    </DataContext.Provider>
  );
}

/** 로그인 서비스. mock 모드면 null (로그인 관문 없음) */
export function useAuth(): AuthService | null {
  return useContext(AuthContext);
}

const noop = () => () => {};
/** 지금 누구인가 + 고칠 수 있는가. 화면은 canEdit이 false면 편집·🪄·⚔️ 만들기를 숨긴다 */
export function useViewer(): Viewer {
  const auth = useAuth();
  const profile = useSyncExternalStore(auth ? auth.subscribe : noop, () => auth?.profile() ?? null);
  if (!auth) return { profile: null, canEdit: true };
  return { profile, canEdit: profile?.role === 'admin' && profile.status === 'approved' };
}

/** UI가 데이터에 접근하는 유일한 길 */
export function useData(): DataPort {
  const port = useContext(DataContext);
  if (!port) throw new Error('DataProvider 밖에서 useData를 썼습니다.');
  return port;
}

export const queryKeys = {
  subjects: ['subjects'] as const,
  snapshot: (subjectId: Id) => ['snapshot', subjectId] as const,
  jobs: (subjectId: Id) => ['jobs', subjectId] as const,
  marks: (subjectId: Id) => ['marks', subjectId] as const,
};

/** 펜툴 표시(형광펜·밑줄). 스냅샷과 따로 읽어 칠할 때마다 과목 전체를 다시 받지 않는다 */
export function useMarks(subjectId: Id) {
  const port = useData();
  const client = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.marks(subjectId), queryFn: () => port.listMarks(subjectId) });
  const refresh = () => client.invalidateQueries({ queryKey: queryKeys.marks(subjectId) });
  return {
    marks: query.data ?? [],
    add: async (input: Omit<TextMark, 'id' | 'userId' | 'createdAt'>) => { await port.addMark(input); await refresh(); },
    remove: async (ids: Id[]) => { await port.deleteMarks(ids); await refresh(); },
  };
}

export function useSubjects() {
  const port = useData();
  return useQuery({ queryKey: queryKeys.subjects, queryFn: () => port.listSubjects() });
}

/** 과목 하나의 전체 데이터. 쓰기 후에는 useRefreshSubject()로 다시 읽는다 */
export function useSubjectSnapshot(subjectId: Id | null) {
  const port = useData();
  return useQuery({
    queryKey: queryKeys.snapshot(subjectId ?? ''),
    queryFn: () => port.getSnapshot(subjectId!),
    enabled: subjectId !== null,
  });
}

/** 홈: 모든 과목의 스냅샷. 아직 못 읽은 과목은 빠진다 */
export function useAllSnapshots(): { snapshots: SubjectSnapshot[]; pending: boolean } {
  const port = useData();
  const { data: subjects = [], isPending } = useSubjects();
  const results = useQueries({
    queries: subjects.map((s) => ({ queryKey: queryKeys.snapshot(s.id), queryFn: () => port.getSnapshot(s.id) })),
  });
  return {
    snapshots: results.flatMap((r) => (r.data ? [r.data] : [])),
    pending: isPending || results.some((r) => r.isPending),
  };
}

/** 그림 key → 화면용 URL */
export function useAssetUrls(subjectId: Id | null): Map<string, string> {
  const port = useData();
  const { data: snap } = useSubjectSnapshot(subjectId);
  const { data } = useQuery({
    // 빈 그림 자리에 파일을 넣으면 경로가 바뀌므로 경로까지 키에 넣는다. 빈 자리는 지도에 넣지 않는다
    queryKey: ['assetUrls', subjectId, snap?.assets.map((a) => `${a.id}:${a.storagePath}`).join(',')],
    queryFn: async () =>
      new Map((await Promise.all(snap!.assets.map(async (a) => [a.key, await port.getAssetUrl(a)] as const))).filter(([, url]) => url)),
    enabled: !!snap,
  });
  return data ?? new Map();
}

export function useRefreshSubject() {
  const client = useQueryClient();
  return (subjectId: Id) =>
    Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.snapshot(subjectId) }),
      client.invalidateQueries({ queryKey: queryKeys.jobs(subjectId) }),
      client.invalidateQueries({ queryKey: queryKeys.subjects }),
    ]);
}
