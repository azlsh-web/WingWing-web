/**
 * 관리자 자료(교재·강의노트 원본)·그림. 파일은 서버가 정한 경로의 "서명 업로드 URL"로 브라우저가 Storage에 직접 올린다
 * (45MB 원본이 서버를 거치지 않게). 순서: ① 올릴 곳 받기 → ② 브라우저가 올리기 → ③ 행 저장
 */
import { BUCKET, getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import HttpError from "../utils/httpError";
import { columns, intField, objectBody, oneOf, rawText, textField, uuid } from "../utils/input";
import { UPLOAD_RULES, verifyUploaded } from "../utils/uploadPolicy";
import { requireRoom, settleRoom } from "../utils/storageQuota";
import { forgetSignedUrl } from "../utils/signedUrls";
import { requireEdit, requireEditRow } from "./access.service";

/** 자료 목록에 쓰는 칸 (쪽 글자 pages는 크므로 뺀다) */
const MATERIAL_COLUMNS = "id, subject_id, name, kind, page_count, page_chars, storage_path, file_parts, applied_through, applied_at, created_at";
const materialBase = (subjectId: string, id: string) => `${subjectId}/materials/${id}`;
/** 큰 원본은 쪽 범위 조각(.1 .2 …) */
const materialPaths = (base: string, parts: number) => (parts > 0 ? Array.from({ length: parts }, (_, i) => `${base}.${i + 1}`) : [base]);

async function uploadUrl(path: string, upsert: boolean) {
  const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUploadUrl(path, { upsert });
  if (error || !data) throw new HttpError(503, "파일 올릴 곳을 만들지 못했습니다.");
  return { path: data.path, token: data.token };
}
async function removeFiles(paths: string[]) {
  if (!paths.length) return;
  const { error } = await getSupabase().storage.from(BUCKET).remove(paths);
  if (error) console.error("[Storage] 파일 지우기 실패", error.message);
}

// ── 자료
export async function materialUploadUrls(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const parts = intField(input.parts, "parts", 0, 200);
  // 올리려는 크기(브라우저가 안다). 안 보내면 0 — 올린 뒤 settleRoom이 실제 크기로 다시 본다
  const bytes = input.bytes === undefined ? 0 : intField(input.bytes, "bytes", 0, UPLOAD_RULES.material.maxBytes * Math.max(parts, 1));
  await requireRoom(subject, bytes);
  const id = crypto.randomUUID();
  const uploads = await Promise.all(materialPaths(materialBase(subject.id, id), parts).map((p) => uploadUrl(p, false)));
  return { id, uploads };
}
/** 파일 경로는 서버가 정한다(id로부터) — 본문의 storage_path는 믿지 않는다 */
export async function createMaterial(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const id = uuid(input.id, "자료 ID");
  const { has_file: hasFile, ...rest } = columns(input);
  const row = { ...rest, id, subject_id: subject.id, storage_path: hasFile === true ? materialBase(subject.id, id) : null };
  // 올라간 원본(또는 조각)이 PDF·txt·md이고 45MB 이하인지 — 아니면 지우고 400
  if (row.storage_path) {
    const paths = materialPaths(row.storage_path, Array.isArray(rest.file_parts) ? rest.file_parts.length : 0);
    await verifyUploaded(paths, "material");
    await settleRoom(subject, paths); // 과목 한도를 넘었으면 방금 올린 원본을 지우고 413
  }
  const { data, error } = await getSupabase().from("materials").insert(row).select(MATERIAL_COLUMNS);
  if (error) throwDatabaseError(error);
  return (data as unknown as Row[])[0]!;
}
export async function materialPages(id: string, query: Record<string, unknown>, user: AppUser) {
  const materialId = uuid(id, "자료 ID");
  await requireEditRow(user, "materials", materialId);
  const from = query.from === undefined ? 1 : intField(query.from, "from", 1);
  const to = query.to === undefined ? Number.MAX_SAFE_INTEGER : intField(query.to, "to", 1);
  const { data, error } = await getSupabase().from("materials").select("pages").eq("id", materialId).maybeSingle();
  if (error) throwDatabaseError(error);
  const pages = ((data as { pages?: { page: number; text: string }[] } | null)?.pages ?? []);
  return pages.filter((p) => p.page >= from && p.page <= to);
}
/** 한 번에 넣는 쪽 수·쪽 글 크기 상한 (글자 인식은 10쪽씩 보낸다 — 넉넉히) */
const PAGES_PER_SAVE = 100;
const PAGE_TEXT_MAX = 30_000;
type SavedPage = { page: number; text: string; ocr?: "strip" | "full"; low?: [number, number, string][]; noise?: number[] };
function readSavedPage(value: unknown, pageCount: number): SavedPage {
  const p = objectBody(value);
  const page: SavedPage = { page: intField(p.page, "page", 1, pageCount), text: rawText(p.text, "text", PAGE_TEXT_MAX), ocr: oneOf(p.ocr, "ocr", ["strip", "full"] as const) };
  if (p.low !== undefined) {
    if (!Array.isArray(p.low) || p.low.length > 5000) throw new HttpError(400, "'low' 값이 올바르지 않습니다.");
    page.low = p.low.map((x) => {
      if (!Array.isArray(x) || x.length !== 3) throw new HttpError(400, "'low' 값이 올바르지 않습니다.");
      return [intField(x[0], "low", 0, 5000), intField(x[1], "low", 0, PAGE_TEXT_MAX), rawText(x[2], "low", 300)];
    });
  }
  if (p.noise !== undefined) {
    if (!Array.isArray(p.noise) || p.noise.length > 2000) throw new HttpError(400, "'noise' 값이 올바르지 않습니다.");
    page.noise = p.noise.map((x) => intField(x, "noise", 0, 5000));
  }
  return page;
}
/**
 * 🪄 글자 0자 PDF: 브라우저 글자 인식으로 읽은 쪽 글을 넣는다 (DECISIONS 2026-12-08). 같은 쪽 번호는 새 것으로 바꾸고 나머지 쪽은 그대로.
 * 받은 교정을 넣을 때도 같은 길 — 쪽 글자 수(page_chars)는 올릴 때 뽑은 값(스캔본 판정) 그대로 둔다.
 */
export async function saveMaterialPages(id: string, body: unknown, user: AppUser) {
  const materialId = uuid(id, "자료 ID");
  await requireEditRow(user, "materials", materialId);
  const input = objectBody(body);
  if (!Array.isArray(input.pages) || !input.pages.length || input.pages.length > PAGES_PER_SAVE) throw new HttpError(400, `'pages'는 쪽 1~${PAGES_PER_SAVE}개여야 합니다.`);
  const db = getSupabase();
  const { data, error } = await db.from("materials").select("pages, page_count").eq("id", materialId).maybeSingle();
  if (error) throwDatabaseError(error);
  const row = data as { pages?: SavedPage[] | null; page_count?: number | null } | null;
  if (!row) throw new HttpError(404, "자료를 찾지 못했습니다.");
  const incoming = input.pages.map((p) => readSavedPage(p, Math.max(1, row.page_count ?? 1)));
  const byPage = new Map((row.pages ?? []).map((p) => [p.page, p]));
  for (const p of incoming) byPage.set(p.page, p);
  const pages = [...byPage.values()].sort((a, b) => a.page - b.page);
  const saved = await db.from("materials").update({ pages }).eq("id", materialId);
  if (saved.error) throwDatabaseError(saved.error);
  return { pages: incoming.length };
}
/** 🪄 가공에서 알게 된 쪽 보정(pageOffset)·주차만 고친다 — 원본·쪽 글은 그대로 */
export async function updateMaterial(id: string, body: unknown, user: AppUser) {
  const materialId = uuid(id, "자료 ID");
  await requireEditRow(user, "materials", materialId);
  const input = objectBody(body);
  const patch: Row = {};
  if (input.page_offset !== undefined) patch.page_offset = input.page_offset === null ? null : intField(input.page_offset, "page_offset", -2000, 2000);
  if (input.week !== undefined) patch.week = input.week === null ? null : intField(input.week, "week", 1, 30);
  if (!Object.keys(patch).length) throw new HttpError(400, "page_offset·week만 고칠 수 있어요.");
  const { error } = await getSupabase().from("materials").update(patch).eq("id", materialId);
  if (error) throwDatabaseError(error);
}
export async function deleteMaterial(id: string, user: AppUser) {
  const materialId = uuid(id, "자료 ID");
  await requireEditRow(user, "materials", materialId);
  const db = getSupabase();
  const found = await db.from("materials").select("storage_path, file_parts").eq("id", materialId).maybeSingle();
  if (found.error) throwDatabaseError(found.error);
  const { error } = await db.from("materials").delete().eq("id", materialId);
  if (error) throwDatabaseError(error);
  const row = found.data as { storage_path: string | null; file_parts: unknown[] | null } | null;
  if (row?.storage_path) await removeFiles(materialPaths(row.storage_path, row.file_parts?.length ?? 0));
}

// ── 그림
export async function assetUploadUrl(subjectId: string, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  await requireRoom(subject);
  const id = crypto.randomUUID();
  return { id, ...(await uploadUrl(`${subject.id}/${id}`, false)) };
}
export async function createAsset(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const id = uuid(input.id, "그림 ID");
  const row = {
    id,
    key: textField(input.key, "key", true, 200),
    caption: input.caption === undefined ? undefined : textField(input.caption, "caption", false, 2000),
    subject_id: subject.id,
    storage_path: `${subject.id}/${id}`,
  };
  await verifyUploaded([row.storage_path], "image");
  await settleRoom(subject, [row.storage_path]);
  const { data, error } = await getSupabase().from("assets").insert(row).select("*");
  if (error) {
    await removeFiles([row.storage_path]); // 행을 못 넣었으면 파일도 치운다
    if (error.code === "23505") throw new HttpError(409, `그림 키 ${row.key}가 이미 있습니다.`);
    throwDatabaseError(error);
  }
  return (data as Row[])[0]!;
}
/** 빈 그림 자리에 파일 넣기: ① 덮어쓰기 업로드 URL → ② 올리기 → ③ 경로 기록 */
export async function assetFillUrl(assetId: string, user: AppUser) {
  const id = uuid(assetId, "그림 ID");
  const subjectId = await requireEditRow(user, "assets", id);
  await requireRoom(await requireEdit(user, subjectId));
  return uploadUrl(`${subjectId}/${id}`, true);
}
export async function assetFilled(assetId: string, user: AppUser) {
  const id = uuid(assetId, "그림 ID");
  const subjectId = await requireEditRow(user, "assets", id);
  await verifyUploaded([`${subjectId}/${id}`], "image");
  await settleRoom(await requireEdit(user, subjectId), [`${subjectId}/${id}`]);
  forgetSignedUrl(`${subjectId}/${id}`); // 같은 경로에 새 그림 — 옛 URL(브라우저 캐시)을 주지 않게
  const { data, error } = await getSupabase().from("assets").update({ storage_path: `${subjectId}/${id}` }).eq("id", id).select("*");
  if (error) throwDatabaseError(error);
  return (data as Row[])[0]!;
}
/** 올리다 실패한 파일 치우기 (내 과목 폴더만) */
export async function removeSubjectFiles(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const paths = objectBody(body).paths;
  if (!Array.isArray(paths) || paths.length > 500 || paths.some((p) => typeof p !== "string"))
    throw new HttpError(400, "'paths'는 문자열 배열이어야 합니다.");
  if ((paths as string[]).some((p) => !p.startsWith(`${subject.id}/`) || p.includes("..")))
    throw new HttpError(403, "이 과목의 파일이 아닙니다.");
  await removeFiles(paths as string[]);
}
