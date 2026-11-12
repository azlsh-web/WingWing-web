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
