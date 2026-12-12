/**
 * 학습 그림 띠 — 개념 끝에 이어 붙은 학습 그림(`![키워드](fig:i<장>-…)`)을 한 줄 띠로 묶는다 (2026-12-13).
 * 그림 줄을 그대로 그리면 본문 폭 2/3 크기로 세로로 쌓여 개념 하나가 그림으로 도배됐다.
 * 띠는 작은 그림을 가로로 넘겨 보고, 누르면 크게 본다(Figure.tsx FigureStrip). 교재 그림·도식은 지금처럼 같은 배율로 둔다.
 * 저장된 글(뼈대)은 바꾸지 않고 그릴 때만 묶어서, 이미 넣은 장과 앞으로 넣을 장이 똑같이 보인다.
 */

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
