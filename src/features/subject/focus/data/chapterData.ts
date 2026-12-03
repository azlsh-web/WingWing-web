import type { Id, Quiz } from '../../../../types/schema';

export const focusPalette = {
  background: '#16181e',
  blue: '#60a5fa',
  purple: '#c084fc',
  yellow: '#facc15',
  green: '#68d391',
  red: '#f87171',
} as const;

const colors = [focusPalette.blue, focusPalette.purple, focusPalette.yellow, focusPalette.green, focusPalette.red] as const;
type Ink = (typeof colors)[number];
type Fill = Ink | typeof focusPalette.background | 'none';

export type FocusShape =
  | { type: 'rect'; x: number; y: number; width: number; height: number; rx?: number; fill: Fill; stroke?: Ink }
  | { type: 'circle'; cx: number; cy: number; r: number; fill: Fill; stroke?: Ink }
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: Fill; stroke?: Ink }
  | { type: 'path'; d: string; fill: Fill; stroke: Ink; strokeWidth?: number }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: Ink }
  | { type: 'polygon'; points: string; fill: Fill }
  | { type: 'text'; x: number; y: number; text: string; fill: Ink; textAnchor: 'start' | 'middle' | 'end'; fontSize: number };

export type FocusDiagram = {
  viewBox: '0 0 240 125';
  background: typeof focusPalette.background;
  label: string;
  shapes: readonly FocusShape[];
};

type Group = readonly [title: string, ...items: [string, ...string[]]];
type Groups = readonly [Group, Group, Group];
type FocusGroup = { label: string; items: readonly string[] };
type TableRow = readonly [label: string, ...cells: string[]];
type TableInput = { rowAxis: string; columns: readonly [string, string, ...string[]]; rows: readonly TableRow[] };
type MatrixRow = readonly [label: string, first: string, second: string];
type MatrixInput = {
  rowAxis: string;
  columnAxis: string;
  columns: readonly [string, string];
  rows: readonly [MatrixRow, MatrixRow];
};
type CompareTable = Omit<TableInput, 'rows'> & { rows: readonly { label: string; cells: readonly string[] }[] };
type MatrixTable = CompareTable & { columnAxis: string };

type FocusLayout = { groups: readonly FocusGroup[]; diagram: FocusDiagram } & (
  | { layout: 'hier-svg' | 'flow-svg' }
  | { layout: 'compare'; table: CompareTable }
  | { layout: 'matrix'; matrix: MatrixTable }
);

type ChapterNumber = 9 | 12 | 13;
type ExamTrap = { trap: true; trapTag: `⚠ ${string}` };
type QuizRef = `${string}-${string}-${string}-${string}-${string}` | `hash:${string}` |
  `web:9:${string}` | `review:9:${string}` | `textbook:${ChapterNumber}:${string}`;
type ConceptSource = { quizIds?: readonly QuizRef[]; figures?: readonly string[] };
export type ChapterSources = Readonly<Record<string, ConceptSource>>;

type NodeDraft = FocusLayout & {
  keys: string;
  title: string;
  stepTalks?: readonly string[];
  nodeTalk?: string;
  bridgeToNext: string;
  trapTag?: ExamTrap['trapTag'];
};

export type FocusNode = FocusLayout & {
  id: string;
  title: string;
  conceptKeys: readonly string[];
  figureKeys: readonly string[];
  /** 운영 UUID, 원고의 문제 해시, 교재·과제의 문항 번호. */
  quizIds: readonly QuizRef[];
  stepTalks?: readonly string[];
  nodeTalk?: string;
  bridgeToNext: string;
} & (ExamTrap | { trap?: never; trapTag?: never });

type FocusUnit = { id: string; title: string; omittedInClass?: true; nodes: readonly FocusNode[] };
type FocusSection = { id: string; title: string; units: readonly FocusUnit[] };

export type FocusChapter = {
  chapter: ChapterNumber;
  title: string;
  chapterIntro: string;
  chapterOutro: string;
  sections: readonly FocusSection[];
};

type UnitDraft = readonly [title: string, nodes: readonly NodeDraft[], omittedInClass?: true];
type SectionDraft = readonly [title: string, units: readonly UnitDraft[]];

export function buildChapter(
  source: ChapterSources,
  { sections, ...chapter }: Omit<FocusChapter, 'sections'> & { sections: readonly SectionDraft[] },
): FocusChapter {
  return {
    ...chapter,
    sections: sections.map(([title, units], sectionIndex) => {
      const id = `${chapter.chapter}.${sectionIndex + 1}`;
      return {
        id,
        title,
        units: units.map(([unitTitle, nodes, omittedInClass], unitIndex) => ({
          id: /^\d+\.\d+\.\d+/.exec(unitTitle)?.[0] ?? `${id}.unit-${unitIndex + 1}`,
          title: unitTitle,
          ...(omittedInClass ? { omittedInClass } : {}),
          nodes: nodes.map(({ keys, trapTag, ...node }): FocusNode => {
            const conceptKeys = keys.split(' ');
            const content = {
              ...node,
              id: `ch${chapter.chapter}-${conceptKeys[0]}`,
              conceptKeys,
              figureKeys: [...new Set(conceptKeys.flatMap((key) => source[key]?.figures ?? []))],
              quizIds: [...new Set(conceptKeys.flatMap((key) => source[key]?.quizIds ?? []))],
            };
            return trapTag ? { ...content, trap: true, trapTag } : content;
          }),
        })),
      };
    }),
  };
}

