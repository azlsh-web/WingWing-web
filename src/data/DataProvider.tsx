/* eslint-disable react-refresh/only-export-components -- 훅과 Provider를 한 파일에 둔다 */
import { QueryClient, QueryClientProvider, useQueries, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { SPLIT_QUIZ_BODIES } from '../app/features';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { requireSupabase } from '../config/supabase';
import type { Asset, Id, MarkColor, NoteAnchor, NotePlace, QuizAttempt, QuizMemo, QuizUserState, SubjectSnapshot, TextEdit, TextEditTarget, UserNote } from '../types/schema';
import { createHttpPort } from './http/httpPort';
import type { AskDone, Billing, DataPort, NotePatch, QuizBody, StudySnapshot } from './port';
import { hasBody } from './quizBodies';
import { trackBusy } from './busy';
import { markOps } from './markOps';
import { orWhole, retrySubject } from './retry';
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
    upload: async (path, token, blob, contentType) => {
      const { error } = await sb.storage.from('assets').uploadToSignedUrl(path, token, blob, { contentType });
      if (error) throw new Error(`파일 올리기: ${error.message}`);
    },
  }));
}

/**
 * 받은 데이터를 이만큼은 새것으로 본다. 30초였을 때 창을 오갈 때마다 과목 전체(약 480kB)를 다시 받아 느렸다(2026-11-23).
 * 내 기록은 누를 때 캐시를 바로 고치고(usePatchSnapshot·useMarks·useNotes), 남이 바꾼 내용은 5분 안에 따라온다.
 */
const STALE_MS = 5 * 60_000;

/** port를 넘기면(테스트·보드 ?db=memory) 그 포트를 쓴다 */
export function DataProvider({ port, children }: { port?: DataPort; children: ReactNode }) {
  const [value] = useState<DataPort>(() => trackBusy(port ?? createPort()));
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: STALE_MS } } }));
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
  /** subjects 아래에 둔다 — 과목 목록을 다시 읽는 곳(useRefreshSubject 등)에서 함께 다시 읽힌다 */
  calendars: ['subjects', 'calendars'] as const,
  /** 홈 요약(내 풀이 줄). 단원 id가 바뀌면 다시 받는다 */
  homeStats: (unitIds: Id[]) => ['home-stats', ...unitIds] as const,
  snapshot: (subjectId: Id) => ['snapshot', subjectId] as const,
  /** 과목 화면이 먼저 받는 것(문제 본문 없음) · 뒤이어 받는 문제 본문 */
  study: (subjectId: Id) => ['study', subjectId] as const,
  quizBodies: (subjectId: Id) => ['quiz-bodies', subjectId] as const,
  jobs: (subjectId: Id) => ['jobs', subjectId] as const,
  marks: (subjectId: Id) => ['marks', subjectId] as const,
  notes: (subjectId: Id) => ['notes', subjectId] as const,
  edits: (subjectId: Id) => ['edits', subjectId] as const,
  billing: ['billing'] as const,
};

