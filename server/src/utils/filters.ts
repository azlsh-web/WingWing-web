/**
 * PostgREST 필터 문자열 만들기 — `.or()`·`.filter()`에 글자를 직접 이어 붙이지 않는다 (docs/SECURITY.md 1번).
 *
 * 왜: supabase-js의 .eq()·.in() 같은 함수는 값을 안전하게 넘기지만, .or("a.eq.X,b.eq.Y")는 글자 하나라서
 * X에 쉼표·괄호·점이 섞이면 조건이 바뀐다(필터 인젝션). 값은 여기서 UUID·참거짓·짧은 낱말만 받는다.
 */
import HttpError from "./httpError";

type Value = string | boolean | number;
const COLUMN = /^[a-z_][a-z0-9_]{0,62}$/;
const SAFE = /^[A-Za-z0-9_-]{1,64}$/; // UUID도 여기에 들어간다

function literal(value: Value): string {
  const s = String(value);
  if (typeof value === "number" ? !Number.isFinite(value) : typeof value === "string" && !SAFE.test(s))
    throw new HttpError(400, "필터 값이 올바르지 않습니다.");
  return s;
}

/** orEq([["owner_id", id], ["published", true]]) → "owner_id.eq.<id>,published.eq.true" */
export function orEq(conditions: [column: string, value: Value][]): string {
  if (!conditions.length) throw new Error("orEq: 조건이 없습니다.");
  return conditions
    .map(([column, value]) => {
      if (!COLUMN.test(column)) throw new Error(`orEq: 칸 이름이 아닙니다: ${column}`);
      return `${column}.eq.${literal(value)}`;
    })
    .join(",");
}
