import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';

/**
 * a와 b 사이의 순서 키. a=null이면 맨 앞, b=null이면 맨 뒤. 형제 전체를 다시 쓰지 않고 끼워 넣기 위해 쓴다.
 * 손상된 키(a ≥ b, 형식 오류)를 만나도 멈추지 않도록 가능한 쪽으로 물러난다: a 뒤 → b 앞 → 맨 앞.
 */
export function positionBetween(a: string | null, b: string | null): string {
  try {
    return generateKeyBetween(a, b);
  } catch {
    for (const [x, y] of [[a, null], [null, b]] as const) {
      try {
        return generateKeyBetween(x, y);
      } catch {
        // 다음 후보
      }
    }
    return generateKeyBetween(null, null);
  }
}

/** a와 b 사이에 n개를 한 번에. 여러 노드를 같은 자리에 차례로 넣을 때 키가 길어지지 않게 한다. */
export function positionsBetween(a: string | null, b: string | null, n: number): string[] {
  try {
    return generateNKeysBetween(a, b, n);
  } catch {
    const out: string[] = [];
    let prev = a;
    for (let i = 0; i < n; i++) out.push((prev = positionBetween(prev, b)));
    return out;
  }
}
