/**
 * 학습 그림 띠 — 개념 끝에 이어 붙은 학습 그림(`![키워드](fig:i<장>-…)`)을 한 줄 띠로 묶는다 (2026-12-13).
 * 그림 줄을 그대로 그리면 본문 폭 2/3 크기로 세로로 쌓여 개념 하나가 그림으로 도배됐다.
 * 띠는 작은 그림을 가로로 넘겨 보고, 누르면 크게 본다(Figure.tsx FigureStrip). 교재 그림·도식은 지금처럼 같은 배율로 둔다.
 * 저장된 글(뼈대)은 바꾸지 않고 그릴 때만 묶어서, 이미 넣은 장과 앞으로 넣을 장이 똑같이 보인다.
 *
 * 개념 본문(학습 화면 LearningContent)은 'concept' 모드 — 교재 그림·도식도 세로로 크게 놓이면 지친다는 말에 (2026-12-13)
 * 한 개념의 그림을 모두 띠 하나로 모은다: 교재 그림·도식 먼저, 학습 그림 다음(각각 글 순서). 문제·포스트잇·펫쌤 설명은 그림이 글의 일부라 그대로 둔다.
 */

/** 띠로 묶는 범위 — learning: 학습 그림만(기본) · concept: 개념 본문의 그림 전부 (학습 화면 LearningContent만) */
export type FigureStripMode = 'learning' | 'concept';

/** 학습 그림 키: i<장>-<개념>-<번호> (workflow.ts FIGURE_KEYS의 학습 그림과 같은 규칙) */
export const LEARNING_FIG = /^fig:i\d+-/;

type MdNode = { type: string; url?: string; value?: string; children?: MdNode[]; data?: Record<string, unknown> };

const isLearning = (n: MdNode) => n.type === 'image' && LEARNING_FIG.test(n.url ?? '');
/** 그림 줄 사이의 줄바꿈·빈 글자 */
const isGap = (n: MdNode) => n.type === 'break' || (n.type === 'text' && !(n.value ?? '').trim());

const strip = (children: MdNode[]): MdNode => ({ type: 'figureStrip', data: { hName: 'div', hProperties: { className: ['ui-fig-strip'] } }, children });

function trimGaps(nodes: MdNode[]): MdNode[] {
  let a = 0, b = nodes.length;
  while (a < b && isGap(nodes[a]!)) a++;
  while (b > a && isGap(nodes[b - 1]!)) b--;
  return nodes.slice(a, b);
}

/** 문단 하나를 [글 문단 · 띠 · 글 문단 …]으로 나눈다. 학습 그림이 없으면 null */
function splitParagraph(p: MdNode): MdNode[] | null {
  const kids = p.children ?? [];
  if (!kids.some(isLearning)) return null;
  const out: MdNode[] = [];
  let para: MdNode[] = [];
  let figs: MdNode[] = [];
  const flushPara = () => { const body = trimGaps(para); if (body.length) out.push({ ...p, children: body }); para = []; };
  const flushFigs = () => { if (figs.length) out.push(strip(figs)); figs = []; };
  for (const n of kids) {
    if (isLearning(n)) { flushPara(); figs.push(n); }
    else if (isGap(n) && figs.length) continue; // 그림 줄 사이 줄바꿈은 버린다
    else { flushFigs(); para.push(n); }
  }
  flushFigs();
  flushPara();
  return out;
}

function walk(node: MdNode) {
  if (!node.children) return;
  const out: MdNode[] = [];
  for (const child of node.children) {
    const parts = child.type === 'paragraph' ? splitParagraph(child) : null;
    if (parts) out.push(...parts);
    else { walk(child); out.push(child); }
  }
  node.children = out;
}

/** remark 플러그인 */
export const remarkFigureStrip = () => (tree: MdNode) => walk(tree);

// ── 개념 모드: 한 개념(절)의 그림을 모두 띠 하나로

/** 우리 저장소 그림(fig:키)만 모은다. 바깥 주소 그림은 어차피 "그림 없음"이라 그 자리에 둔다 */
const isFig = (n: MdNode) => n.type === 'image' && (n.url ?? '').startsWith('fig:');
/** 그림을 빼고 나서 비면 지우는 틀 (목록 · 항목 · 인용). 표 칸 속 그림은 표의 일부라 건드리지 않는다 */
const CONTAINERS = new Set(['list', 'listItem', 'blockquote']);
/** 항목 표시 줄 "▸ 키 {교재 …}" (workflow/format.ts의 ITEM과 같은 모양) */
const ITEM_LINE = /^▸\s+\S+\s*(?:\{[^}]*\})?[ \t]*(?:\n|$)/;
/** 개념(절)을 나누는 블록: 제목 · 가로줄 · 항목 표시 줄로 시작하는 문단. 저장된 개념 블록은 하나에 개념 하나지만, 여러 개념이 한 글에 들어와도 섞지 않게 */
const isBoundary = (n: MdNode) => n.type === 'heading' || n.type === 'thematicBreak'
  || (n.type === 'paragraph' && n.children?.[0]?.type === 'text' && ITEM_LINE.test(n.children[0].value ?? ''));

