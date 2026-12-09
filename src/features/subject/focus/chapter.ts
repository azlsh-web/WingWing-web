/** 장 단위 전용 데이터(data/ch*.ts) → 집중모드 노드. 두 파일 모양(chapter78 · chapterData)이 함께 만족하는 최소 모양만 읽는다 */
import type { FocusBody, FocusDiagram, FocusItem, FocusNode, FocusShape } from './types';

type Grid = { rowAxis: string; columnAxis?: string; columns: readonly string[]; rows: readonly { label: string; cells: readonly string[] }[] };
export type ChapterNode = {
  id: string;
  title: string;
  layout: 'hier-svg' | 'flow-svg' | 'compare' | 'matrix';
  conceptKeys: readonly string[];
  groups: readonly { label: string; items: readonly string[] }[];
  diagram: { viewBox: string; label: string; shapes: readonly FocusShape[] };
  figureKeys: readonly string[];
  quizIds: readonly string[];
  /** 치탁 설명: 묶음 ①②③ 순서, 함정이 있으면 그다음 하나 더 */
  stepTalks?: readonly string[];
  /** 예전 대사(노드에 하나) — stepTalks를 채우기 전까지만 쓴다 */
  nodeTalk?: string;
  bridgeToNext: string;
  trapTag?: string;
  table?: Grid;
  matrix?: Grid;
};
export type ChapterData = {
  chapter: number;
  title: string;
  chapterIntro: string;
  chapterOutro: string;
  sections: readonly { id: string; title: string; units: readonly { id: string; title: string; omittedInClass?: true; nodes: readonly ChapterNode[] }[] }[];
};
/** 과목에 맞춘 장 하나: 개념 키를 사이트 개념 제목으로 바꿀 수 있다 */
export type FocusChapterSet = { subject: string; chapter: ChapterData; titles: Readonly<Record<string, string>> };

export const isChapter = (v: unknown): v is ChapterData => typeof v === 'object' && v !== null && 'chapter' in v && 'sections' in v && 'chapterIntro' in v;

/** 전용 데이터의 글은 마크다운이 아니다 — "1930~1940"이 취소선이 되지 않게 */
export const plain = (text: string) => text.replace(/[\\`*_~|<>[\]$=#]/g, '\\$&');

const item = (g: { label: string; items: readonly string[] }): FocusItem => ({ text: plain(g.label.replace(/^[①-⑳]\s*/, '')), sub: g.items.map(plain), cue: true });

function body(n: ChapterNode): FocusBody {
  const items = n.groups.map(item);
  const rows = (g: Grid) => g.rows.map((r) => ({ label: plain(r.label), values: r.cells.map(plain) }));
  if (n.layout === 'matrix' && n.matrix) return { layout: 'matrix', corner: [n.matrix.rowAxis, n.matrix.columnAxis].filter(Boolean).map((a) => plain(a!)).join(' ＼ '), cols: n.matrix.columns.map(plain), rows: rows(n.matrix), items };
  if (n.layout === 'compare' && n.table) return { layout: 'compare', corner: plain(n.table.rowAxis), targets: n.table.columns.map(plain), rows: rows(n.table), items };
  // 흐름 화살표는 도형 그림에 이미 있다
  return n.layout === 'flow-svg' ? { layout: 'flow-svg', flows: [], items } : { layout: 'hier-svg', items };
}

/** 표와 똑같은 글자를 네모 · 선으로 다시 적기만 한 그림은 뺀다 (이름표 하나는 봐준다). 곡선 · 원이 있으면 뜻이 있는 그림이다 */
function repeatsTable(n: ChapterNode): boolean {
  const grid = n.table ?? n.matrix;
  if (!grid || n.diagram.shapes.some((s) => s.type !== 'text' && s.type !== 'rect' && s.type !== 'line')) return false;
  const has = new Set([...grid.columns, ...grid.rows.flatMap((r) => [r.label, ...r.cells])]);
  return n.diagram.shapes.filter((s) => s.type === 'text' && !has.has(s.text)).length <= 1;
}

/** matched = 이 노드가 대신하는 자동 변환 노드들 */
export function chapterNode(n: ChapterNode, matched: FocusNode[], omitted: boolean): FocusNode {
  const figs = new Map<string, FocusDiagram>(n.figureKeys.map((key) => [key, { kind: 'fig', key, alt: n.title }]));
  for (const m of matched) for (const d of m.diagrams ?? []) if (d.kind === 'fig') figs.set(d.key, d);
  const out = matched.filter((m) => m.out);
  return {
    ...body(n),
    id: n.id,
    blockIds: matched.flatMap((m) => m.blockIds),
    readings: matched.flatMap((m) => m.readings ?? []),
    quizRefs: n.quizIds,
    title: plain(n.title),
    diagrams: [...(repeatsTable(n) ? [] : [{ kind: 'shapes' as const, ...n.diagram }]), ...figs.values()],
    traps: [...(n.trapTag ? [plain(n.trapTag.replace(/^⚠\s*/, ''))] : []), ...matched.flatMap((m) => m.traps ?? [])],
    // 치탁 대사만 **핵심어**를 쓰는 한 줄 마크다운
    stepTalks: n.stepTalks ?? Array.from({ length: n.groups.length + (n.trapTag || matched.some((m) => m.traps?.length) ? 1 : 0) }, () => n.nodeTalk ?? ''),
    next: n.bridgeToNext,
    out: out.length === matched.length && out.length ? '시험 제외' : out.length ? `시험 제외: ${out.map((m) => m.title).join(' · ')}` : omitted ? '수업에서 생략' : undefined,
  };
}
