/**
 * 챕터와 개념 위치(motif)에 맞춘 유기적 배경화면 컴포넌트.
 * - 격자(grid) 배경을 완전히 없애고, 각 챕터·개념 구역의 생물학적 세계관(갈라파고스 해안, 지질 단층, 원시 열수구,
 *   시냅스 신경망, 폐포 기류, 심혈관 순환실 등)을 겹겹이 깔린 SVG 풍경으로 그린다.
 * - 탑뷰 탐험 맵(WorldMapBackdrop)과 개념 공간·OX 전투 씬(EncounterBackdrop) 모두에서 사용한다.
 */
import { defaultMotifForChapter, type BiomeMotif, type TopDownWorld } from './mapLayout';

interface ChapterPalette {
  bgTop: string;
  bgMid: string;
  bgBot: string;
  ambientA: string;
  ambientB: string;
  ambientC: string;
  contour: string;
}

const CHAPTER_WORLD_PALETTE: Record<number, ChapterPalette> = {
  7: {
    bgTop: '#071525',
    bgMid: '#0b2234',
    bgBot: '#0c2627',
    ambientA: 'rgba(56, 189, 248, 0.16)',
    ambientB: 'rgba(52, 211, 153, 0.15)',
    ambientC: 'rgba(167, 139, 250, 0.16)',
    contour: 'rgba(148, 210, 255, 0.10)',
  },
  8: {
    bgTop: '#111322',
    bgMid: '#1d1926',
    bgBot: '#0f231e',
    ambientA: 'rgba(251, 191, 36, 0.15)',
    ambientB: 'rgba(249, 115, 22, 0.14)',
    ambientC: 'rgba(52, 211, 153, 0.15)',
    contour: 'rgba(251, 191, 36, 0.09)',
  },
  9: {
    bgTop: '#061a24',
    bgMid: '#0a262c',
    bgBot: '#0c1c31',
    ambientA: 'rgba(45, 212, 191, 0.16)',
    ambientB: 'rgba(74, 222, 128, 0.14)',
    ambientC: 'rgba(96, 165, 250, 0.16)',
    contour: 'rgba(94, 234, 212, 0.09)',
  },
  12: {
    bgTop: '#070b1e',
    bgMid: '#101633',
    bgBot: '#1c1228',
    ambientA: 'rgba(96, 165, 250, 0.18)',
    ambientB: 'rgba(192, 132, 252, 0.16)',
    ambientC: 'rgba(251, 191, 36, 0.14)',
    contour: 'rgba(147, 197, 253, 0.10)',
  },
  13: {
    bgTop: '#071c28',
    bgMid: '#102432',
    bgBot: '#240f1c',
    ambientA: 'rgba(56, 189, 248, 0.18)',
    ambientB: 'rgba(244, 63, 94, 0.17)',
    ambientC: 'rgba(251, 113, 133, 0.14)',
    contour: 'rgba(186, 230, 253, 0.09)',
  },
};

