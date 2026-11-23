/**
 * 업로드 규칙 (서버 쪽) — 브라우저 쪽 src/core/uploadPolicy.ts와 같은 표. 하나를 바꾸면 둘 다 바꾼다 (테스트가 비교한다).
 *
 * 파일은 서명 업로드 URL로 브라우저가 Storage에 직접 올리므로 서버는 바이트를 받지 않는다.
 * 그래서 "행을 저장할 때" 올라간 파일을 다시 본다: Storage가 아는 형식·크기 + 앞 16바이트(진짜 파일 종류).
 * 맞지 않으면 파일을 지우고 400. Storage 버킷(assets)도 같은 형식·크기만 받는다 (supabase/migrations/…_upload_lockdown.sql).
 */
import { BUCKET, getSupabase } from "../config/supabase";
import HttpError from "./httpError";

export type UploadKind = "material" | "image";

export const UPLOAD_RULES: Record<UploadKind, { label: string; maxBytes: number; types: Record<string, string[]> }> = {
  // 교재·강의노트 원본 (큰 PDF는 브라우저가 45MB 아래 조각으로 나눈다)
  material: {
    label: "자료",
    maxBytes: 45 * 1024 * 1024,
    types: { "application/pdf": [".pdf"], "text/plain": [".txt"], "text/markdown": [".md"] },
  },
  // 그림 (개념 Box·포스트잇). SVG는 안에 스크립트를 넣을 수 있어 받지 않는다
  image: {
    label: "그림",
    maxBytes: 10 * 1024 * 1024,
    types: { "image/png": [".png"], "image/jpeg": [".jpg", ".jpeg"], "image/webp": [".webp"], "image/gif": [".gif"] },
  },
};

/** 앞 바이트로 본 진짜 종류. 글자 파일은 "실행 파일·압축 파일이 아니고 NUL이 없다"로 본다 */
export function sniffMatches(mime: string, head: Uint8Array): boolean {
  const starts = (...sig: number[]) => sig.every((b, i) => head[i] === b);
  const ascii = (s: string, at = 0) => [...s].every((c, i) => head[at + i] === c.charCodeAt(0));
  switch (mime) {
    case "application/pdf": return ascii("%PDF");
    case "image/png": return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/jpeg": return starts(0xff, 0xd8, 0xff);
    case "image/gif": return ascii("GIF87a") || ascii("GIF89a");
    case "image/webp": return ascii("RIFF") && ascii("WEBP", 8);
    case "text/plain":
    case "text/markdown":
      return !head.includes(0) && !ascii("MZ") && !starts(0x7f, 0x45, 0x4c, 0x46) && !ascii("PK") && !ascii("%PDF");
    default: return false;
  }
}

async function readHead(path: string): Promise<Uint8Array> {
  const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUrl(path, 60);
  if (error || !data) throw new HttpError(503, "올린 파일을 확인하지 못했습니다.");
  const res = await fetch(data.signedUrl, { headers: { Range: "bytes=0-15" } });
  if (!res.ok) throw new HttpError(503, "올린 파일을 확인하지 못했습니다.");
  return new Uint8Array(await res.arrayBuffer()).slice(0, 16);
}

/**
 * 올라간 파일들이 규칙에 맞는지 본다. 하나라도 틀리면 전부 지우고 400.
 * 새 업로드 흐름을 만들면 "행 저장" 전에 반드시 이것을 부른다 (docs/SECURITY.md 체크리스트).
 */
export async function verifyUploaded(paths: string[], kind: UploadKind): Promise<void> {
  if (!paths.length) return;
  const rule = UPLOAD_RULES[kind];
  const storage = getSupabase().storage.from(BUCKET);
  let problem = "";
  for (const path of paths) {
    const { data, error } = await storage.info(path);
    if (error || !data) { problem = "올린 파일을 찾지 못했어요. 다시 올려 주세요."; break; }
    const mime = (data.contentType ?? "").split(";")[0]!.trim().toLowerCase();
    if (!rule.types[mime]) { problem = `${rule.label}는 ${Object.values(rule.types).flat().join(", ")}만 올릴 수 있어요.`; break; }
    if ((data.size ?? 0) > rule.maxBytes) { problem = `${rule.label}는 ${Math.round(rule.maxBytes / 1024 / 1024)}MB까지 올릴 수 있어요.`; break; }
    if (!sniffMatches(mime, await readHead(path))) { problem = `${rule.label} 내용이 확장자(${mime})와 달라요.`; break; }
  }
  if (!problem) return;
  const { error } = await storage.remove(paths);
  if (error) console.error("[Storage] 규칙에 안 맞는 파일 지우기 실패", error.message);
  throw new HttpError(400, problem);
}