/** 내 포스트잇(개인 메모). 스냅샷과 따로 — 사용자 기록이라 과목 콘텐츠와 섞지 않는다 */
export function useNotes(subjectId: Id) {
  const port = useData();
  const client = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.notes(subjectId), queryFn: () => port.listNotes(subjectId) });
  const key = queryKeys.notes(subjectId);
  // 저장 뒤 다시 받아 오지 않고, 서버가 돌려준 값을 바로 목록에 반영한다 (입력 → 화면까지 왕복 한 번 덜)
  const edit = (fn: (list: UserNote[]) => UserNote[]) => client.setQueryData<UserNote[]>(key, (list) => fn(list ?? []));
  return {
    notes: query.data ?? [],
    /** 만든 포스트잇을 돌려준다 (새 id로 펼침·자리를 이어 받게) */
    add: async (nodeId: Id, markdown: string, anchor?: NoteAnchor, mediaPaths?: string[], color?: MarkColor, place?: NotePlace) => {
      const made = await port.addNote({ subjectId, nodeId, markdown, anchor, mediaPaths, color, place });
      edit((list) => [...list.filter((n) => n.id !== made.id), made]);
      return made;
    },
    update: async (id: Id, patch: NotePatch) => {
      // 색·놓은 자리처럼 바로 보여야 하는 칸은 먼저 화면에 반영하고, 못 저장하면 되돌린다
      const before = client.getQueryData<UserNote[]>(key);
      const { color, place } = patch;
      if (color || place) edit((list) => list.map((n) => (n.id === id ? { ...n, ...(color && { color }), ...(place && { place }) } : n)));
      try {
        const saved = await port.updateNote(id, patch);
        edit((list) => list.map((n) => (n.id === id ? saved : n)));
      } catch (e) { client.setQueryData(key, before); throw e; }
    },
    /** 그림을 올리고 경로를 돌려준다 (메모에 붙이는 건 add·update) */
    uploadImage: (blob: Blob) => port.uploadNoteImage(subjectId, blob),
    remove: async (id: Id) => {
      const before = client.getQueryData<UserNote[]>(key);
      edit((list) => list.filter((n) => n.id !== id)); // 지우기는 먼저 화면에서 치운다
      try { await port.deleteNote(id); } catch (e) { client.setQueryData(key, before); throw e; }
    },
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
  return { marks: query.data ?? [], ...markOps(client, queryKeys.marks(subjectId), port) };
}

/** ✏️ 내 화면 글. 저장하면 캐시를 바로 고친다 (과목 전체는 다시 받지 않는다) */
export function useTextEdits(subjectId: Id) {
  const port = useData();
  const client = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.edits(subjectId), queryFn: () => port.listTextEdits(subjectId) });
  const save = useCallback(async (target: TextEditTarget, text: string) => {
    const made = await port.saveTextEdit(subjectId, target, text);
    client.setQueryData<TextEdit[]>(queryKeys.edits(subjectId), (list) => [...(list ?? []).filter((e) => !same(target)(e)), made]);
  }, [port, client, subjectId]);
  const revert = useCallback(async (target: TextEditTarget) => {
    await port.deleteTextEdit(subjectId, target);
    client.setQueryData<TextEdit[]>(queryKeys.edits(subjectId), (list) => (list ?? []).filter((e) => !same(target)(e)));
  }, [port, client, subjectId]);
  // 빈 목록도 같은 배열 — 과목 화면이 덮은 사본을 매번 다시 만들지 않게
  return { edits: query.data ?? NO_EDITS, save, revert };
}
const NO_EDITS: TextEdit[] = [];
const same = (t: TextEditTarget) => (e: TextEdit) => (t.blockId ? e.blockId === t.blockId : e.nodeId === t.nodeId);

/** 요금제 표 · 내 요금제 · 오늘 AI를 몇 번 썼나. 숫자는 서버가 준 것만 쓴다 */
export function useBilling(enabled = true) {
  const port = useData();
  return useQuery({ queryKey: queryKeys.billing, queryFn: () => port.getBilling(), staleTime: 60_000, enabled });
}
/** 답을 받은 뒤: 서버가 알려 준 남은 횟수로 캐시를 고친다 (요금제를 통째로 다시 받지 않는다) */
export function usePatchAiUse() {
  const client = useQueryClient();
  return (done: AskDone) => client.setQueryData<Billing>(queryKeys.billing, (b) => (b ? { ...b, ai: { ...b.ai, limit: done.limit, usedToday: Math.max(0, done.limit - done.remaining) } } : b));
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
    retry: retrySubject,
  });
}

/** 홈: 과목마다 카드 · 달력에 필요한 것만 (과목 전체는 열 때 useSubjectSnapshot) */
export function useSubjectCalendars() {
  const port = useData();
  return useQuery({ queryKey: queryKeys.calendars, queryFn: () => port.listSubjectCalendars() });
}

/**
 * 홈 요약: 과목마다 지금 쓰는 문제와 내 풀이 줄 + 지난번 보던 단원 이름. 과목 화면에서 풀고 돌아오면 다시 받는다(staleTime 0) —
 * 방금 푼 문제가 홈 숫자에 바로 보여야 한다. 실패해도 홈은 그대로 뜬다(숫자 칸만 빈다) — 다시 시도하지 않는다
 */
