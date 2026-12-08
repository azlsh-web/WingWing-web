/**
 * 글자 0자 PDF 읽기 (DECISIONS 2026-12-08 글자 인식) — 순수 함수. 인식 엔진(ocr.ts)이 준 줄·낱말 상자를 쪽 글로 잇고,
 * 확신이 낮은 낱말·그림 속 잡음 줄을 교정 목록으로 남긴다. 만들기 AI는 같은 왕복에서 쪽 PDF를 보고 목록만 고쳐 돌려준다(교정.json).
 * 생명과학 맞춤이 아니라 어떤 0자 PDF에도 같은 규칙 — 기준값은 생명과학 12장 28쪽으로 잼(측정 판 rt/ocr/board.html).
 */
import type { MaterialPage } from '../../../types/schema';

/** 인식 엔진의 낱말 하나: 글 · 상자 [왼, 위, 오른, 아래] px · 확신 0~100 */
export type OcrWord = { t: string; b: [number, number, number, number]; c: number };
/** 인식 엔진의 줄 하나: 줄 글(띄어쓰기는 이것이 맞다) · 낱말들 (한글은 글자 하나가 낱말 하나일 때가 많다) */
export type OcrLine = { text: string; words: OcrWord[] };

/** 확신이 이보다 낮은 낱말은 교정 목록에 (28쪽: 낱말 9% · 이미 맞는 한글 낱말 38개) */
export const LOW_CONF = 50;
/**
 * 확신과 상관없이 의심하는 모양 — 이온 위첨자(Na⁺ → Na'), 한글·영어가 한 낱말에 섞임, 괄호 속 긴 숫자(기울인 영어가 숫자로),
 * 엉뚱한 기호. 이것이 없으면 이온 20개 중 6개를 놓친다.
 */
const ODD = /[A-Za-z][^\sA-Za-z0-9.,:;()\-/%+]|[가-힣][A-Za-z]|[A-Za-z][가-힣]|\(\d{5,}\)|[¥¢§®©™|{}[\]]/;
/** 쪽 위·아래 이만큼(높이 비율)은 쪽 머리·꼬리 — 두 단으로 나누지 않고 한 줄로 둔다 */
const EDGE = 0.06;

type Tok = { t: string; low: boolean; b: OcrWord['b'] };
type Seg = { y: number; col: 'L' | 'R' | 'F'; toks: Tok[] };

/** 줄 글의 띄어쓰기로 낱말 상자를 낱말(띄어 쓴 덩어리)로 묶는다. 낱말 하나라도 확신이 낮거나 모양이 이상하면 그 낱말을 의심 */
function tokens(line: OcrLine): Tok[] {
  const out: Tok[] = [];
  let cur = 0;
  let tk: Tok | null = null;
  for (const w of line.words) {
    if (!w.t.trim()) continue;
    const i = line.text.indexOf(w.t, cur);
    const space = i < 0 || /\s/.test(line.text.slice(cur, i));
    if (i >= 0) cur = i + w.t.length;
    if (space || !tk) { tk = { t: '', low: false, b: [...w.b] }; out.push(tk); }
    tk.t += w.t;
    tk.b = [Math.min(tk.b[0], w.b[0]), Math.min(tk.b[1], w.b[1]), Math.max(tk.b[2], w.b[2]), Math.max(tk.b[3], w.b[3])];
    if (w.c < LOW_CONF) tk.low = true;
  }
  for (const t of out) if (ODD.test(t.t)) t.low = true;
  return out;
}

/**
 * 두 단 사이 세로 빈 줄기: 쪽 가운데 30~70%에서 '양쪽에 낱말이 있고, 가로지르는 낱말이 없고, 틈이 넓은 줄'이 가장 많은 x.
 * 그런 줄이 셋 미만이면 한 단 쪽 (null).
 */
export function findGutter(lines: Tok[][], width: number): number | null {
  let best = 0;
  let xs: number[] = [];
  for (let x = Math.round(width * 0.3); x <= width * 0.7; x += 4) {
    let n = 0;
    for (const l of lines) {
      if (l.some((q) => q.b[0] < x && q.b[2] > x)) continue;
      const left = Math.max(...l.filter((q) => q.b[2] <= x).map((q) => q.b[2]));
      const right = Math.min(...l.filter((q) => q.b[0] >= x).map((q) => q.b[0]));
      // 단 사이 틈은 낱말 사이 틈보다 넓다 (줄 높이의 1.5배 넘게) — 그림 설명처럼 가로지르는 줄의 낱말 틈에 끌려가지 않게
      const h = Math.max(...l.map((q) => q.b[3] - q.b[1]));
      if (Number.isFinite(left) && Number.isFinite(right) && right - left > h * 1.5) n++;
    }
    if (n > best) { best = n; xs = [x]; } else if (n === best) xs.push(x);
  }
  // 가장 많은 줄이 갈리는 x들의 가운데 (빈 줄기의 가운데)
  return best >= 3 ? xs[Math.floor(xs.length / 2)]! : null;
}

