import { throwDatabaseError } from "../config/supabase";
import type { Row } from "../types/database.types";

/** Supabase(PostgREST)가 한 번에 돌려주는 최대 줄 수 (supabase/config.toml의 max_rows) */
export const PAGE = 1000;

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

/**
 * 목록을 끝까지 받는다. 한 번에 1000줄까지만 와서, 펜 표시가 1000개를 넘자 새로고침할 때마다
 * 나머지가 화면에서 사라졌다 (2026-12-08, 생명과학 1,966개 중 966개). page는 정렬이 고정된 쿼리여야 한다 —
 * 순서가 흔들리면 쪽 사이에서 줄이 빠지거나 겹친다.
 */
export async function allRows(page: (from: number, to: number) => Page): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throwDatabaseError(error);
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}
