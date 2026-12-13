/**
 * 🕘 버전 기록의 줄 단위 차이 — 두 버전의 글을 줄로 나눠 같은 줄 · 더한 줄 · 뺀 줄로 늘어놓는다.
 * 새 의존성 없이 가장 긴 공통 줄(LCS)로 맞춘다. 앞뒤가 같은 줄은 먼저 떼어 표를 작게 하고,
 * 그래도 너무 크면(아주 긴 글) 가운데를 통째로 뺀 줄 → 더한 줄로 보여 준다(화면이 멈추지 않게).
 */

export type LineDiff = { kind: 'same' | 'add' | 'del'; text: string };

/** 가운데 칸 수(줄 × 줄)가 이보다 크면 맞추지 않는다 — 약 2,000줄 × 1,000줄 */
const MAX_CELLS = 2_000_000;

/** 빈 글은 줄이 없다 (빈 줄 하나로 세지 않게) */
const linesOf = (text: string) => (text === '' ? [] : text.split(/\r?\n/));

/** before → after 줄 차이. 바뀐 묶음 안에서는 뺀 줄이 더한 줄보다 먼저 온다 */
export function diffLines(before: string, after: string): LineDiff[] {
  const a = linesOf(before);
  const b = linesOf(after);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const same = (text: string): LineDiff => ({ kind: 'same', text });
  const out: LineDiff[] = a.slice(0, head).map(same);
  const midA = a.slice(head, a.length - tail);
  const midB = b.slice(head, b.length - tail);
  out.push(...middle(midA, midB));
  out.push(...a.slice(a.length - tail).map(same));
  return out;
}

/** 앞뒤를 뗀 가운데: LCS 표를 뒤에서부터 채우고 앞에서부터 따라간다 */
function middle(a: string[], b: string[]): LineDiff[] {
  const n = a.length;
  const m = b.length;
  if (!n || !m || n * m > MAX_CELLS) {
    return [...a.map((text): LineDiff => ({ kind: 'del', text })), ...b.map((text): LineDiff => ({ kind: 'add', text }))];
  }
  const w = m + 1;
  // lcs[i * w + j] = a[i..] 와 b[j..] 의 가장 긴 공통 줄 수
  const lcs = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * w + j] = a[i] === b[j] ? lcs[(i + 1) * w + j + 1]! + 1 : Math.max(lcs[(i + 1) * w + j]!, lcs[i * w + j + 1]!);
    }
  }
  const out: LineDiff[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ kind: 'same', text: a[i]! }); i++; j++; }
    else if (lcs[(i + 1) * w + j]! >= lcs[i * w + j + 1]!) { out.push({ kind: 'del', text: a[i]! }); i++; }
    else { out.push({ kind: 'add', text: b[j]! }); j++; }
  }
  while (i < n) out.push({ kind: 'del', text: a[i++]! });
  while (j < m) out.push({ kind: 'add', text: b[j++]! });
  return out;
}

/** 화면에 늘어놓을 줄: 차이 줄 그대로, 또는 접어 둔 같은 줄 묶음 */
export type DiffRow = LineDiff | { kind: 'skip'; count: number };

/**
 * 바뀐 곳에서 멀리 떨어진 같은 줄은 접는다 — 긴 개념에서 한 줄만 고쳐도 한눈에 보이게.
 * 바뀐 줄 앞뒤로 context줄씩 남기고, 접을 줄이 2줄 이상일 때만 접는다(한 줄을 접으면 더 길어 보인다).
 * 바뀐 줄이 하나도 없으면 빈 목록.
 */
export function foldSame(diff: LineDiff[], context = 2): DiffRow[] {
  if (!diff.some((l) => l.kind !== 'same')) return [];
  const keep = diff.map(() => false);
  diff.forEach((l, i) => {
    if (l.kind === 'same') return;
    for (let k = Math.max(0, i - context); k <= Math.min(diff.length - 1, i + context); k++) keep[k] = true;
  });
  const out: DiffRow[] = [];
  for (let i = 0; i < diff.length;) {
    if (keep[i]) { out.push(diff[i]!); i++; continue; }
    let j = i;
    while (j < diff.length && !keep[j]) j++;
    if (j - i >= 2) out.push({ kind: 'skip', count: j - i });
    else out.push(...diff.slice(i, j));
    i = j;
  }
  return out;
}