/** 현재 과목에서 풀 수 있는 문제만 찾는다. 같은 내용의 여러 차수도 모두 남긴다. */
export function resolveFocusQuizIds(
  node: Pick<FocusNode, 'quizIds'>,
  quizzes: readonly Pick<Quiz, 'id' | 'contentHash' | 'retired'>[],
): Id[] {
  const refs = new Set<string>(node.quizIds);
  return quizzes
    .filter(({ id, contentHash, retired }) => !retired && (refs.has(id) || refs.has(`hash:${contentHash}`)))
    .map(({ id }) => id);
}

function layer(groups: Groups): readonly FocusGroup[] {
  return groups.map(([title, ...items], index) => ({ label: `${['①', '②', '③'][index]} ${title}`, items }));
}

export function diagram(label: string, shapes: readonly FocusShape[]): FocusDiagram {
  return { viewBox: '0 0 240 125', background: focusPalette.background, label, shapes };
}

function caption(x: number, y: number, text: string, fill: Ink): FocusShape {
  return { type: 'text', x, y, text, fill, textAnchor: 'middle', fontSize: 8 };
}

function line(x1: number, y1: number, x2: number, y2: number, stroke: Ink): FocusShape {
  return { type: 'line', x1, y1, x2, y2, stroke };
}

function box(x: number, y: number, text: string, color: Ink): FocusShape[] {
  return [
    { type: 'rect', x: x - 32, y: y - 11, width: 64, height: 22, rx: 5, fill: focusPalette.background, stroke: color },
    caption(x, y + 3, text, color),
  ];
}

function ink(index: number): Ink {
  return colors[index % colors.length] ?? focusPalette.blue;
}

function branch(root: string, leaves: readonly string[]): FocusDiagram {
  const positions = leaves.map((_, index) => ({
    x: leaves.length === 2 ? 80 + (80 * index) : [40, 120, 200, 80, 160][index] ?? 120,
    y: index < 3 ? 65 : 105,
  }));
  return diagram(`${root}의 항목`, [
    line(120, 29, 120, 42, focusPalette.blue),
    line(Math.min(...positions.map(({ x }) => x)), 42, Math.max(...positions.map(({ x }) => x)), 42, focusPalette.blue),
    ...positions.flatMap(({ x, y }, index) => [line(x, 42, x, y - 11, ink(index + 1)), ...box(x, y, leaves[index] ?? '', ink(index + 1))]),
    ...box(120, 19, root, focusPalette.blue),
  ]);
}

export function hierarchy(root: string, leaves: readonly string[], groups: Groups) {
  return { layout: 'hier-svg' as const, diagram: branch(root, leaves), groups: layer(groups) };
}

export function flow(steps: readonly string[], groups: Groups) {
  const positions = steps.map((_, index) => ({ x: [40, 120, 200, 200, 120, 40][index] ?? 40, y: index < 3 ? 39 : 87 }));
  const shapes: FocusShape[] = [];
  positions.forEach(({ x, y }, index) => {
    const next = positions[index + 1];
    const color = ink(index);
    if (next) {
      const dx = Math.sign(next.x - x);
      const dy = Math.sign(next.y - y);
      const endX = next.x - dx * 35;
      const endY = next.y - dy * 14;
      shapes.push(line(x + dx * 33, y + dy * 12, endX, endY, color));
      const baseX = endX - dx * 5;
      const baseY = endY - dy * 5;
      shapes.push({ type: 'polygon', points: `${endX},${endY} ${baseX + dy * 3},${baseY + dx * 3} ${baseX - dy * 3},${baseY - dx * 3}`, fill: color });
    }
    shapes.push(...box(x, y, steps[index] ?? '', color));
  });
  return { layout: 'flow-svg' as const, diagram: diagram(steps.join(' → '), shapes), groups: layer(groups) };
}

export function compare(root: string, { rows, ...table }: TableInput, groups: Groups) {
  return {
    layout: 'compare' as const,
    table: { ...table, rows: rows.map(([label, ...cells]) => ({ label, cells })) },
    diagram: branch(root, table.columns),
    groups: layer(groups),
  };
}

export function matrix(root: string, { rows, ...axes }: MatrixInput, groups: Groups) {
  const shapes: FocusShape[] = [caption(120, 19, root, focusPalette.blue)];
  axes.columns.forEach((heading, index) => {
    shapes.push(caption(111 + (88 * index), 41, heading, focusPalette.purple));
  });
  rows.forEach(([heading, ...cells], row) => {
    const y = 63 + (34 * row);
    shapes.push(caption(31, y + 3, heading, focusPalette.yellow));
    cells.forEach((cell, column) => {
      shapes.push(...box(111 + (88 * column), y, cell, ink(row + column + 2)));
    });
  });
  return {
    layout: 'matrix' as const,
    matrix: { ...axes, rows: rows.map(([label, ...cells]) => ({ label, cells })) },
    diagram: diagram(root, shapes),
    groups: layer(groups),
  };
}