const REGION_BIOME_TINT: Record<BiomeMotif, { fill: string; stroke: string; glow: string }> = {
  'evolution-timeline': { fill: 'rgba(56, 189, 248, 0.10)', stroke: 'rgba(125, 211, 252, 0.18)', glow: 'rgba(56, 189, 248, 0.24)' },
  'gene-pool': { fill: 'rgba(45, 212, 191, 0.11)', stroke: 'rgba(94, 234, 212, 0.18)', glow: 'rgba(45, 212, 191, 0.24)' },
  'phylogeny-tree': { fill: 'rgba(167, 139, 250, 0.11)', stroke: 'rgba(196, 181, 253, 0.18)', glow: 'rgba(167, 139, 250, 0.24)' },
  'speciation-split': { fill: 'rgba(96, 165, 250, 0.11)', stroke: 'rgba(147, 197, 253, 0.18)', glow: 'rgba(96, 165, 250, 0.24)' },
  'geologic-strata': { fill: 'rgba(245, 158, 11, 0.11)', stroke: 'rgba(252, 211, 77, 0.18)', glow: 'rgba(245, 158, 11, 0.24)' },
  'origin-cells': { fill: 'rgba(20, 184, 166, 0.12)', stroke: 'rgba(94, 234, 212, 0.19)', glow: 'rgba(20, 184, 166, 0.26)' },
  'kingdom-branch': { fill: 'rgba(52, 211, 153, 0.11)', stroke: 'rgba(110, 231, 183, 0.19)', glow: 'rgba(52, 211, 153, 0.24)' },
  'animal-bodyplan': { fill: 'rgba(59, 130, 246, 0.11)', stroke: 'rgba(147, 197, 253, 0.19)', glow: 'rgba(59, 130, 246, 0.25)' },
  'neuron-wave': { fill: 'rgba(59, 130, 246, 0.12)', stroke: 'rgba(125, 211, 252, 0.20)', glow: 'rgba(59, 130, 246, 0.28)' },
  'brain-hub': { fill: 'rgba(168, 85, 247, 0.12)', stroke: 'rgba(216, 180, 254, 0.20)', glow: 'rgba(168, 85, 247, 0.26)' },
  'sensory-fan': { fill: 'rgba(245, 158, 11, 0.11)', stroke: 'rgba(253, 224, 71, 0.20)', glow: 'rgba(245, 158, 11, 0.25)' },
  'bci-link': { fill: 'rgba(56, 189, 248, 0.11)', stroke: 'rgba(125, 211, 252, 0.20)', glow: 'rgba(56, 189, 248, 0.24)' },
  'respiratory-flow': { fill: 'rgba(56, 189, 248, 0.12)', stroke: 'rgba(125, 211, 252, 0.21)', glow: 'rgba(56, 189, 248, 0.27)' },
  'circulation-loop': { fill: 'rgba(244, 63, 94, 0.12)', stroke: 'rgba(253, 164, 175, 0.20)', glow: 'rgba(244, 63, 94, 0.27)' },
};

interface RoadTheme {
  bank: string;
  rim: string;
  surface: string;
  pebble: string;
  foliageA: string;
  foliageB: string;
}

const CHAPTER_ROAD_THEME: Record<number, RoadTheme> = {
  7: {
    bank: '#061a26',
    rim: '#2d6a4f',
    surface: '#c8a97e',
    pebble: '#a6865c',
    foliageA: '#1b4332',
    foliageB: '#40916c',
  },
  8: {
    bank: '#150f16',
    rim: '#6b4c35',
    surface: '#b9926b',
    pebble: '#916c49',
    foliageA: '#3f2e21',
    foliageB: '#52796f',
  },
  9: {
    bank: '#04141d',
    rim: '#1f6f66',
    surface: '#9db8ad',
    pebble: '#78968b',
    foliageA: '#134e4a',
    foliageB: '#2dd4bf',
  },
  12: {
    bank: '#070a1c',
    rim: '#313d7a',
    surface: '#93a6c8',
    pebble: '#7185ac',
    foliageA: '#1e1b4b',
    foliageB: '#4f46e5',
  },
  13: {
    bank: '#0c1522',
    rim: '#5b3752',
    surface: '#c7a49c',
    pebble: '#a47e75',
    foliageA: '#164e63',
    foliageB: '#881337',
  },
};