export function useHomeStats(unitIds: Id[]) {
  const port = useData();
  return useQuery({ queryKey: queryKeys.homeStats(unitIds), queryFn: () => port.getHomeStats(unitIds), staleTime: 0, retry: false });
}

/** 개발자 화면: 모든 과목의 스냅샷. 아직 못 읽은 과목은 빠진다 */
export function useAllSnapshots(): { snapshots: SubjectSnapshot[]; pending: boolean } {
  const port = useData();
  const { data: subjects = [], isPending } = useSubjects();
  const results = useQueries({
    queries: subjects.map((s) => ({ queryKey: queryKeys.snapshot(s.id), queryFn: () => port.getSnapshot(s.id), retry: retrySubject })),
  });
  return {
    snapshots: results.flatMap((r) => (r.data ? [r.data] : [])),
    pending: isPending || results.some((r) => r.isPending),
  };
}

/** 과목 화면의 첫 받기. 나눠 받기를 끄면(SPLIT_QUIZ_BODIES) 예전 그대로 getSnapshot · 같은 캐시 */
function studyOptions(port: DataPort, client: QueryClient, subjectId: Id): { queryKey: QueryKey; queryFn: () => Promise<StudySnapshot>; retry: false | typeof retrySubject } {
  if (!SPLIT_QUIZ_BODIES) {
    return { queryKey: queryKeys.snapshot(subjectId), queryFn: (): Promise<StudySnapshot> => port.getSnapshot(subjectId), retry: retrySubject };
  }
  return {
    queryKey: queryKeys.study(subjectId),
    queryFn: async (): Promise<StudySnapshot> => {
      const study = await orWhole<StudySnapshot>(port.getStudySnapshot(subjectId), () => port.getSnapshot(subjectId));
      // 대신 받은 전체(또는 새 주소를 모르는 예전 서버)면 본문이 이미 있다 — 따로 받지 않는다
      if (study.quizzes.length && study.quizzes.every(hasBody)) client.setQueryData<QuizBody[]>(queryKeys.quizBodies(subjectId), study.quizzes);
      return study;
    },
    // 대신 받기(getSnapshot)가 곧 한 번의 재시도다 — 자동 재시도까지 하면 느린 서버에 무거운 요청이 겹친다
    retry: false,
  };
}

/** 과목 화면 · 탭 제목용: 문제 본문 없이 먼저 받는다. 고치는 화면(🪄 · ✎)은 useSubjectSnapshot */
export function useStudySnapshot(subjectId: Id | null) {
  const port = useData();
  const client = useQueryClient();
  return useQuery({ ...studyOptions(port, client, subjectId ?? ''), enabled: !!subjectId });
}

/** 홈 카드에 머물 때 미리 받기 — 과목 화면이 여는 것과 같은 캐시 */
export function usePrefetchStudy() {
  const port = useData();
  const client = useQueryClient();
  return useCallback((subjectId: Id) => client.prefetchQuery(studyOptions(port, client, subjectId)), [port, client]);
}

/**
 * 문제 본문: study(글 · 목차)를 그린 뒤에 받는다. 오기 전에는 bodies가 없다 — 빈 값으로 채우지 않는다.
 * 나눠 받기를 끄면 study가 전체라 거기 든 것을 그대로 준다
 */
export function useQuizBodies(subjectId: Id, study: StudySnapshot | undefined): { bodies: QuizBody[] | undefined; isError: boolean; refetch: () => void } {
  const port = useData();
  const split = SPLIT_QUIZ_BODIES;
  const query = useQuery({
    queryKey: queryKeys.quizBodies(subjectId),
    queryFn: () => orWhole<QuizBody[]>(port.getQuizBodies(subjectId), async () => (await port.getSnapshot(subjectId)).quizzes),
    enabled: split && !!study,
    retry: false, // 위와 같은 까닭. 못 받으면 [다시 시도]
  });
  const whole = !split && study?.quizzes.every(hasBody) ? study.quizzes : undefined;
  return { bodies: split ? query.data : whole, isError: query.isError && !query.data, refetch: () => void query.refetch() };
}

