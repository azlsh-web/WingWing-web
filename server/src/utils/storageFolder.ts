/**
 * 과목 폴더(`<subjectId>/`) 아래 파일 전부 — 그림 · 자료 원본(조각 포함) · 포스트잇 그림.
 * 과목을 지울 때 행만 지우면 자료·포스트잇 그림이 저장소에 남았다(2026-12-08 실측 280MB 찌꺼기).
 */
import { BUCKET, getSupabase } from "../config/supabase";

const PAGE = 1000;

/** prefix 아래 파일 경로를 하위 폴더까지 모두 모은다. 폴더는 id가 null로 온다 */
export async function listFolder(prefix: string): Promise<string[]> {
  const storage = getSupabase().storage.from(BUCKET);
  const out: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await storage.list(prefix, { limit: PAGE, offset });
    if (error) throw error;
    for (const item of data ?? []) {
      const path = `${prefix}/${item.name}`;
      if (item.id === null) out.push(...(await listFolder(path)));
      else out.push(path);
    }
    if ((data?.length ?? 0) < PAGE) return out;
  }
}

/** 폴더째 지운다. 실패해도 던지지 않는다 — 행은 이미 지웠고, 남은 파일은 다음 정리 때 찾는다 */
export async function removeFolder(prefix: string): Promise<void> {
  try {
    const paths = await listFolder(prefix);
    const storage = getSupabase().storage.from(BUCKET);
    for (let i = 0; i < paths.length; i += PAGE) {
      const { error } = await storage.remove(paths.slice(i, i + PAGE));
      if (error) throw error;
    }
  } catch (e) {
    console.error("[Storage] 폴더 지우기 실패", prefix, e instanceof Error ? e.message : e);
  }
}