/**
 * 인식 결과 → 쪽 글 + 교정 목록 (materials.pages 한 쪽).
 * 두 단 쪽: 인식 엔진은 왼쪽 단 한 줄과 오른쪽 단 한 줄을 한 줄로 이어 붙인다(28쪽 중 23쪽, 481줄) → 왼쪽 단을 끝까지, 그다음 오른쪽 단.
 * 그림·제목처럼 두 단을 가로지르는 줄이 나오면 거기서 끊어 차례를 지킨다.
 */
export function pageFromOcr(page: number, lines: OcrLine[], width: number, height: number): MaterialPage {
  const toks = lines.map(tokens).filter((l) => l.length);
  const gutter = findGutter(toks, width);
  const segs: Seg[] = [];
  for (const l of toks) {
    const y = Math.min(...l.map((q) => q.b[1]));
    const yb = Math.max(...l.map((q) => q.b[3]));
    const edge = y < height * EDGE || yb > height * (1 - EDGE);
    if (gutter === null || edge || l.some((q) => q.b[0] < gutter && q.b[2] > gutter)) { segs.push({ y, col: gutter === null ? 'L' : 'F', toks: l }); continue; }
    const left = l.filter((q) => q.b[2] <= gutter);
    const right = l.filter((q) => q.b[0] >= gutter);
    if (left.length) segs.push({ y, col: 'L', toks: left });
    if (right.length) segs.push({ y: Math.min(...right.map((q) => q.b[1])), col: 'R', toks: right });
  }
  segs.sort((a, b) => a.y - b.y);
  const ordered: Tok[][] = [];
  let left: Tok[][] = [];
  let right: Tok[][] = [];
  const flush = () => { ordered.push(...left, ...right); left = []; right = []; };
  for (const s of segs) {
    if (s.col === 'F') { flush(); ordered.push(s.toks); }
    else (s.col === 'L' ? left : right).push(s.toks);
  }
  flush();
  const textLines: string[] = [];
  const low: [number, number, string][] = [];
  const noise: number[] = [];
  for (const l of ordered) {
    const i = textLines.length;
    textLines.push(l.map((q) => q.t).join(' '));
    const bad = l.filter((q) => q.low);
    // 줄 절반 넘게 의심 = 그림 속 글자·잡음 → 줄 통째로 (AI가 고치거나 지운다)
    if (bad.length && bad.length > l.length / 2 && l.length >= 2) { noise.push(i); continue; }
    let at = 0;
    for (const q of l) { if (q.low) low.push([i, at, q.t]); at += q.t.length + 1; }
  }
  return { page, text: textLines.join('\n'), ocr: 'full', ...(low.length ? { low } : {}), ...(noise.length ? { noise } : {}) };
}

/** 쪽 머리·꼬리 띠만 읽은 쪽 (장·쪽 번호 찾기용). 머리 줄들 다음에 꼬리 줄들 — siteread가 앞 3줄·뒤 3줄을 본다 */
export function stripPage(page: number, top: string, bottom: string): MaterialPage {
  const lines = (s: string) => s.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return { page, text: [...lines(top), ...lines(bottom)].join('\n'), ocr: 'strip' };
}

/** 교정 목록 한 칸: 번호(교재-268-3) · 쪽 · 앞뒤 글 · 의심 글. line = 줄 묶음 통째(여러 줄이면 \n으로) */
export type FixItem = { id: string; materialId: string; pdfPage: number; kind: 'word' | 'line'; text: string; before: string; after: string };

/** 교정 목록 번호 — AI가 그대로 베껴 돌려준다. 자료 짧은 이름-PDF 쪽-순번 */
export const fixId = (short: string, pdfPage: number, k: number) => `${short}-${pdfPage}-${k}`;

/** 한 칸에 묶는 줄 수 상한 — 본문 한 문단을 통째로 다시 쓰게 하지 않게 */
const BLOCK_MAX = 8;
/** 글자·숫자가 없는 낱말(|, —, = …)은 고칠 값이 없어 묻지 않는다 (28쪽에서 109개) */
const askable = (word: string) => /[A-Za-z0-9가-힣]/.test(word);

type Group = { kind: 'word'; line: number; at: number; word: string } | { kind: 'line'; from: number; to: number };

/**
 * 쪽 하나의 교정 칸들 (읽는 차례). 저장된 low·noise에서 늘 같은 방법으로 만들어, 받은 번호를 다시 같은 칸에 맞춘다.
 * 의심 낱말이 하나뿐인 줄 → 낱말 칸, 둘 이상인 줄·잡음 줄 → 붙어 있는 것끼리 줄 칸(최대 8줄). 28쪽 1084칸 → 줄인 수는 DECISIONS.
 */
