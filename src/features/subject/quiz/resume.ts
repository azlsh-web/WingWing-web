/**
 * ▶ 이어서 — 유형마다 문제 패널에서 고른 값과 풀던 묶음(고른 값 + 문제 순서 · 풀던 자리)을 계정에 둔다 (6단계, 사용자 2026-11-27).
 * 폰에서 풀던 걸 PC에서 이어 간다. 통로는 useData()의 listQuizResume · saveQuizResume — api는 서버(quiz_resume), mock은 이 브라우저.
 * - 과목에 들어올 때 · 창으로 돌아올 때 다시 받는다. 두 기기에서 같이 풀면 마지막에 저장한 쪽이 이긴다(Lead 결정).
 * - 저장은 유형마다 1초씩 묶어 보낸다(문제를 넘길 때마다 오므로, 서버 limits.save). 창을 가리거나 과목을 나가면 바로 보낸다.
 * - 화면은 보낼 값을 먼저 그린다 — 받는 중이거나 못 보내도 지금 풀이 · 고른 값은 그대로(다음 저장 때 다시 보낸다).
 * - 다 풀면 지운다. 나가기 · 다른 버튼으로 떠나도 남는다.
 * 옛 브라우저 저장값(wingwing.quizResume.* · wingwing.quizPick.*)은 처음 받았을 때 한 번: 계정에 그 유형 줄이 없으면 올리고, 있으면 버린다. 어느 쪽이든 지운다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useData } from '../../../data/DataProvider';
import type { QuizResumePatch, QuizResumeRow, QuizRunState } from '../../../data/port';
import type { Id } from '../../../types/schema';
import { RAIL_FORMATS, type RailFormat } from '../railFormat';
import { isBook, isBucket, type Book, type Bucket } from './books';
import { dropLegacyPick, loadLegacyPick, toPickMemory, type PickMemory } from './pickMemory';

export type QuizResume = {
  format: RailFormat; scopeIds: Id[]; book: Book; bucket: Bucket; openBook: boolean;
  /** 시작할 때 정해진 문제 순서와 지금 문제 */
  order: Id[]; quizId: Id;
  /** 마지막으로 저장한 때 — 떠 있는 ▶는 가장 늦은 것 하나 */
  savedAt?: string;
};

const SAVE_AFTER_MS = 1000;
const isIds = (v: unknown): v is Id[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** 저장된 값(브라우저 · 계정) → 풀던 묶음. 옛 모양이거나 깨진 값이면 없는 것으로 */
function toResume(format: RailFormat, raw: unknown, savedAt?: string): QuizResume | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const ok = isIds(r.order) && r.order.length > 0 && typeof r.quizId === 'string' && isIds(r.scopeIds) && isBook(r.book) && isBucket(r.bucket);
  if (!ok) return null;
  return { format, scopeIds: r.scopeIds as Id[], book: r.book as Book, bucket: r.bucket as Bucket, openBook: r.openBook === true, order: r.order as Id[], quizId: r.quizId as Id, ...(savedAt && { savedAt }) };
}
const toRunState = (r: QuizResume): QuizRunState => ({ scopeIds: r.scopeIds, book: r.book, bucket: r.bucket, openBook: r.openBook, order: r.order, quizId: r.quizId });

// 옛 브라우저 저장값 (5단계까지) — 계정으로 옮길 때만 읽는다
const legacyKey = (subjectId: Id, format: RailFormat) => `wingwing.quizResume.${subjectId}.${format}`;
function loadLegacyResume(subjectId: Id, format: RailFormat): QuizResume | null {
  try {
    const raw = localStorage.getItem(legacyKey(subjectId, format));
    return raw ? toResume(format, JSON.parse(raw)) : null;
  } catch { return null; }
}
function dropLegacyResume(subjectId: Id, format: RailFormat) {
  try { localStorage.removeItem(legacyKey(subjectId, format)); } catch { /* 못 지워도 계정 줄이 생겨 다음엔 버린다 */ }
}

/** 아직 못 보낸(또는 보내는 중인) 바뀐 값 — 화면은 이 값을 받은 값 위에 덮어 그린다 */
type Pending = QuizResumePatch & { savedAt: string; sent?: boolean };
const byFormat = <T,>(make: (f: RailFormat) => T) => Object.fromEntries(RAIL_FORMATS.map((f) => [f, make(f)])) as Record<RailFormat, T>;

