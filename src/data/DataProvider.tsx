/* eslint-disable react-refresh/only-export-components -- 훅과 Provider를 한 파일에 둔다 */
import { QueryClient, QueryClientProvider, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { requireSupabase } from '../config/supabase';
import type { Id, NoteAnchor, SubjectSnapshot, TextMark } from '../types/schema';
import { createHttpPort } from './http/httpPort';
import type { DataPort } from './port';
import { trackBusy } from './busy';
import { createMockPort } from './mock/mockPort';

const DataContext = createContext<DataPort | null>(null);

/**
 * 데이터 소스 (VITE_DATA_SOURCE)
 * - mock: 브라우저 IndexedDB. 로그인 없음 (개발·보드)
 * - api: 로그인(src/contexts/AuthContext) 후 업무 데이터는 모두 Express API(VITE_API_BASE_URL)로 — 8주차 실습 구조
 */
export const dataSource = (): 'mock' | 'api' => {
  const mode = import.meta.env.VITE_DATA_SOURCE as string | undefined;
  return mode === 'api' ? 'api' : 'mock';
};

// 앱 전체에 하나만: StrictMode가 초기화를 두 번 불러도 둘 생기지 않게
let defaultPort: DataPort | null = null;
function createPort(): DataPort {
  if (defaultPort) return defaultPort;
  const mode = dataSource();
  if (mode === 'mock') return (defaultPort = createMockPort());
  const sb = requireSupabase();
  return (defaultPort = createHttpPort({
    userId: async () => {
      const { data } = await sb.auth.getSession();
      if (!data.session) throw new Error('로그인이 필요합니다. 다시 로그인해 주세요.');
      return data.session.user.id;
    },
    // 서버가 준 서명 업로드 토큰으로 Storage에 직접 (원본이 서버를 거치지 않게)
    upload: async (path, token, blob) => {
      const { error } = await sb.storage.from('assets').uploadToSignedUrl(path, token, blob, { contentType: blob.type || 'application/octet-stream' });
      if (error) throw new Error(`파일 올리기: ${error.message}`);
    },
  }));
}

/** port를 넘기면(테스트·보드 ?db=memory) 그 포트를 쓴다 */
export function DataProvider({ port, children }: { port?: DataPort; children: ReactNode }) {
  const [value] = useState<DataPort>(() => trackBusy(port ?? createPort()));
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } }));
  return (
    <DataContext.Provider value={value}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </DataContext.Provider>
  );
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
  notes: (subjectId: Id) => ['notes', subjectId] as const,
};

/** 내 포스트잇(개인 메모). 스냅샷과 따로 — 사용자 기록이라 과목 콘텐츠와 섞지 않는다 */
export function useNotes(subjectId: Id) {
  const port = useData();
  const client = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.notes(subjectId), queryFn: () => port.listNotes(subjectId) });
  const refresh = () => client.invalidateQueries({ queryKey: queryKeys.notes(subjectId) });
  return {
    notes: query.data ?? [],
    add: async (nodeId: Id, markdown: string, anchor?: NoteAnchor, mediaPaths?: string[]) => { await port.addNote({ subjectId, nodeId, markdown, anchor, mediaPaths }); await refresh(); },
    update: async (id: Id, patch: { markdown?: string; mediaPaths?: string[] }) => { await port.updateNote(id, patch); await refresh(); },
    /** 그림을 올리고 경로를 돌려준다 (메모에 붙이는 건 add·update) */
    uploadImage: (blob: Blob) => port.uploadNoteImage(subjectId, blob),
    remove: async (id: Id) => { await port.deleteNote(id); await refresh(); },
  };
}

/** 포스트잇 그림 경로 → 화면용 URL. 서명 URL은 1시간짜리라 30분마다 새로 받는다. 못 받은 그림은 지도에 없다 */
export function useNoteImageUrls(subjectId: Id, paths: string[]): Map<string, string> {
  const port = useData();
  const results = useQueries({
    queries: paths.map((p) => ({ queryKey: ['note-image', p], queryFn: () => port.getNoteImageUrl(subjectId, p), staleTime: 30 * 60_000 })),
  });
  const map = new Map<string, string>();
  results.forEach((r, i) => { if (r.data) map.set(paths[i]!, r.data); });
  return map;
}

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
