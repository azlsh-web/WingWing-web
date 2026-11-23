/**
 * 업로드 규칙 (브라우저 쪽) — 서버 server/src/utils/uploadPolicy.ts와 같은 표. 하나를 바꾸면 둘 다 바꾼다 (서버 테스트가 비교한다).
 *
 * 브라우저 검사는 "빨리 알려 주기"용이다. 진짜로 막는 것은 서버(올라간 파일 다시 보기)와 Storage 버킷 설정이다.
 * 새 파일 고르기·붙여넣기·끌어놓기를 만들면 올리기 전에 checkUpload를 부른다 (docs/SECURITY.md 체크리스트).
 * 이 파일은 import 없이 둔다 — 서버 테스트가 그대로 불러 표를 비교한다.
 */
export type UploadKind = 'material' | 'image';

export const UPLOAD_RULES: Record<UploadKind, { label: string; maxBytes: number; types: Record<string, string[]> }> = {
  // 교재·강의노트 원본 (큰 PDF는 45MB 아래 조각으로 나눠 올린다)
  material: {
    label: '자료',
    maxBytes: 45 * 1024 * 1024,
    types: { 'application/pdf': ['.pdf'], 'text/plain': ['.txt'], 'text/markdown': ['.md'] },
  },
  // 그림 (개념 Box·포스트잇). SVG는 안에 스크립트를 넣을 수 있어 받지 않는다
  image: {
    label: '그림',
    maxBytes: 10 * 1024 * 1024,
    types: { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'], 'image/gif': ['.gif'] },
  },
};

/** <input accept>에 넣을 값 */
export function acceptOf(kind: UploadKind): string {
  const t = UPLOAD_RULES[kind].types;
  return [...Object.keys(t), ...Object.values(t).flat()].join(',');
}

/**
 * 올려도 되는지 보고, Storage에 보낼 형식(Content-Type)을 돌려준다. 안 되면 화면에 그대로 보여 줄 문구로 Error.
 * 형식이 비어 있으면(.md를 브라우저가 모를 때) 이름의 확장자로 정한다.
 */
export function checkUpload(blob: Blob, kind: UploadKind, name = blob instanceof File ? blob.name : ''): string {
  const rule = UPLOAD_RULES[kind];
  const ext = /\.[^.]+$/.exec(name.toLowerCase())?.[0] ?? '';
  const declared = blob.type.split(';')[0]!.trim().toLowerCase();
  // 확장자로 정하는 것은 브라우저가 형식을 모르거나 뭉뚱그렸을 때만 (형식이 따로 있으면 그 형식을 믿고 검사한다)
  const vague = !declared || declared === 'application/octet-stream' || declared.startsWith('text/');
  const type = rule.types[declared] ? declared : vague ? Object.keys(rule.types).find((t) => rule.types[t]!.includes(ext)) : undefined;
  if (!type) throw new Error(`${rule.label}는 ${Object.values(rule.types).flat().join(', ')}만 올릴 수 있어요.`);
  if (blob.size > rule.maxBytes) throw new Error(`${rule.label}는 ${Math.round(rule.maxBytes / 1024 / 1024)}MB까지 올릴 수 있어요.`);
  return type;
}
