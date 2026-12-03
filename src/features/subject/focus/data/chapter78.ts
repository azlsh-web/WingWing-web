export type FocusChapterNumber = 7 | 8;
export type FocusConceptKey = `${'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h'}${number}`;
export type FocusFigureKey = `bio-${FocusChapterNumber}-${number}`;
export type FocusQuizId = `${string}-${string}-${string}-${string}-${string}` |
  `web:${FocusChapterNumber}:${string}` | `textbook:${FocusChapterNumber}:${string}` |
  `review:7:${string}` | `draft:${FocusChapterNumber}:${'main' | 'exam' | 'full'}:${string}` |
  `zip:${FocusChapterNumber}:${'ox' | 'mc3' | 'mc5'}:${string}` | `hash:${string}`;

export const focusColors = {
  background: '#16181e',
  blue: '#60a5fa',
  purple: '#c084fc',
  yellow: '#facc15',
  green: '#68d391',
  red: '#f87171',
} as const;

type DiagramColor = (typeof focusColors)[Exclude<keyof typeof focusColors, 'background'>];
type Fill = DiagramColor | typeof focusColors.background | 'none';
type ShapePaint = { fill: Fill; stroke?: DiagramColor; strokeWidth?: number };

export type FocusShape =
  | ({ type: 'rect'; x: number; y: number; width: number; height: number; rx?: number } & ShapePaint)
  | ({ type: 'circle'; cx: number; cy: number; r: number } & ShapePaint)
  | ({ type: 'ellipse'; cx: number; cy: number; rx: number; ry: number } & ShapePaint)
  | { type: 'path'; d: string; fill: Fill; stroke: DiagramColor; strokeWidth?: number; strokeDasharray?: string }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: DiagramColor }
  | ({ type: 'polygon'; points: string } & ShapePaint)
  | { type: 'text'; x: number; y: number; text: string; fill: DiagramColor; fontSize: number; textAnchor: 'middle' | 'start' | 'end' };

export type FocusDiagram = {
  viewBox: '0 0 240 125';
  background: typeof focusColors.background;
  label: string;
  shapes: readonly FocusShape[];
};

export type FocusGroup = { label: string; items: readonly string[] };
type FocusNodeContent = {
  id: string;
  title: string;
  conceptKeys: readonly [FocusConceptKey, ...FocusConceptKey[]];
  groups: readonly [FocusGroup, FocusGroup, FocusGroup];
  diagram: FocusDiagram;
  figureKeys?: readonly FocusFigureKey[];
  stepTalks?: readonly string[];
  nodeTalk?: string;
  bridgeToNext: string;
} & ({ trap?: never; trapTag?: never } | { trap: true; trapTag: `⚠ ${string}` }) & (
  | { layout: 'hier-svg' | 'flow-svg' }
  | { layout: 'compare'; table: { rowAxis: string; columns: readonly [string, string, ...string[]]; rows: readonly { label: string; cells: readonly string[] }[] } }
  | { layout: 'matrix'; matrix: { rowAxis: string; columnAxis: string; columns: readonly [string, string, ...string[]]; rows: readonly [{ label: string; cells: readonly string[] }, { label: string; cells: readonly string[] }, ...{ label: string; cells: readonly string[] }[]] } }
);

export type FocusNode = FocusNodeContent & { figureKeys: readonly FocusFigureKey[]; quizIds: readonly FocusQuizId[] };

type FocusSection<Node> = {
  id: string;
  title: string;
  units: readonly {
    id: string;
    title: string;
    omittedInClass?: true;
    nodes: readonly Node[];
  }[];
};

type ChapterContent<Node> = {
  chapter: FocusChapterNumber;
  title: string;
  chapterIntro: string;
  sections: readonly FocusSection<Node>[];
  chapterOutro: string;
};

export type FocusChapter = ChapterContent<FocusNode>;
export type FocusQuizLink = readonly [id: FocusQuizId, keys: readonly FocusConceptKey[]];

export function defineChapter(chapter: ChapterContent<FocusNodeContent>, quizLinks: readonly FocusQuizLink[]): FocusChapter {
  return {
    ...chapter,
    sections: chapter.sections.map((section) => ({
      ...section,
      units: section.units.map((unit) => ({
        ...unit,
        nodes: unit.nodes.map((node) => ({
          ...node,
          figureKeys: node.figureKeys ?? [],
          quizIds: quizLinks
            .filter(([, keys]) => keys.some((key) => node.conceptKeys.includes(key)))
            .map(([id]) => id),
        })),
      })),
    })),
  };
}

type GroupContent = readonly [title: string, ...items: string[]];

export function groups(first: GroupContent, second: GroupContent, third: GroupContent): FocusNodeContent['groups'] {
  return [
    { label: `① ${first[0]}`, items: first.slice(1) },
    { label: `② ${second[0]}`, items: second.slice(1) },
    { label: `③ ${third[0]}`, items: third.slice(1) },
  ];
}

export function diagram(label: string, shapes: readonly FocusShape[]): FocusDiagram {
  return { viewBox: '0 0 240 125', background: focusColors.background, label, shapes };
}

export function caption(x: number, y: number, text: string, fill: DiagramColor, fontSize = 11): FocusShape {
  return { type: 'text', x, y, text, fill, fontSize, textAnchor: 'middle' };
}

export function stroke(d: string, color: DiagramColor, strokeDasharray?: string): FocusShape {
  return { type: 'path', d, fill: 'none', stroke: color, strokeWidth: 2, strokeDasharray };
}

export function steps(label: string, entries: readonly [string, string, string], note: string): FocusDiagram {
  const { blue, purple, green, yellow } = focusColors;
  const colors = [blue, purple, green] as const;
  const boxes = entries.flatMap<FocusShape>((entry, i) => {
    const x = 6 + i * 80;
    const color = colors[i] ?? blue;
    return [
      { type: 'rect', x, y: 33, width: 68, height: 37, rx: 6, stroke: color, fill: 'none' },
      caption(x + 34, 56, entry, color, 10),
    ];
  });
  return diagram(label, [
    ...boxes, stroke('M76 51 H84 M81 48 L84 51 L81 54 M156 51 H164 M161 48 L164 51 L161 54', yellow),
    caption(120, 100, note, yellow, 10),
  ]);
}
