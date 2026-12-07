/**
 * 전 챕터 통일성 있는 차분한 다크 슬레이트 탐험·학습·전투 배경 컴포넌트.
 * - 장마다 들쑥날쑥한 배경/도로 색 충돌을 없애고, 하나의 정돈된 팔레트 위에
 *   챕터별 은은한 포인트 빛만 얹어 모든 챕터에서 동일한 가독성과 시각적 통일감을 유지한다.
 */
import type { BiomeMotif, TopDownWorld } from './mapLayout';

/** 챕터별 은은한 포인트 악센트(바탕·도로는 전 챕터 공통 통일 팔레트 사용) */
const CHAPTER_ACCENT: Record<number, { glow: string; soft: string; dot: string }> = {
  7: { glow: 'rgba(56, 189, 248, 0.13)', soft: 'rgba(56, 189, 248, 0.06)', dot: '#7dd3fc' },
  8: { glow: 'rgba(245, 158, 11, 0.12)', soft: 'rgba(245, 158, 11, 0.05)', dot: '#fcd34d' },
  9: { glow: 'rgba(52, 211, 153, 0.12)', soft: 'rgba(52, 211, 153, 0.05)', dot: '#6ee7b7' },
  12: { glow: 'rgba(129, 140, 248, 0.14)', soft: 'rgba(129, 140, 248, 0.06)', dot: '#a5b4fc' },
  13: { glow: 'rgba(251, 113, 133, 0.13)', soft: 'rgba(251, 113, 133, 0.05)', dot: '#fda4af' },
};

/** 전 챕터 공통 통일 지형·도로 색 (게시판·아메바·길목 몹의 대비가 항상 선명하게 유지됨) */
const UNIFIED_ROAD = {
  bgTop: '#0c1322',
  bgMid: '#111b2f',
  bgBot: '#0d1526',
  bank: '#070c17',
  rim: '#334a66',
  surface: '#cbb99a',
  surfaceFinal: '#e4c77b',
  pebble: '#ab9776',
  foliageA: '#17253d',
  foliageB: '#1f3250',
};

/** 자연스러운 유기적 광장(섬) 실루엣 SVG path */
function organicClearingPath(cx: number, cy: number, baseR: number, seed: number): string {
  const pts: [number, number][] = [];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const wobble =
      1 +
      0.08 * Math.sin(ang * 3 + seed * 1.7) +
      0.05 * Math.cos(ang * 5 - seed * 0.9);
    const r = baseR * wobble;
    pts.push([Math.round(cx + Math.cos(ang) * r), Math.round(cy + Math.sin(ang) * r)]);
  }
  const mid = (a: [number, number], b: [number, number]): [number, number] => [
    Math.round((a[0] + b[0]) / 2),
    Math.round((a[1] + b[1]) / 2),
  ];
  const firstMid = mid(pts[pts.length - 1]!, pts[0]!);
  let d = `M ${firstMid[0]} ${firstMid[1]}`;
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i]!;
    const next = pts[(i + 1) % pts.length]!;
    const m = mid(curr, next);
    d += ` Q ${curr[0]} ${curr[1]} ${m[0]} ${m[1]}`;
  }
  return `${d} Z`;
}

function samplesToSvgPath(samples: [number, number][]): string {
  if (samples.length === 0) return '';
  return samples.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');
}

