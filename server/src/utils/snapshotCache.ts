/**
 * 과목 스냅숏 중 "모두에게 같은 부분"을 서버 메모리에 들고 있는다 (2026-12-14 과목 무한 로딩).
 *
 * 왜: Supabase 무료 DB는 CPU 한도가 바닥나면 같은 계산이 열 배 넘게 느려진다(순수 계산 0.7초 → 11.8초).
 *   과목 하나 get_snapshot(5~10MB)을 여는 사람마다 새로 만들면 화면의 30초 제한을 넘겨 "과목을 불러오지 못했어요".
 *   그래서 DB는 과목마다 한 번만 만들고, 사람마다 다른 칸(내 풀이 · 메모 · 내 문제)은 작은 질의로 따로 받는다.
 *
 * - 같은 과목을 동시에 열면 DB 질의는 하나만 돈다(나머지는 그 결과를 기다린다).
 * - clear(): 과목 글을 고치는 요청(/api/admin 쓰기)이 끝나면 부른다 → 다음 열기는 새로 만든다.
 *   지우기 전에 시작한 질의의 결과는 담지 않는다(고치기 전 글일 수 있어서).
 * - freshMs가 지나면 갖고 있던 것을 바로 주고 뒤에서 새로 만든다 — 스크립트가 DB를 바로 고친 것도 그 안에 보인다.
 *   staleMs보다 오래됐으면(아무도 안 연 사이 서버만 켜져 있던 경우) 새로 만든 것을 기다린다.
 */
import type { Row } from "../types/database.types";

export type SnapshotCache = {
  get(subjectId: string): Promise<Row | null>;
  clear(): void;
};

type Options = { freshMs?: number; staleMs?: number; max?: number; now?: () => number };

export function createSnapshotCache(build: (subjectId: string) => Promise<Row | null>, options: Options = {}): SnapshotCache {
  const { freshMs = 5 * 60_000, staleMs = 30 * 60_000, max = 8, now = Date.now } = options;
  let generation = 0;
  const entries = new Map<string, { value: Row; at: number }>();
  const building = new Map<string, Promise<Row | null>>();

  function refresh(subjectId: string): Promise<Row | null> {
    const running = building.get(subjectId);
    if (running) return running;
    const started = generation;
    const job = build(subjectId)
      .then((value) => {
        if (value && started === generation) {
          entries.delete(subjectId); // 맨 뒤로 → 오래 안 연 과목부터 뺀다
          entries.set(subjectId, { value, at: now() });
          while (entries.size > max) entries.delete(entries.keys().next().value as string);
        }
        return value;
      })
      .finally(() => {
        if (building.get(subjectId) === job) building.delete(subjectId);
      });
    building.set(subjectId, job);
    return job;
  }

  return {
    async get(subjectId) {
      const hit = entries.get(subjectId);
      if (hit) {
        entries.delete(subjectId); // 맨 뒤로 → 넘치면 오래 안 연 과목부터 뺀다
        entries.set(subjectId, hit);
        const age = now() - hit.at;
        if (age <= freshMs) return hit.value;
        if (age <= staleMs) {
          // 뒤에서 새로 만든다. 실패해도 갖고 있던 것은 그대로 (다음 열기가 다시 시도한다)
          refresh(subjectId).catch((error: unknown) => console.error("[snapshot] 새로 만들기 실패", error instanceof Error ? error.message : error));
          return hit.value;
        }
      }
      return refresh(subjectId);
    },
    clear() {
      generation++;
      entries.clear();
      building.clear();
    },
  };
}
