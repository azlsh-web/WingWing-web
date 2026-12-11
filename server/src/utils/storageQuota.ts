/**
 * 과목당 저장 용량 한도 (2026-12-08: 과목당 250MB, 관리자가 과목마다 늘려 준다).
 * 2026-12-11: 한도는 과목 주인의 요금제를 따른다(무료 250 · 플러스 500 · 프로 2000MB). 관리자가 과목에 늘려 준 값이 더 크면 그 값.
 * 이용권이 끝나 한도가 줄어도 올라가 있는 파일은 지우지 않는다 — 새로 올리기만 막힌다.
 * 무료 Supabase 저장소 1GB를 한 과목이 다 쓰지 않게, 자료·그림을 올릴 때 두 번 본다:
 *   ① 올릴 곳을 줄 때 — 지금 사용량 + 올리려는 크기(브라우저가 알려 준 값)
 *   ② 행을 저장할 때 — 실제로 올라간 뒤 사용량. 넘었으면 방금 올린 파일을 지우고 413
 * 브라우저가 크기를 속여도 ②가 잡는다.
 */
import { BUCKET, getSupabase, throwDatabaseError } from "../config/supabase";
import { planOf } from "../services/billing.service";
import HttpError from "./httpError";

export const DEFAULT_LIMIT_MB = 250;
const MB = 1024 * 1024;

/** 과목마다 쓴 바이트 (supabase/migrations/20261208090000_subject_storage_limit.sql) */
export async function subjectUsage(subjectIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!subjectIds.length) return out;
  const { data, error } = await getSupabase().rpc("subject_storage_bytes", { p_subject_ids: subjectIds });
  if (error) throwDatabaseError(error);
  for (const row of (data ?? []) as { subject_id: string; bytes: number | string }[]) out.set(row.subject_id, Number(row.bytes));
  return out;
}

type Quota = { id: string; owner_id?: string | null; storage_limit_mb?: number | null };

/** 과목 한도 = 주인의 요금제 용량과 관리자가 이 과목에 정해 준 값 중 큰 쪽 */
export async function subjectLimitMb(subject: Quota): Promise<number> {
  const base = subject.storage_limit_mb ?? DEFAULT_LIMIT_MB;
  if (!subject.owner_id) return base;
  return Math.max(base, (await planOf(subject.owner_id)).storageMb);
}

export async function subjectStorage(subject: Quota) {
  const [usage, limitMb] = await Promise.all([subjectUsage([subject.id]), subjectLimitMb(subject)]);
  return { usedBytes: usage.get(subject.id) ?? 0, limitMb };
}

const fullMessage = (usedBytes: number, limitMb: number) =>
  `이 과목 저장 공간이 모자라요 (${Math.round(usedBytes / MB)}MB / ${limitMb}MB). 안 쓰는 자료를 지우거나 요금제를 올려 주세요.`;

/** ① 올리기 전: 올리려는 바이트까지 더해 한도를 넘으면 막는다 */
export async function requireRoom(subject: Quota, addBytes = 0) {
  const { usedBytes, limitMb } = await subjectStorage(subject);
  if (usedBytes + addBytes > limitMb * MB) throw new HttpError(413, fullMessage(usedBytes + addBytes, limitMb));
}

/** ② 올린 뒤: 실제 사용량이 한도를 넘으면 방금 올린 파일을 지우고 막는다 */
export async function settleRoom(subject: Quota, justUploaded: string[]) {
  const { usedBytes, limitMb } = await subjectStorage(subject);
  if (usedBytes <= limitMb * MB) return;
  const { error } = await getSupabase().storage.from(BUCKET).remove(justUploaded);
  if (error) console.error("[Storage] 한도 넘은 파일 지우기 실패", error.message);
  throw new HttpError(413, fullMessage(usedBytes, limitMb));
}
