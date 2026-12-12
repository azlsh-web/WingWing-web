import HttpError from "./httpError";

export function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new HttpError(400, "JSON 객체를 입력하세요.");
  return value as Record<string, unknown>;
}
export function textField(
  value: unknown,
  field: string,
  required = false,
  max = 2000,
): string {
  if (value === undefined || value === null) {
    if (required) throw new HttpError(400, `'${field}' is required`);
    return "";
  }
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (required && !value.trim())
  ) {
    throw new HttpError(400, `'${field}' 값이 올바르지 않습니다.`);
  }
  return value.trim();
}
/** 마크다운처럼 앞뒤 공백도 내용인 글자 */
export function rawText(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || value.length > max)
    throw new HttpError(400, `'${field}' 값이 올바르지 않습니다.`);
  return value;
}
export function numericId(value: string): number {
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
    throw new HttpError(400, "ID는 양의 정수여야 합니다.");
  return Number(value);
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuid(value: unknown, field = "ID"): string {
  if (typeof value !== "string" || !UUID.test(value))
    throw new HttpError(400, `${field}가 올바르지 않습니다.`);
  return value;
}
export function uuidList(value: unknown, field: string, max = 500): string[] {
  if (!Array.isArray(value) || value.length > max)
    throw new HttpError(400, `'${field}'는 ID 배열이어야 합니다.`);
  return value.map((v) => uuid(v, field));
}
export function stringList(value: unknown, field: string, max = 500): string[] {
  if (!Array.isArray(value) || value.length > max || value.some((v) => typeof v !== "string" || v.length > 300))
    throw new HttpError(400, `'${field}'는 문자열 배열이어야 합니다.`);
  return value as string[];
}
export function intField(value: unknown, field: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max)
    throw new HttpError(400, `'${field}' 값이 올바르지 않습니다.`);
  return n;
}
export function oneOf<T extends string>(value: unknown, field: string, options: readonly T[]): T {
  if (typeof value !== "string" || !options.includes(value as T))
    throw new HttpError(400, `'${field}'는 ${options.join(", ")} 중 하나여야 합니다.`);
  return value as T;
}

/** 서버가 정하는 칸 — 요청 본문에 와도 버린다 */
const SERVER_COLUMNS = ["id", "owner_id", "subject_id", "user_id", "created_at", "created_by", "storage_path", "publish_locked", "publish_requested_at", "storage_limit_mb", "group_id"];
const COLUMN = /^[a-z_][a-z0-9_]{0,62}$/;
/**
 * 콘텐츠 칸(과목 정보·시험·달력·수업 기록)은 Lead가 구조를 바꾸는 중이라 칸을 하나하나 묶지 않는다.
 * 열 이름 형식만 보고 DB에 넘기고 값은 DB 제약이 검사한다. 주인·과목·사용자·경로 칸은 서버가 채우므로 버린다.
 */
export function columns(value: unknown, keep: string[] = []): Record<string, unknown> {
  const input = objectBody(value ?? {});
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(input)) {
    if (!COLUMN.test(key)) throw new HttpError(400, `'${key}'는 칸 이름이 아닙니다.`);
    if (SERVER_COLUMNS.includes(key) && !keep.includes(key)) continue;
    out[key] = v;
  }
  return out;
}