/** 자연스러운 유기적 광장(섬) 실루엣 SVG path (인위적인 원형 대신 물결치는 자연 지형) */
function organicClearingPath(cx: number, cy: number, baseR: number, seed: number): string {
  const pts: [number, number][] = [];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const wobble =
      1 +
      0.09 * Math.sin(ang * 3 + seed * 1.7) +
      0.06 * Math.cos(ang * 5 - seed * 0.9);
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

/** 슈퍼마리오 63 감성의 유기적 게임 길·광장·자연 지형 배경 SVG (격자·도식선·원형 0%) */
export function WorldMapBackdrop({ world }: { world: TopDownWorld }) {
  const pal = CHAPTER_WORLD_PALETTE[world.chapterNumber] ?? CHAPTER_WORLD_PALETTE[7]!;
  const road = CHAPTER_ROAD_THEME[world.chapterNumber] ?? CHAPTER_ROAD_THEME[7]!;
  const w = world.width;
  const h = world.height;

  // 보행 가능한 길·광장과 정확히 일치하는 유기적 도로·광장 지형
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
    outerD: organicClearingPath(p.x, p.y, p.r + 16, idx + world.chapterNumber),
    rimD: organicClearingPath(p.x, p.y, p.r + 6, idx + world.chapterNumber),
    innerD: organicClearingPath(p.x, p.y, p.r - 4, idx + world.chapterNumber),
    cx: p.x,
    cy: p.y,
    isFinal: p.kind === 'final',
  }));

  // 길 바깥 자연 풍경(수풀·바위·산호·빛입자)
  const scenery = Array.from({ length: 42 }, (_, i) => {
    const rx = ((i * 293 + world.chapterNumber * 137) % 92 + 4) / 100;
    const ry = ((i * 197 + world.chapterNumber * 89) % 90 + 5) / 100;
    return {
      x: Math.round(rx * w),
      y: Math.round(ry * h),
      r: 12 + (i % 4) * 7,
      kind: i % 3,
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
          <stop offset="0%" stopColor={pal.bgTop} />
          <stop offset="52%" stopColor={pal.bgMid} />
          <stop offset="100%" stopColor={pal.bgBot} />
        </linearGradient>

        {world.regions.map((reg) => {
          const tint = REGION_BIOME_TINT[reg.motif];
          return (
            <radialGradient key={`biome-grad-${reg.id}`} id={`biome-grad-${reg.id}`} cx="50%" cy="50%" r="58%">
              <stop offset="0%" stopColor={tint.glow} />
              <stop offset="54%" stopColor={tint.fill} />
              <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
            </radialGradient>
          );
        })}
      </defs>

      {/* 1. 바다/숲/협곡/신경공간 외곽 대지 베이스 */}
      <rect x={0} y={0} width={w} height={h} fill={`url(#world-sky-${world.chapterNumber})`} />

      {/* 2. 구역별 유기적 바이옴 분위기 빛 */}
      {world.regions.map((reg) => {
        const cx = reg.x + reg.w / 2;
        const cy = reg.y + reg.h / 2;
        return (
          <ellipse
            key={`biome-${reg.id}`}
            cx={cx}
            cy={cy}
            rx={reg.w * 0.66}
            ry={reg.h * 0.64}
            fill={`url(#biome-grad-${reg.id})`}
          />
        );
      })}

      {/* 3. 외곽 자연 풍경 실루엣(수풀·바위·산호) */}
      <g opacity={0.34}>
        {scenery.map((s, idx) => (
          <g key={`sc-${idx}`} transform={`translate(${s.x}, ${s.y})`}>
            <circle cx={0} cy={0} r={s.r} fill={s.kind === 0 ? road.foliageA : road.foliageB} />
            <circle cx={s.r * 0.48} cy={-s.r * 0.25} r={s.r * 0.68} fill={road.foliageB} opacity={0.75} />
          </g>
        ))}
      </g>

      {/* 4. 레이어 A: 길 & 광장 바깥 그림자·둑 */}
      <g fill={road.bank} stroke={road.bank} strokeLinecap="round" strokeLinejoin="round">
        {roadPaths.map((rp) => (
          <path key={`bank-r-${rp.id}`} d={rp.d} fill="none" strokeWidth={rp.width + 26} />
        ))}
        {clearingShapes.map((cs) => (
          <path key={`bank-c-${cs.id}`} d={cs.outerD} stroke="none" />
        ))}
      </g>

      {/* 5. 레이어 B: 잔디·이끼·모래·산호 자연 가장자리 테두리 */}
      <g fill={road.rim} stroke={road.rim} strokeLinecap="round" strokeLinejoin="round">
        {roadPaths.map((rp) => (
          <path key={`rim-r-${rp.id}`} d={rp.d} fill="none" strokeWidth={rp.width + 10} />
        ))}
        {clearingShapes.map((cs) => (
          <path key={`rim-c-${cs.id}`} d={cs.rimD} stroke="none" />
        ))}
      </g>

      {/* 6. 레이어 C: 실제로 걸어 다니는 따뜻한 흙길·돌길·광장 바닥 */}
      <g fill={road.surface} stroke={road.surface} strokeLinecap="round" strokeLinejoin="round">
        {roadPaths.map((rp) => (
          <path key={`surf-r-${rp.id}`} d={rp.d} fill="none" strokeWidth={rp.width - 4} />
        ))}
        {clearingShapes.map((cs) => (
          <path
            key={`surf-c-${cs.id}`}
            d={cs.innerD}
            fill={cs.isFinal ? '#e4c580' : road.surface}
            stroke="none"
          />
        ))}
      </g>

      {/* 7. 레이어 D: 길 위 소박한 디딤돌·잔돌 디테일 */}
      <g fill={road.pebble} opacity={0.48}>
        {roadPaths.map((rp) =>
          rp.pebbles.map(([px, py], pi) => (
            <g key={`peb-${rp.id}-${pi}`}>
              <ellipse cx={px - 9} cy={py - 4} rx={8} ry={5} />
              <ellipse cx={px + 10} cy={py + 6} rx={6.5} ry={4} />
            </g>
          )),
        )}
      </g>
    </svg>
  );
}

interface EncounterStyle {
  skyTop: string;
  skyMid: string;
  skyBot: string;
  glow: string;
  hillBack: string;
  hillFront: string;
  accent: string;
  accentSoft: string;
}

const ENCOUNTER_STYLES: Record<BiomeMotif, EncounterStyle> = {
  'evolution-timeline': {
    skyTop: '#08182e',
    skyMid: '#0f2d4c',
    skyBot: '#133a4e',
    glow: 'rgba(56, 189, 248, 0.34)',
    hillBack: '#0a2239',
    hillFront: '#071728',
    accent: '#7dd3fc',
    accentSoft: 'rgba(125, 211, 252, 0.22)',
  },
  'gene-pool': {
    skyTop: '#061c22',
    skyMid: '#0b3235',
    skyBot: '#123e36',
    glow: 'rgba(45, 212, 191, 0.32)',
    hillBack: '#082728',
    hillFront: '#051a1c',
    accent: '#5eead4',
    accentSoft: 'rgba(94, 234, 212, 0.22)',
  },
  'phylogeny-tree': {
    skyTop: '#120e28',
    skyMid: '#1f1844',
    skyBot: '#1b2646',
    glow: 'rgba(167, 139, 250, 0.34)',
    hillBack: '#151234',
    hillFront: '#0c0b22',
    accent: '#c4b5fd',
    accentSoft: 'rgba(196, 181, 253, 0.22)',
  },
  'speciation-split': {
    skyTop: '#0b162d',
    skyMid: '#172a4b',
    skyBot: '#1d3652',
    glow: 'rgba(96, 165, 250, 0.32)',
    hillBack: '#101f3b',
    hillFront: '#091326',
    accent: '#93c5fd',
    accentSoft: 'rgba(147, 197, 253, 0.22)',
  },
  'geologic-strata': {
    skyTop: '#1c1218',
    skyMid: '#361f1e',
    skyBot: '#462a1d',
    glow: 'rgba(251, 191, 36, 0.32)',
    hillBack: '#2b1817',
    hillFront: '#1a0f10',
    accent: '#fcd34d',
    accentSoft: 'rgba(252, 211, 77, 0.22)',
  },
  'origin-cells': {
    skyTop: '#041721',
    skyMid: '#082c36',
    skyBot: '#0f3f42',
    glow: 'rgba(45, 212, 191, 0.36)',
    hillBack: '#07222c',
    hillFront: '#04141b',
    accent: '#2dd4bf',
    accentSoft: 'rgba(45, 212, 191, 0.24)',
  },
  'kingdom-branch': {
    skyTop: '#081b19',
    skyMid: '#103229',
    skyBot: '#1c2f34',
    glow: 'rgba(52, 211, 153, 0.32)',
    hillBack: '#0a251e',
    hillFront: '#061714',
    accent: '#6ee7b7',
    accentSoft: 'rgba(110, 231, 183, 0.22)',
  },
  'animal-bodyplan': {
    skyTop: '#06152b',
    skyMid: '#0c284b',
    skyBot: '#113a5c',
    glow: 'rgba(96, 165, 250, 0.34)',
    hillBack: '#081e3b',
    hillFront: '#051428',
    accent: '#60a5fa',
    accentSoft: 'rgba(96, 165, 250, 0.24)',
  },
  'neuron-wave': {
    skyTop: '#070b20',
    skyMid: '#111b45',
    skyBot: '#1a2757',
    glow: 'rgba(96, 165, 250, 0.38)',
    hillBack: '#0c1334',
    hillFront: '#070b21',
    accent: '#7dd3fc',
    accentSoft: 'rgba(125, 211, 252, 0.25)',
  },
  'brain-hub': {
    skyTop: '#120a26',
    skyMid: '#231348',
    skyBot: '#2b1b52',
    glow: 'rgba(192, 132, 252, 0.36)',
    hillBack: '#180d33',
    hillFront: '#0d071f',
    accent: '#d8b4fe',
    accentSoft: 'rgba(216, 180, 254, 0.24)',
  },
  'sensory-fan': {
    skyTop: '#161124',
    skyMid: '#2a1f3c',
    skyBot: '#382a34',
    glow: 'rgba(251, 191, 36, 0.34)',
    hillBack: '#20182f',
    hillFront: '#120d1d',
    accent: '#fde047',
    accentSoft: 'rgba(253, 224, 71, 0.22)',
  },
  'bci-link': {
    skyTop: '#091425',
    skyMid: '#112842',
    skyBot: '#1b354b',
    glow: 'rgba(56, 189, 248, 0.34)',
    hillBack: '#0d1f35',
    hillFront: '#071221',
    accent: '#38bdf8',
    accentSoft: 'rgba(56, 189, 248, 0.24)',
  },
  'respiratory-flow': {
    skyTop: '#061c2c',
    skyMid: '#0d344c',
    skyBot: '#14475e',
    glow: 'rgba(125, 211, 252, 0.35)',
    hillBack: '#0a293d',
    hillFront: '#061a28',
    accent: '#bae6fd',
    accentSoft: 'rgba(186, 230, 253, 0.22)',
  },
  'circulation-loop': {
    skyTop: '#1f0b18',
    skyMid: '#3a1328',
    skyBot: '#461a2c',
    glow: 'rgba(244, 63, 94, 0.36)',
    hillBack: '#2c0e1f',
    hillFront: '#190812',
    accent: '#fda4af',
    accentSoft: 'rgba(253, 164, 175, 0.24)',
  },
};

/** 개념 공간(들어가기) 및 OX 전투 씬의 챕터·구역 맞춤형 배경 풍경 */
export function EncounterBackdrop({
  chapterNumber,
  motif,
  mood = 'study',
}: {
  chapterNumber: number;
  motif?: BiomeMotif;
  mood?: 'study' | 'battle';
}) {
  const activeMotif = motif ?? defaultMotifForChapter(chapterNumber);
  const st = ENCOUNTER_STYLES[activeMotif];
  const uid = `${chapterNumber}-${activeMotif}-${mood}`;

  return (
    <div className={`scene-backdrop is-${mood}`} aria-hidden>
      <svg className="scene-backdrop-svg" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={`sky-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={st.skyTop} />
            <stop offset="56%" stopColor={st.skyMid} />
            <stop offset="100%" stopColor={st.skyBot} />
          </linearGradient>
          <radialGradient id={`sun-${uid}`} cx="50%" cy={mood === 'battle' ? '34%' : '26%'} r="46%">
            <stop offset="0%" stopColor={st.glow} />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>
        </defs>

        {/* 하늘 / 심해 / 신경 공간 배경 */}
        <rect x="0" y="0" width="1200" height="720" fill={`url(#sky-${uid})`} />
        <rect x="0" y="0" width="1200" height="720" fill={`url(#sun-${uid})`} />

        {/* 모티프별 환경 일러스트 레이어 */}
        {activeMotif === 'evolution-timeline' && (
          <g opacity="0.72">
            {/* 갈라파고스 수평선과 군도 실루엣, 항해 나침반 별빛 */}
            <circle cx="600" cy="190" r="118" fill="none" stroke={st.accentSoft} strokeWidth="1.5" />
            <path d="M0 490 Q 220 420 430 475 T 870 465 T 1200 440 L 1200 720 L 0 720 Z" fill={st.hillBack} />
            <path d="M0 570 Q 300 540 620 575 T 1200 555 L 1200 720 L 0 720 Z" fill={st.hillFront} />
            <path d="M120 520 Q 320 505 520 524 T 960 518" fill="none" stroke={st.accentSoft} strokeWidth="2" />
            <path d="M780 185 Q 795 172 810 185 Q 825 172 840 185" fill="none" stroke={st.accent} strokeWidth="2.2" opacity="0.55" />
            <path d="M845 220 Q 856 210 868 220 Q 879 210 890 220" fill="none" stroke={st.accent} strokeWidth="1.8" opacity="0.4" />
          </g>
        )}

        {activeMotif === 'gene-pool' && (
          <g opacity="0.78">
            {/* 유전자 풀 라군과 이중나선 빛줄기 */}
            <path d="M80 110 C 320 260, 880 80, 1120 250" fill="none" stroke={st.accentSoft} strokeWidth="4" />
            <path d="M80 250 C 320 90, 880 270, 1120 110" fill="none" stroke={st.accentSoft} strokeWidth="4" />
            <path d="M0 525 Q 340 460 660 515 T 1200 495 L 1200 720 L 0 720 Z" fill={st.hillBack} />
            <path d="M0 600 Q 420 565 820 605 T 1200 585 L 1200 720 L 0 720 Z" fill={st.hillFront} />
          </g>
        )}

        {(activeMotif === 'speciation-split' || activeMotif === 'geologic-strata') && (
          <g opacity="0.82">
            {/* 협곡/지질 단층 실루엣 */}
            <path d="M0 390 L 210 340 L 420 430 L 540 520 L 0 520 Z" fill={st.hillBack} />
            <path d="M1200 370 L 960 325 L 770 420 L 650 520 L 1200 520 Z" fill={st.hillBack} />
            <path d="M0 510 L 300 480 L 560 560 L 650 560 L 920 475 L 1200 505 L 1200 720 L 0 720 Z" fill={st.hillFront} />
            <path d="M0 445 H 410 M780 435 H 1200 M0 570 H 1200 M0 630 H 1200" stroke={st.accentSoft} strokeWidth="1.8" />
          </g>
        )}

        {(activeMotif === 'phylogeny-tree' || activeMotif === 'kingdom-branch') && (
          <g opacity="0.78">
            {/* 분기하는 계통수 실루엣과 숲 안개 */}
            <g stroke={st.accentSoft} strokeWidth="3" fill="none" strokeLinecap="round">
              <path d="M600 620 V 410" />
              <path d="M600 450 C 520 410, 440 330, 330 240" />
              <path d="M600 450 C 680 410, 760 330, 870 240" />
              <path d="M475 360 C 445 290, 450 220, 485 160" />
              <path d="M725 360 C 755 290, 750 220, 715 160" />
            </g>
            <path d="M0 545 Q 320 490 600 530 T 1200 510 L 1200 720 L 0 720 Z" fill={st.hillBack} />
            <path d="M0 615 Q 360 580 760 620 T 1200 595 L 1200 720 L 0 720 Z" fill={st.hillFront} />
          </g>
        )}

        {(activeMotif === 'origin-cells' || activeMotif === 'animal-bodyplan') && (
          <g opacity="0.78">
            {/* 심해 빛줄기와 원시 세포·해양 기포 */}
            <polygon points="340,0 470,0 620,720 420,720" fill={st.accentSoft} opacity="0.16" />
            <polygon points="690,0 800,0 910,720 750,720" fill={st.accentSoft} opacity="0.12" />
            <circle cx="240" cy="240" r="46" fill="none" stroke={st.accentSoft} strokeWidth="2" />
            <circle cx="940" cy="210" r="62" fill="none" stroke={st.accentSoft} strokeWidth="2" />
            <circle cx="880" cy="360" r="26" fill="none" stroke={st.accentSoft} strokeWidth="1.6" />
            <path d="M0 540 Q 260 470 540 535 T 1200 510 L 1200 720 L 0 720 Z" fill={st.hillBack} />
            <path d="M0 615 Q 360 570 720 610 T 1200 585 L 1200 720 L 0 720 Z" fill={st.hillFront} />
          </g>
        )}

        {(activeMotif === 'neuron-wave' || activeMotif === 'brain-hub' || activeMotif === 'sensory-fan' || activeMotif === 'bci-link') && (
          <g opacity="0.8">
            {/* 신경망 축삭 파동과 시냅스 성좌 */}
            <path d="M0 230 C 260 120, 460 320, 740 190 S 1060 280, 1200 180" fill="none" stroke={st.accentSoft} strokeWidth="3" />
            <path d="M0 370 C 310 290, 560 430, 860 310 S 1080 390, 1200 320" fill="none" stroke={st.accentSoft} strokeWidth="2.2" />
            <circle cx="260" cy="182" r="7" fill={st.accent} opacity="0.55" />
            <circle cx="740" cy="190" r="9" fill={st.accent} opacity="0.6" />
            <circle cx="860" cy="310" r="7" fill={st.accent} opacity="0.5" />
            <circle cx="600" cy="290" r="160" fill="none" stroke={st.accentSoft} strokeWidth="1.4" />
            <path d="M0 565 Q 320 515 620 555 T 1200 535 L 1200 720 L 0 720 Z" fill={st.hillFront} />
          </g>
        )}

        {(activeMotif === 'respiratory-flow' || activeMotif === 'circulation-loop') && (
          <g opacity="0.82">
            {/* 기류 파동 / 순환 루프 */}
            <path d="M-40 220 C 260 110, 520 330, 840 180 S 1100 280, 1240 200" fill="none" stroke={st.accentSoft} strokeWidth="4" />
            <path d="M-40 340 C 300 440, 620 220, 920 360 S 1120 310, 1240 360" fill="none" stroke={st.accentSoft} strokeWidth="3" />
            <circle cx="220" cy="310" r="72" fill="none" stroke={st.accentSoft} strokeWidth="1.8" />
            <circle cx="980" cy="270" r="88" fill="none" stroke={st.accentSoft} strokeWidth="1.8" />
            <path d="M0 555 Q 350 500 700 550 T 1200 520 L 1200 720 L 0 720 Z" fill={st.hillBack} />
            <path d="M0 620 Q 400 585 800 618 T 1200 595 L 1200 720 L 0 720 Z" fill={st.hillFront} />
          </g>
        )}

        {/* 은은한 대기 빛 입자 */}
        <g fill={st.accent} opacity="0.34">
          <circle cx="150" cy="120" r="2.2" />
          <circle cx="310" cy="85" r="1.8" />
          <circle cx="490" cy="145" r="2.4" />
          <circle cx="710" cy="95" r="1.9" />
          <circle cx="885" cy="135" r="2.6" />
          <circle cx="1055" cy="110" r="2.0" />
          <circle cx="215" cy="385" r="1.8" />
          <circle cx="975" cy="400" r="2.1" />
        </g>
      </svg>
    </div>
  );
}
