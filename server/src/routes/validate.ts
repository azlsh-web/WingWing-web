import { z } from 'zod';
import { HttpError } from '../errors.js';

export const uuid = z.uuid();

/** zod로 확인하고, 틀리면 400 (어느 칸이 틀렸는지 한국어로) */
export function parse<T>(schema: z.ZodType<T>, value: unknown, what: string): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  const path = issue?.path.join('.') || '본문';
  throw new HttpError(400, 'bad_request', `${what}: ${path} 값이 올바르지 않습니다.`);
}

export function idParam(value: unknown, what = '주소의 id'): string {
  return parse(uuid, value, what);
}

const ident = /^[a-z_][a-z0-9_]{0,62}$/;
/** 서버가 정하는 칸 — 요청 본문에 와도 버린다 */
const SERVER_KEYS = ['id', 'owner_id', 'subject_id', 'user_id', 'created_at', 'created_by'];

/**
 * 콘텐츠 칸(과목 정보·시험·수업 기록…)은 모양을 서버가 다 알지 않는다: 열 이름 형식만 보고 DB에 넘긴다(DB 제약이 값 검사).
 * 주인·과목·사용자 같은 칸은 서버가 채우므로 버린다.
 */
export function fields(body: unknown, what: string, keep: string[] = []): Record<string, unknown> {
  const row = parse(z.record(z.string().regex(ident), z.unknown()), body ?? {}, what);
  for (const k of SERVER_KEYS) if (!keep.includes(k)) delete row[k];
  return row;
}