/** 서버에 한 번에 달라고 하는 그림 수 (httpPort의 묶음 · 서버 signedUrls 상한과 같다) */
const ASSET_CHUNK = 300;
const NO_URLS = new Map<string, string>();
/** 묶음마다 온 지도를 하나로. 바깥에 두어 같은 결과면 같은 Map — 화면이 괜히 다시 그려지지 않게 */
function mergeUrls(results: { data?: Map<string, string> }[]): Map<string, string> {
  const got = results.flatMap((r) => (r.data ? [r.data] : []));
  return got.length ? new Map(got.flatMap((m) => [...m])) : NO_URLS;
}

/** 그림 key → 화면용 URL. 그림이 많은 과목(2천 장)은 묶음마다 따로 받아 온 것부터 보인다 */
export function useAssetUrls(subjectId: Id | null, assets: Asset[] = []): Map<string, string> {
  const port = useData();
  const chunks = Array.from({ length: Math.ceil(assets.length / ASSET_CHUNK) }, (_, i) => assets.slice(i * ASSET_CHUNK, (i + 1) * ASSET_CHUNK));
  return useQueries({
    queries: chunks.map((part) => ({
      // 빈 그림 자리에 파일을 넣으면 경로가 바뀌므로 경로까지 키에 넣는다. 빈 자리는 지도에 넣지 않는다
      queryKey: ['assetUrls', subjectId, part.map((a) => `${a.id}:${a.storagePath}`).join(',')],
      queryFn: async () =>
        new Map((await Promise.all(part.map(async (a) => [a.key, await port.getAssetUrl(a)] as const))).filter(([, url]) => url)),
    })),
    combine: mergeUrls,
  });
}

/**
 * 과목 전체를 다시 받지 않고 캐시의 내 기록만 고친다 — 답 고르기·⭐·메모처럼 자주 누르는 것.
 * 서버가 돌려준 행을 넣으므로 다시 받은 것과 같다. (전체를 다시 받으면 약 480kB라 누를 때마다 2초씩 걸렸다)
 */
export function usePatchSnapshot() {
  const client = useQueryClient();
  type Records = Pick<SubjectSnapshot, 'attempts' | 'quizStates' | 'quizMemos'>;
  // 전체(🪄 · ✎)와 과목 화면(study) 두 캐시의 내 기록을 함께 고친다
  const edit = (subjectId: Id, fn: (s: Records) => Partial<Records>) => {
    const apply = <T extends Records>(s: T | undefined) => (s ? { ...s, ...fn(s) } : s);
    client.setQueryData<SubjectSnapshot>(queryKeys.snapshot(subjectId), apply);
    client.setQueryData<StudySnapshot>(queryKeys.study(subjectId), apply);
  };
  return {
    addAttempt: (subjectId: Id, row: QuizAttempt) => edit(subjectId, (s) => ({ attempts: [...s.attempts.filter((a) => a.id !== row.id), row] })),
    setQuizState: (subjectId: Id, row: QuizUserState) => edit(subjectId, (s) => ({ quizStates: [...s.quizStates.filter((q) => q.quizId !== row.quizId), row] })),
    setQuizMemo: (subjectId: Id, row: QuizMemo) => edit(subjectId, (s) => ({ quizMemos: [...(s.quizMemos ?? []).filter((m) => m.id !== row.id), row] })),
    removeQuizMemo: (subjectId: Id, id: Id) => edit(subjectId, (s) => ({ quizMemos: (s.quizMemos ?? []).filter((m) => m.id !== id) })),
    /** 저장에 실패했을 때 누르기 전 상태로 (전에 없었으면 지운다) */
    restoreQuizState: (subjectId: Id, quizId: Id, prev: QuizUserState | undefined) =>
      edit(subjectId, (s) => ({ quizStates: [...s.quizStates.filter((q) => q.quizId !== quizId), ...(prev ? [prev] : [])] })),
  };
}

export function useRefreshSubject() {
  const client = useQueryClient();
  return (subjectId: Id) =>
    Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.snapshot(subjectId) }),
      client.invalidateQueries({ queryKey: queryKeys.study(subjectId) }),
      client.invalidateQueries({ queryKey: queryKeys.quizBodies(subjectId) }),
      client.invalidateQueries({ queryKey: queryKeys.jobs(subjectId) }),
      client.invalidateQueries({ queryKey: queryKeys.subjects }),
    ]);
}