export function useQuizResume(subjectId: Id) {
  const port = useData();
  const client = useQueryClient();
  const queryKey = ['quizResume', subjectId] as const;
  // 들어올 때 · 창으로 돌아올 때 늘 다시 받는다 (다른 기기에서 풀던 것)
  const query = useQuery({ queryKey, queryFn: () => port.listQuizResume(subjectId), staleTime: 0, refetchOnWindowFocus: 'always', retry: 1 });
  const pending = useRef<Partial<Record<RailFormat, Pending>>>({});
  const timers = useRef<Partial<Record<RailFormat, ReturnType<typeof setTimeout>>>>({});
  const inflight = useRef<Partial<Record<RailFormat, boolean>>>({});
  // 화면이 그리는 것은 pending의 사본 (ref는 그리는 중에 읽지 않는다)
  const [overlay, setOverlay] = useState<Partial<Record<RailFormat, Pending>>>({});
  const sync = useCallback(() => setOverlay({ ...pending.current }), []);
  const flushRef = useRef<(f: RailFormat) => void>(() => {});

  const putRow = useCallback((row: QuizResumeRow) => {
    client.setQueryData<QuizResumeRow[]>(['quizResume', subjectId], (list) => [...(list ?? []).filter((r) => r.format !== row.format), row]);
  }, [client, subjectId]);

  // 한 유형에 요청은 한 번에 하나 — 늦게 보낸 것이 먼저 도착해 덮이지 않게. 끝나면 그사이 바뀐 값을 이어서 보낸다
  const flush = useCallback((f: RailFormat) => {
    clearTimeout(timers.current[f]);
    delete timers.current[f];
    const p = pending.current[f];
    if (!p || p.sent || inflight.current[f]) return;
    p.sent = true;
    inflight.current[f] = true;
    const patch: QuizResumePatch = { ...(p.pick && { pick: p.pick }), ...(p.run !== undefined && { run: p.run }) };
    port.saveQuizResume(subjectId, f, patch)
      .then((row) => {
        putRow(row);
        if (pending.current[f] === p) { delete pending.current[f]; sync(); }
      })
      .catch(() => { if (pending.current[f] === p) p.sent = false; }) // 못 보내면 화면 값은 그대로, 다음 저장 때 다시
      .finally(() => {
        inflight.current[f] = false;
        const next = pending.current[f];
        if (next && !next.sent) flushRef.current(f);
      });
  }, [port, subjectId, putRow, sync]);
  useEffect(() => { flushRef.current = flush; }, [flush]);

  const change = useCallback((f: RailFormat, patch: QuizResumePatch) => {
    const prev = pending.current[f];
    // 보내는 중이던 값도 합쳐 둔다 — 그 요청이 실패해도 다음 요청이 전부 싣고 간다
    pending.current[f] = { ...(prev && { pick: prev.pick, run: prev.run }), ...patch, savedAt: new Date().toISOString() };
    sync();
    clearTimeout(timers.current[f]);
    timers.current[f] = setTimeout(() => flushRef.current(f), SAVE_AFTER_MS);
  }, [sync]);

  // 창을 가리거나(폰 홈 버튼 · 탭 닫기) 과목을 나가면 묶어 둔 것을 바로 보낸다
  useEffect(() => {
    const now = () => RAIL_FORMATS.forEach(flush);
    const hide = () => { if (document.visibilityState === 'hidden') now(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', now);
    return () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', now); now(); };
  }, [flush]);

  // 옛 브라우저 저장값: 처음 받은 뒤 한 번만
  const moved = useRef(false);
  const rows = query.data;
  useEffect(() => {
    if (!rows || moved.current) return;
    moved.current = true;
    for (const f of RAIL_FORMATS) {
      const pick = loadLegacyPick(subjectId, f);
      const run = loadLegacyResume(subjectId, f);
      if (!pick && !run) continue;
      const drop = () => { dropLegacyPick(subjectId, f); dropLegacyResume(subjectId, f); };
      if (rows.some((r) => r.format === f)) { drop(); continue; } // 계정 값이 이긴다
      port.saveQuizResume(subjectId, f, { ...(pick && { pick }), ...(run && { run: toRunState(run) }) })
        .then((row) => { putRow(row); drop(); })
        .catch(() => { /* 못 옮기면 브라우저에 남겨 두고 다음에 다시 */ });
    }
  }, [rows, port, subjectId, putRow]);

  // 받은 값 위에 아직 못 보낸 값을 덮는다
  const row = (f: RailFormat) => rows?.find((r) => r.format === f);
  const picks = byFormat((f) => {
    const p = overlay[f];
    return toPickMemory(p?.pick ?? row(f)?.pick);
  });
  const runs = byFormat((f) => {
    const p = overlay[f];
    if (p && p.run !== undefined) return p.run ? toResume(f, p.run, p.savedAt) : null;
    const r = row(f);
    return r?.run ? toResume(f, r.run, r.runAt ?? r.updatedAt) : null;
  });
  return {
    picks,
    runs,
    setPick: (f: RailFormat, m: PickMemory) => change(f, { pick: m }),
    /** null = 다 풀었음 (이어 갈 것이 없다) */
    setRun: (f: RailFormat, r: QuizResume | null) => change(f, { run: r ? toRunState(r) : null }),
  };
}
