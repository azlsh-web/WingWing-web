import { generateKeyBetween } from 'fractional-indexing';

/** a와 b 사이의 순서 키. a=null이면 맨 앞, b=null이면 맨 뒤. 형제 전체를 다시 쓰지 않고 끼워 넣기 위해 쓴다. */
export function positionBetween(a: string | null, b: string | null): string {
  return generateKeyBetween(a, b);
}