/** 전 챕터 통일된 유기적 게임 길·광장·배경 SVG */
export function WorldMapBackdrop({ world }: { world: TopDownWorld }) {
  const accent = CHAPTER_ACCENT[world.chapterNumber] ?? CHAPTER_ACCENT[7]!;
  const w = world.width;
  const h = world.height;

  const roadPaths = world.edges.map((e) => ({
    id: e.id,
    d: samplesToSvgPath(e.roadSamples),
    width: e.width,
    pebbles: [e.roadSamples[3], e.roadSamples[6], e.roadSamples[9]].filter(
      (pt): pt is [number, number] => !!pt,
    ),
  }));

  const clearingShapes = world.pads.map((p, idx) => ({
    id: p.id,
    outerD: organicClearingPath(p.x, p.y, p.r + 14, idx + world.chapterNumber),
    rimD: organicClearingPath(p.x, p.y, p.r + 5, idx + world.chapterNumber),
    innerD: organicClearingPath(p.x, p.y, p.r - 4, idx + world.chapterNumber),
    isFinal: p.kind === 'final',
  }));

  const scenery = Array.from({ length: 36 }, (_, i) => {
    const rx = ((i * 293 + world.chapterNumber * 137) % 92 + 4) / 100;
    const ry = ((i * 197 + world.chapterNumber * 89) % 90 + 5) / 100;
    return {
      x: Math.round(rx * w),
      y: Math.round(ry * h),
      r: 12 + (i % 4) * 6,
      kind: i % 2,
    };
  });

  return (
    <svg
      className="mm-biome-svg"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={`world-sky-${world.chapterNumber}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={UNIFIED_ROAD.bgTop} />
          <stop offset="52%" stopColor={UNIFIED_ROAD.bgMid} />
          <stop offset="100%" stopColor={UNIFIED_ROAD.bgBot} />
        </linearGradient>

        {world.regions.map((reg) => (
          <radialGradient key={`biome-grad-${reg.id}`} id={`biome-grad-${reg.id}`} cx="50%" cy="50%" r="58%">
            <stop offset="0%" stopColor={accent.glow} />
            <stop offset="56%" stopColor={accent.soft} />
            <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
          </radialGradient>
        ))}
      </defs>

      {/* 1. 통일된 딥 슬레이트 대지 */}
      <rect x={0} y={0} width={w} height={h} fill={`url(#world-sky-${world.chapterNumber})`} />

      {/* 2. 구역별 은은한 분위기 빛 */}
      {world.regions.map((reg) => (
        <ellipse
          key={`biome-${reg.id}`}
          cx={reg.x + reg.w / 2}
          cy={reg.y + reg.h / 2}
          rx={reg.w * 0.62}
          ry={reg.h * 0.6}
          fill={`url(#biome-grad-${reg.id})`}
        />
      ))}

      {/* 3. 절제된 외곽 지형 실루엣 */}
      <g opacity={0.45}>
        {scenery.map((s, idx) => (
          <g key={`sc-${idx}`} transform={`translate(${s.x}, ${s.y})`}>
            <circle cx={0} cy={0} r={s.r} fill={s.kind === 0 ? UNIFIED_ROAD.foliageA : UNIFIED_ROAD.foliageB} />
            <circle cx={s.r * 0.45} cy={-s.r * 0.25} r={s.r * 0.64} fill={UNIFIED_ROAD.foliageB} opacity={0.7} />
          </g>
        ))}
      </g>

      {/* 4. 길·광장 바깥 그림자 */}
      <g fill={UNIFIED_ROAD.bank} stroke={UNIFIED_ROAD.bank} strokeLinecap="round" strokeLinejoin="round">
        {roadPaths.map((rp) => (
          <path key={`bank-r-${rp.id}`} d={rp.d} fill="none" strokeWidth={rp.width + 24} />
        ))}
        {clearingShapes.map((cs) => (
          <path key={`bank-c-${cs.id}`} d={cs.outerD} stroke="none" />
        ))}
      </g>

      {/* 5. 차분한 슬레이트 테두리 */}
      <g fill={UNIFIED_ROAD.rim} stroke={UNIFIED_ROAD.rim} strokeLinecap="round" strokeLinejoin="round">
        {roadPaths.map((rp) => (
          <path key={`rim-r-${rp.id}`} d={rp.d} fill="none" strokeWidth={rp.width + 8} />
        ))}
        {clearingShapes.map((cs) => (
          <path key={`rim-c-${cs.id}`} d={cs.rimD} stroke="none" />
        ))}
      </g>

      {/* 6. 따뜻한 모래돌 보행 길·광장 */}
      <g fill={UNIFIED_ROAD.surface} stroke={UNIFIED_ROAD.surface} strokeLinecap="round" strokeLinejoin="round">
        {roadPaths.map((rp) => (
          <path key={`surf-r-${rp.id}`} d={rp.d} fill="none" strokeWidth={rp.width - 4} />
        ))}
        {clearingShapes.map((cs) => (
          <path
            key={`surf-c-${cs.id}`}
            d={cs.innerD}
            fill={cs.isFinal ? UNIFIED_ROAD.surfaceFinal : UNIFIED_ROAD.surface}
            stroke="none"
          />
        ))}
      </g>

      {/* 7. 잔돌 디테일 */}
      <g fill={UNIFIED_ROAD.pebble} opacity={0.42}>
        {roadPaths.map((rp) =>
          rp.pebbles.map(([px, py], pi) => (
            <g key={`peb-${rp.id}-${pi}`}>
              <ellipse cx={px - 9} cy={py - 4} rx={7.5} ry={4.5} />
              <ellipse cx={px + 10} cy={py + 6} rx={6} ry={3.8} />
            </g>
          )),
        )}
      </g>
    </svg>
  );
}

/** 개념 공간(비주얼 노벨) 및 OX 전투 씬의 전 챕터 통일 정갈한 배경 */
export function EncounterBackdrop({
  chapterNumber,
  mood = 'study',
}: {
  chapterNumber: number;
  motif?: BiomeMotif;
  mood?: 'study' | 'battle';
}) {
  const accent = CHAPTER_ACCENT[chapterNumber] ?? CHAPTER_ACCENT[7]!;
  const uid = `enc-${chapterNumber}-${mood}`;

  return (
    <div className={`scene-backdrop is-${mood}`} aria-hidden>
      <svg className="scene-backdrop-svg" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={`sky-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0b1220" />
            <stop offset="55%" stopColor="#0f182a" />
            <stop offset="100%" stopColor="#0b1322" />
          </linearGradient>
          <radialGradient id={`glow-${uid}`} cx="50%" cy={mood === 'battle' ? '30%' : '18%'} r="48%">
            <stop offset="0%" stopColor={accent.glow} />
            <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
          </radialGradient>
        </defs>

        <rect x="0" y="0" width="1200" height="720" fill={`url(#sky-${uid})`} />
        <rect x="0" y="0" width="1200" height="720" fill={`url(#glow-${uid})`} />

        {/* 가독성을 방해하지 않는 아주 옅은 원경 능선 */}
        <path
          d="M0 580 Q 320 535 620 572 T 1200 550 L 1200 720 L 0 720 Z"
          fill="#0a101d"
          opacity={mood === 'battle' ? 0.72 : 0.45}
        />

        {/* 절제된 배경 점광 */}
        <g fill={accent.dot} opacity={mood === 'battle' ? 0.24 : 0.14}>
          <circle cx="160" cy="120" r="2" />
          <circle cx="340" cy="86" r="1.6" />
          <circle cx="620" cy="108" r="1.8" />
          <circle cx="890" cy="92" r="2.2" />
          <circle cx="1040" cy="140" r="1.7" />
        </g>
      </svg>
    </div>
  );
}
