/** 노드 왼쪽 도식: 전용 SVG · 과목 그림, 없으면 글에서 만든 단순 SVG */
import { Figure } from '../../../ui';
import { SvgBlank } from './blank';
import { circled, shortLabel } from './text';
import type { FocusDiagram, FocusNode, FocusShape } from './types';

const WIDTH = 240;
const ROW = 46;

/** 위계: 세로 줄기에서 ①②③으로 갈라지는 나무 */
function HierSvg({ labels, title }: { labels: (string | undefined)[]; title: string }) {
  const height = labels.length * ROW + 12;
  return (
    <svg className="fm-svg" viewBox={`0 0 ${WIDTH} ${height}`} role="group" aria-label={`${title} 구조`}>
      <path className="fm-line" d={`M16 6V${6 + (labels.length - 0.5) * ROW}`} />
      {labels.map((label, i) => {
        const y = 6 + (i + 0.5) * ROW;
        return (
          <g key={i}>
            <path className="fm-line" d={`M16 ${y}H40`} />
            <rect className="fm-shape" x={40} y={y - 16} width={WIDTH - 44} height={32} rx={10} />
            {label ? <>
              <text className="fm-num" x={58} y={y} dominantBaseline="central" textAnchor="middle">{circled(i)}</text>
              <SvgBlank>
                <rect className="fm-hit" x={72} y={y - 16} width={WIDTH - 76} height={32} rx={10} />
                <text x={(72 + WIDTH - 4) / 2} y={y} dominantBaseline="central" textAnchor="middle">{label}</text>
              </SvgBlank>
            </> : <text className="fm-num" x={(40 + WIDTH - 4) / 2} y={y} dominantBaseline="central" textAnchor="middle">{circled(i)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** 흐름: 동그라미 번호를 화살표로 잇는다 */
function FlowSvg({ flows, title }: { flows: string[][]; title: string }) {
  const rows = flows.flatMap((flow) => flow.map((_, i) => ({ n: i, end: i === flow.length - 1 })));
  return (
    <svg className="fm-svg" viewBox={`0 0 72 ${rows.length * 54}`} role="img" aria-label={`${title} 흐름`}>
      {rows.map(({ n, end }, i) => {
        const y = i * 54 + 22;
        return (
          <g key={i}>
            <circle className="fm-shape" cx={36} cy={y} r={17} />
            <text className="fm-num" x={36} y={y} dominantBaseline="central" textAnchor="middle">{n + 1}</text>
            {!end && <path className="fm-line" d={`M36 ${y + 18}v15m-5 -6l5 6l5 -6`} />}
          </g>
        );
      })}
    </svg>
  );
}

/** 데이터의 어두운 화면 색 → 지금 테마 색 */
const INK: Record<string, string> = {
  '#16181e': 'var(--color-surface-2)',
  '#60a5fa': 'var(--color-select)',
  '#c084fc': 'var(--tc-purple)',
  '#facc15': 'var(--color-warn)',
  '#68d391': 'var(--color-ok)',
  '#f87171': 'var(--color-danger)',
};
const ink = (color?: string) => (color ? INK[color.toLowerCase()] ?? color : undefined);
/** 대략의 글자 너비 (한글 1, 나머지 0.6) — 셀로판지 판의 크기 */
const textWidth = (text: string, size: number) => [...text].reduce((w, c) => w + (c > '\u1100' ? 1 : 0.6), 0) * size;

function Shape({ shape: s }: { shape: FocusShape }) {
  const paint = { fill: ink('fill' in s ? s.fill : 'none'), stroke: ink('stroke' in s ? s.stroke : undefined), strokeWidth: 'strokeWidth' in s ? s.strokeWidth : undefined };
  switch (s.type) {
    case 'rect': return <rect x={s.x} y={s.y} width={s.width} height={s.height} rx={s.rx} {...paint} />;
    case 'circle': return <circle cx={s.cx} cy={s.cy} r={s.r} {...paint} />;
    case 'ellipse': return <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} {...paint} />;
    case 'path': return <path d={s.d} strokeDasharray={s.strokeDasharray} {...paint} />;
    case 'line': return <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} {...paint} />;
    case 'polygon': return <polygon points={s.points} {...paint} />;
    case 'text': {
      const w = textWidth(s.text, s.fontSize) + 4;
      const x = s.textAnchor === 'middle' ? s.x - w / 2 : s.textAnchor === 'end' ? s.x - w + 2 : s.x - 2;
      return (
        <SvgBlank>
          <rect className="fm-hit" x={x} y={s.y - s.fontSize} width={w} height={s.fontSize * 1.3} rx={2} />
          <text x={s.x} y={s.y} fontSize={s.fontSize} textAnchor={s.textAnchor} style={{ fill: paint.fill }}>{s.text}</text>
        </SvgBlank>
      );
    }
  }
}

function Shapes({ diagram }: { diagram: Extract<FocusDiagram, { kind: 'shapes' }> }) {
  return (
    <svg className="fm-shapes" viewBox={diagram.viewBox} role="group" aria-label={diagram.label}>
      {diagram.shapes.map((s, i) => <Shape key={i} shape={s} />)}
    </svg>
  );
}

function One({ diagram, urls }: { diagram: FocusDiagram; urls: Map<string, string> }) {
  if (diagram.kind === 'shapes') return <Shapes diagram={diagram} />;
  if (diagram.kind === 'jsx') return <div className="fm-jsx">{diagram.node}</div>;
  if (diagram.kind === 'svg') return <Figure src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(diagram.svg)}`} alt={diagram.alt} />;
  const src = urls.get(diagram.key);
  return src ? <Figure src={src} alt={diagram.alt} /> : null;
}

export function Diagram({ node, urls }: { node: FocusNode; urls: Map<string, string> }) {
  const shown = (node.diagrams ?? []).filter((d) => d.kind !== 'fig' || urls.get(d.key));
  const shapes = shown.filter((d) => d.kind === 'shapes');
  if (shapes.length || node.stepTalks) {
    const figs = shown.filter((d) => d.kind !== 'shapes');
    return <>
      {shapes.length > 0 && <div className="fm-diagram">{shapes.map((d, i) => <One key={i} diagram={d} urls={urls} />)}</div>}
      {figs.length > 0 && <div className="fm-figs">{figs.map((d, i) => <One key={i} diagram={d} urls={urls} />)}</div>}
    </>;
  }
  if (shown.length) return <div className="fm-diagram">{shown.map((d, i) => <One key={i} diagram={d} urls={urls} />)}</div>;
  if (node.layout === 'flow-svg') return <div className="fm-diagram is-flow"><FlowSvg flows={node.flows} title={node.title} /></div>;
  // 한 줄뿐이거나 이름표가 하나도 없으면 나무를 그려도 알려 주는 것이 없다
  if (node.layout !== 'hier-svg' || node.items.length < 2) return null;
  const labels = node.items.map((i) => shortLabel(i.text));
  return labels.some(Boolean) ? <div className="fm-diagram"><HierSvg labels={labels} title={node.title} /></div> : null;
}