/** 글 조각 앞뒤의 줄바꿈 · 빈 글자를 깎는다 (빠진 그림 자리에 남은 것) */
function trimRun(nodes: MdNode[]): MdNode[] {
  const r = trimGaps(nodes);
  const trim = (i: number, re: RegExp) => { const n = r[i]; if (n?.type === 'text') r[i] = { ...n, value: (n.value ?? '').replace(re, '') }; };
  trim(0, /^\s+/);
  trim(r.length - 1, /\s+$/);
  return r;
}

/** 문단 글에서 그림을 뺀다. 그림 앞뒤 글은 줄바꿈 하나로 잇는다 — 글자는 그대로 */
function withoutFigs(kids: MdNode[]): MdNode[] {
  const runs: MdNode[][] = [[]];
  for (const n of kids) { if (isFig(n)) runs.push([]); else runs[runs.length - 1]!.push(n); }
  const out: MdNode[] = [];
  for (const r of runs.map(trimRun).filter((r) => r.length)) {
    if (out.length) out.push({ type: 'text', value: '\n' });
    for (const n of r) {
      const prev = out[out.length - 1];
      if (n.type === 'text' && prev?.type === 'text') out[out.length - 1] = { ...prev, value: (prev.value ?? '') + (n.value ?? '') };
      else out.push(n);
    }
  }
  return out;
}

/** 목록 · 인용 속 문단에서 그림을 뽑아 figs에 모은다(글 순서). 그림만 있던 문단 · 항목은 지운다. 뽑은 게 있으면 true */
function pullFigs(node: MdNode, figs: MdNode[]): boolean {
  if (!node.children) return false;
  let found = false;
  const out: MdNode[] = [];
  for (const c of node.children) {
    if (c.type === 'paragraph' && c.children?.some(isFig)) {
      found = true;
      figs.push(...c.children.filter(isFig));
      const body = withoutFigs(c.children);
      if (body.length) out.push({ ...c, children: body });
      continue;
    }
    if (CONTAINERS.has(c.type) && pullFigs(c, figs)) {
      found = true;
      if (!c.children?.length) continue;
    }
    out.push(c);
  }
  node.children = out;
  return found;
}

/**
 * 개념 하나(맨 위 블록들)의 그림을 띠 하나로. 띠는 마지막 그림이 있던 자리에 맨 위 블록으로 놓는다 —
 * 그림 줄이 "- 글머리" 바로 뒤에 빈 줄 없이 붙으면 그 항목 문단에 이어진 글로 읽혀서, 목록 안이 아니라 목록 뒤에 둔다.
 */
function gatherSection(blocks: MdNode[]): MdNode[] {
  const figs: MdNode[] = [];
  const out: MdNode[] = [];
  let at = -1;
  for (const b of blocks) {
    if (b.type === 'paragraph' && b.children?.some(isFig)) {
      // 맨 위 문단: 마지막 그림 뒤에 글이 이어지면 그 글은 띠 뒤 문단으로
      const kids = b.children;
      let last = kids.length - 1;
      while (!isFig(kids[last]!)) last--;
      figs.push(...kids.slice(0, last + 1).filter(isFig));
      const before = withoutFigs(kids.slice(0, last + 1));
      if (before.length) out.push({ ...b, children: before });
      at = out.length;
      const after = trimRun(kids.slice(last + 1));
      if (after.length) out.push({ ...b, children: after });
    } else if (CONTAINERS.has(b.type) && pullFigs(b, figs)) {
      if (b.children?.length) out.push(b);
      at = out.length;
    } else out.push(b);
  }
  if (!figs.length) return blocks;
  const ordered = [...figs.filter((f) => !isLearning(f)), ...figs.filter(isLearning)];
  out.splice(at, 0, strip(ordered));
  return out;
}

function gatherConcepts(tree: MdNode) {
  const out: MdNode[] = [];
  let section: MdNode[] = [];
  for (const n of tree.children ?? []) {
    if (isBoundary(n) && section.length) { out.push(...gatherSection(section)); section = []; }
    section.push(n);
  }
  out.push(...gatherSection(section));
  tree.children = out;
}

/** remark 플러그인 — 개념 본문 전용 */
export const remarkConceptFigures = () => (tree: MdNode) => gatherConcepts(tree);

export type StripItem = { key: string; src: string | undefined; alt: string };

type HastNode = { type: string; tagName?: string; properties?: Record<string, unknown>; children?: HastNode[] };

/** 띠(hast div) 안의 그림들 → 키 · 실제 주소 · 키워드 */
export function stripItems(node: HastNode, resolveAsset?: (key: string) => string | undefined): StripItem[] {
  return (node.children ?? [])
    .filter((c) => c.type === 'element' && c.tagName === 'img')
    .map((c) => {
      const src = String(c.properties?.src ?? '');
      const key = src.startsWith('fig:') ? src.slice(4) : '';
      return { key, src: key ? resolveAsset?.(key) : undefined, alt: String(c.properties?.alt ?? '') };
    });
}