function groups(pg: MaterialPage): Group[] {
  const byLine = new Map<number, [number, string][]>();
  for (const [line, at, word] of pg.low ?? []) if (askable(word)) byLine.set(line, [...(byLine.get(line) ?? []), [at, word]]);
  const lineFlag = new Set<number>(pg.noise ?? []);
  for (const [line, ws] of byLine) if (ws.length >= 2) lineFlag.add(line);
  // 묶음 바로 옆의 낱말 하나짜리 줄도 묶음에 (그림 속 글자는 줄마다 한두 낱말씩 흩어져 나온다)
  for (const line of [...byLine.keys()].sort((a, b) => a - b)) if (lineFlag.has(line - 1) || lineFlag.has(line + 1)) lineFlag.add(line);
  const out: Group[] = [];
  let block: { from: number; to: number } | null = null;
  const close = () => { if (block) out.push({ kind: 'line', ...block }); block = null; };
  const all = [...new Set([...lineFlag, ...byLine.keys()])].sort((a, b) => a - b);
  for (const line of all) {
    if (lineFlag.has(line)) {
      if (block && block.to === line - 1 && line - block.from < BLOCK_MAX) block.to = line;
      else { close(); block = { from: line, to: line }; }
      continue;
    }
    close();
    const [at, word] = byLine.get(line)![0]!;
    out.push({ kind: 'word', line, at, word });
  }
  close();
  return out;
}

/** 쪽 하나의 교정 목록. 낱말 칸의 앞뒤 글은 같은 줄에서 12자씩 (AI가 쪽 그림에서 자리를 찾게) */
export function pageFixes(short: string, materialId: string, pg: MaterialPage): FixItem[] {
  const lines = pg.text.split('\n');
  const out: FixItem[] = [];
  groups(pg).forEach((g, i) => {
    const id = fixId(short, pg.page, i + 1);
    if (g.kind === 'line') { out.push({ id, materialId, pdfPage: pg.page, kind: 'line', text: lines.slice(g.from, g.to + 1).join('\n'), before: '', after: '' }); return; }
    const l = lines[g.line] ?? '';
    if (l.slice(g.at, g.at + g.word.length) !== g.word) return; // 쪽 글이 바뀌었으면 건너뛴다
    out.push({ id, materialId, pdfPage: pg.page, kind: 'word', text: g.word, before: l.slice(Math.max(0, g.at - 12), g.at), after: l.slice(g.at + g.word.length, g.at + g.word.length + 12) });
  });
  return out;
}

/**
 * 받은 교정(번호 → 고친 글)을 쪽 글에 넣는다. 낱말 칸은 그 자리만, 줄 칸은 그 줄들을 고친 글로 바꾸고 빈 값이면 지운다.
 * 고친 칸은 목록에서 빼고(다음에 다시 묻지 않게) 남은 칸의 줄 번호를 맞춘다. 쪽 글이 그새 바뀌어 자리가 안 맞는 낱말은 그대로 둔다.
 */
export function applyFixes(short: string, pg: MaterialPage, fixes: Record<string, string>): { page: MaterialPage; applied: number } {
  const lines = pg.text.split('\n');
  // 원래 줄마다 새 줄들 — 줄 칸은 줄 수가 바뀔 수 있다
  const out: string[][] = lines.map((l) => [l]);
  const touched = new Set<number>();
  let applied = 0;
  groups(pg).forEach((g, i) => {
    const v = fixes[fixId(short, pg.page, i + 1)];
    if (v === undefined) return;
    if (g.kind === 'word') {
      const l = lines[g.line] ?? '';
      if (l.slice(g.at, g.at + g.word.length) !== g.word) return;
      out[g.line] = [l.slice(0, g.at) + v.trim() + l.slice(g.at + g.word.length)];
    } else {
      const next = v.split('\n').map((x) => x.trim()).filter(Boolean);
      for (let line = g.from; line <= g.to; line++) out[line] = line === g.from ? next : [];
    }
    for (let line = g.kind === 'word' ? g.line : g.from; line <= (g.kind === 'word' ? g.line : g.to); line++) touched.add(line);
    applied += 1;
  });
  // 남은 칸: 고친 줄의 칸은 빼고(자리가 바뀌었다), 나머지는 새 줄 번호로
  const at = (line: number) => out.slice(0, line).reduce((n, x) => n + x.length, 0);
  const low = (pg.low ?? []).filter(([line]) => !touched.has(line)).map(([line, a, word]) => [at(line), a, word] as [number, number, string]);
  const noise = (pg.noise ?? []).filter((line) => !touched.has(line)).map(at);
  const { low: _l, noise: _n, ...rest } = pg;
  void _l; void _n;
  return { page: { ...rest, text: out.flat().join('\n'), ...(low.length ? { low } : {}), ...(noise.length ? { noise } : {}) }, applied };
}

/** 교정 번호 → 자료 짧은 이름 · PDF 쪽 (교재-268-3 → 교재, 268). 짧은 이름에 '-'가 있어도 뒤 두 칸으로 나눈다 */
export function parseFixId(id: string): { short: string; pdfPage: number } | null {
  const m = /^(.+)-(\d+)-(\d+)$/.exec(id.trim());
  return m ? { short: m[1]!, pdfPage: Number(m[2]) } : null;
}
