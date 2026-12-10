/**
 * 전 챕터 통일성 있는 차분한 다크 슬레이트 탐험·학습·전투 배경 컴포넌트.
 * - 비활성/원거리 지형과 길은 채도·명도를 낮춘 문라이트 슬레이트 톤으로 가라앉혀 시각 피로를 줄인다.
 * - 현재 목표 광장·활성 진행 경로·플레이어 주변만 은은하게 밝혀 시선이 자연스럽게 집중되도록 설계한다.
 * - 이미 학습/클리어한 광장과 길은 차분한 완료 링과 궤적으로 성취 상태를 한눈에 드러낸다.
 */
import { useMemo } from 'react';
import { FINAL_NODE_ID, type BiomeMotif, type TopDownWorld } from './mapLayout';

/** 챕터별 절제된 분위기 악센트 (전 챕터 통일 딥 슬레이트 바탕 위에 아주 은은하게 얹힘) */
const CHAPTER_ACCENT: Record<number, { glow: string; soft: string; dot: string }> = {
  7: { glow: 'rgba(56, 189, 248, 0.08)', soft: 'rgba(56, 189, 248, 0.03)', dot: '#7dd3fc' },
  8: { glow: 'rgba(245, 158, 11, 0.07)', soft: 'rgba(245, 158, 11, 0.025)', dot: '#fcd34d' },
  9: { glow: 'rgba(52, 211, 153, 0.075)', soft: 'rgba(52, 211, 153, 0.028)', dot: '#6ee7b7' },
  12: { glow: 'rgba(129, 140, 248, 0.085)', soft: 'rgba(129, 140, 248, 0.03)', dot: '#a5b4fc' },
  13: { glow: 'rgba(251, 113, 133, 0.08)', soft: 'rgba(251, 113, 133, 0.028)', dot: '#fda4af' },
};

/** 시각 위계가 분명한 통일 지형·도로 팔레트 */
const TERRAIN = {
  bgTop: '#070c17',
  bgMid: '#0b1222',
  bgBot: '#080e1b',
  foliageA: '#0f182a',
  foliageB: '#142038',
  bank: '#040811',
  // 비활성 / 대기 길·광장 (차분한 문라이트 슬레이트)
  idleRim: '#24344d',
  idleSurface: '#1a263a',
  idlePebble: '#273751',
  // 완료된 길·광장 (정돈된 세이지/스카이 톤)
  studiedRim: '#2b5572',
  studiedSurface: '#1b2d40',
  clearedRim: '#2c6154',
  clearedSurface: '#1b3135',
  clearedPebble: '#2c4c4b',
  // 현재 집중 대상 길·광장 (따뜻하고 선명한 조명 톤)
  activeRim: '#5c84b4',
  activeSurface: '#344763',
  activeClearing: '#3d5270',
  activePebble: '#516a8d',
  // 최종 결전 광장
  finalIdleRim: '#574c33',
  finalIdleSurface: '#272529',
  finalActiveRim: '#c9a23b',
  finalActiveSurface: '#423927',
};

/** 자연스러운 유기적 광장(섬) 실루엣 SVG path */
function organicClearingPath(cx: number, cy: number, baseR: number, seed: number): string {
  const pts: [number, number][] = [];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const wobble =
      1 +
      0.07 * Math.sin(ang * 3 + seed * 1.7) +
      0.045 * Math.cos(ang * 5 - seed * 0.9);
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

export interface WorldMapBackdropProps {
  world: TopDownWorld;
  studiedSet?: ReadonlySet<string>;
  clearedSet?: ReadonlySet<string>;
  activeNodeId?: string | null;
  activeEdgeIds?: ReadonlySet<string>;
  completedEdgeIds?: ReadonlySet<string>;
  playerPos?: { x: number; y: number };
  hasLandscape?: boolean;
}

/** 전 챕터 통일된 유기적 게임 길·광장·배경 SVG (시각 위계 및 플레이어 랜턴 조명 포함) */
export function WorldMapBackdrop({
  world,
  studiedSet,
  clearedSet,
  activeNodeId,
  activeEdgeIds,
  completedEdgeIds,
  playerPos,
  hasLandscape,
}: WorldMapBackdropProps) {
  const accent = CHAPTER_ACCENT[world.chapterNumber] ?? CHAPTER_ACCENT[7]!;
  const w = world.width;
  const h = world.height;

  // 정적 지형 경로는 world가 바뀔 때만 계산해 60fps 이동 시 리렌더 비용을 최소화한다
  const geometry = useMemo(() => {
    const roadPaths = world.edges.map((e) => {
      const len = e.roadSamples.length;
      const pebbleIdxs = [
        Math.floor(len * 0.24),
        Math.floor(len * 0.42),
        Math.floor(len * 0.58),
        Math.floor(len * 0.76),
      ];
      const pebbles = pebbleIdxs
        .map((idx) => e.roadSamples[idx])
        .filter((pt): pt is [number, number] => !!pt);
      return {
        id: e.id,
        fromId: e.fromId,
        toId: e.toId,
        relation: e.relation,
        middle: e.roadSamples[Math.floor(e.roadSamples.length / 2)],
        d: samplesToSvgPath(e.roadSamples),
        width: e.width,
        pebbles,
      };
    });

    const clearingShapes = world.pads.map((p, idx) => {
      const nodeId = p.kind === 'final' ? FINAL_NODE_ID : p.id.replace(/^pad-/, '');
      return {
        id: p.id,
        nodeId,
        cx: p.x,
        cy: p.y,
        r: p.r,
        outerD: organicClearingPath(p.x, p.y, p.r + 14, idx + world.chapterNumber),
        rimD: organicClearingPath(p.x, p.y, p.r + 5, idx + world.chapterNumber),
        innerD: organicClearingPath(p.x, p.y, p.r - 3, idx + world.chapterNumber),
        isFinal: p.kind === 'final',
      };
    });

    const scenery = Array.from({ length: 42 }, (_, i) => {
      const rx = ((i * 293 + world.chapterNumber * 137) % 92 + 4) / 100;
      const ry = ((i * 197 + world.chapterNumber * 89) % 90 + 5) / 100;
      return {
        x: Math.round(rx * w),
        y: Math.round(ry * h),
        r: 18 + (i % 4) * 9,
        kind: i % 2,
      };
    });

    const relationships = roadPaths.flatMap((road) => road.relation && road.middle ? [{ ...road, label: road.relation, point: road.middle }] : []);
    return { roadPaths, clearingShapes, scenery, relationships };
  }, [world, w, h]);

  const finalCleared = clearedSet?.has(`chapter:${world.chapterNumber}`) ?? false;
  const nearbyRelationships = playerPos ? geometry.relationships.flatMap((road) => {
    const distance = Math.hypot(road.point[0] - playerPos.x, road.point[1] - playerPos.y);
    return distance < 280 ? [{ road, distance }] : [];
  }).sort((a, b) => a.distance - b.distance).slice(0, 3) : [];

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
          <stop offset="0%" stopColor={TERRAIN.bgTop} />
          <stop offset="52%" stopColor={TERRAIN.bgMid} />
          <stop offset="100%" stopColor={TERRAIN.bgBot} />
        </linearGradient>

        {world.regions.map((reg) => (
          <radialGradient key={`biome-grad-${reg.id}`} id={`biome-grad-${reg.id}`} cx="50%" cy="50%" r="58%">
            <stop offset="0%" stopColor={accent.glow} />
            <stop offset="56%" stopColor={accent.soft} />
            <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
          </radialGradient>
        ))}

        {/* 현재 목표 광장의 은은한 포커스 조명 */}
        <radialGradient id={`focus-pad-glow-${world.chapterNumber}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(56, 189, 248, 0.24)" />
          <stop offset="62%" stopColor="rgba(56, 189, 248, 0.08)" />
          <stop offset="100%" stopColor="rgba(56, 189, 248, 0)" />
        </radialGradient>

        <radialGradient id={`focus-final-glow-${world.chapterNumber}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(250, 204, 21, 0.28)" />
          <stop offset="62%" stopColor="rgba(250, 204, 21, 0.08)" />
          <stop offset="100%" stopColor="rgba(250, 204, 21, 0)" />
        </radialGradient>

        {/* 아메바 발밑을 따라다니는 부드러운 생체 랜턴 빛 */}
        <radialGradient id={`player-lantern-${world.chapterNumber}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(94, 234, 212, 0.22)" />
          <stop offset="48%" stopColor="rgba(56, 189, 248, 0.09)" />
          <stop offset="100%" stopColor="rgba(56, 189, 248, 0)" />
        </radialGradient>
      </defs>

      {/* 1. 차분한 딥 슬레이트 대지 */}
      <rect x={0} y={0} width={w} height={h} fill={`url(#world-sky-${world.chapterNumber})`} opacity={hasLandscape ? 0.28 : 1} />

      {/* 2. 구역별 극도로 절제된 분위기 빛 */}
      {world.regions.map((reg) => (
        <ellipse
          key={`biome-${reg.id}`}
          cx={reg.x + reg.w / 2}
          cy={reg.y + reg.h / 2}
          rx={reg.w * 0.58}
          ry={reg.h * 0.56}
          fill={`url(#biome-grad-${reg.id})`}
        />
      ))}

      {/* 3. 정적인 원경 지형 실루엣 (움직임 없음 · 저대비) */}
      <g opacity={0.34}>
        {geometry.scenery.map((s, idx) => (
          <g key={`sc-${idx}`} transform={`translate(${s.x}, ${s.y})`}>
            <circle cx={0} cy={0} r={s.r} fill={s.kind === 0 ? TERRAIN.foliageA : TERRAIN.foliageB} />
            <circle cx={s.r * 0.44} cy={-s.r * 0.24} r={s.r * 0.62} fill={TERRAIN.foliageB} opacity={0.65} />
          </g>
        ))}
      </g>

      {/* 4. 길·광장 바깥 깊이 그림자 */}
      <g fill={TERRAIN.bank} stroke={TERRAIN.bank} strokeLinecap="round" strokeLinejoin="round">
        {geometry.roadPaths.map((rp) => (
          <path key={`bank-r-${rp.id}`} d={rp.d} fill="none" strokeWidth={rp.width + 24} />
        ))}
        {geometry.clearingShapes.map((cs) => (
          <path key={`bank-c-${cs.id}`} d={cs.outerD} stroke="none" />
        ))}
      </g>

      {/* 5. 길·광장 테두리 (상태별 톤 분리: 대기 = 차분한 슬레이트, 완료 = 세이지, 활성 = 밝은 스카이) */}
      <g strokeLinecap="round" strokeLinejoin="round">
        {geometry.roadPaths.map((rp) => {
          const isActive = activeEdgeIds?.has(rp.id) ?? false;
          const isDone = completedEdgeIds?.has(rp.id) ?? false;
          const rim = isActive ? TERRAIN.activeRim : isDone ? TERRAIN.clearedRim : TERRAIN.idleRim;
          return (
            <path
              key={`rim-r-${rp.id}`}
              d={rp.d}
              fill="none"
              stroke={rim}
              strokeWidth={isActive ? rp.width + 10 : rp.width + 7}
            />
          );
        })}
        {geometry.clearingShapes.map((cs) => {
          const isActive = activeNodeId === cs.nodeId;
          const isCleared = cs.isFinal ? finalCleared : (clearedSet?.has(`node:${cs.nodeId}`) ?? false);
          const isStudied = !cs.isFinal && (studiedSet?.has(cs.nodeId) ?? false);
          const fill = cs.isFinal
            ? isActive
              ? TERRAIN.finalActiveRim
              : isCleared
                ? TERRAIN.clearedRim
                : TERRAIN.finalIdleRim
            : isActive
              ? TERRAIN.activeRim
              : isCleared
                ? TERRAIN.clearedRim
                : isStudied
                  ? TERRAIN.studiedRim
                  : TERRAIN.idleRim;
          return <path key={`rim-c-${cs.id}`} d={cs.rimD} fill={fill} stroke="none" />;
        })}
      </g>

      {/* 6a. 보행 길 바닥면 */}
      <g strokeLinecap="round" strokeLinejoin="round">
        {geometry.roadPaths.map((rp) => {
          const isActive = activeEdgeIds?.has(rp.id) ?? false;
          const isDone = completedEdgeIds?.has(rp.id) ?? false;
          const surf = isActive ? TERRAIN.activeSurface : isDone ? TERRAIN.clearedSurface : TERRAIN.idleSurface;
          return (
            <path
              key={`surf-r-${rp.id}`}
              d={rp.d}
              fill="none"
              stroke={surf}
              strokeWidth={rp.width - 4}
            />
          );
        })}
      </g>

      {/* 6b. 잔돌 · 디딤돌 텍스처 (긴 길목에 탐험 리듬 부여) */}
      <g opacity={0.46}>
        {geometry.roadPaths.map((rp) => {
          const isActive = activeEdgeIds?.has(rp.id) ?? false;
          const isDone = completedEdgeIds?.has(rp.id) ?? false;
          const pebColor = isActive ? TERRAIN.activePebble : isDone ? TERRAIN.clearedPebble : TERRAIN.idlePebble;
          return rp.pebbles.map(([px, py], pi) => (
            <g key={`peb-${rp.id}-${pi}`} fill={pebColor}>
              <ellipse cx={px - 10} cy={py - 5} rx={7} ry={4.2} />
              <ellipse cx={px + 11} cy={py + 6} rx={5.5} ry={3.4} />
            </g>
          ));
        })}
      </g>

      {/* 6c. 완료된 길의 차분한 발자취 선 + 현재 진행 길의 선명한 유도 궤적 (광장 경계에서 깔끔히 끊기도록 광장 바닥 아래에 배치) */}
      <g fill="none" strokeLinecap="round">
        {geometry.roadPaths.map((rp) => {
          const isActive = activeEdgeIds?.has(rp.id) ?? false;
          const isDone = completedEdgeIds?.has(rp.id) ?? false;
          if (isActive) {
            const toFinal = rp.toId === FINAL_NODE_ID;
            return (
              <g key={`guide-r-${rp.id}`}>
                <path
                  d={rp.d}
                  stroke={toFinal ? 'rgba(250, 204, 21, 0.24)' : 'rgba(56, 189, 248, 0.22)'}
                  strokeWidth={12}
                />
                <path
                  className="mm-road-flow"
                  d={rp.d}
                  stroke={toFinal ? 'rgba(253, 224, 71, 0.85)' : 'rgba(125, 211, 252, 0.82)'}
                  strokeWidth={3.5}
                  strokeDasharray="6 16"
                />
              </g>
            );
          }
          if (isDone) {
            return (
              <path
                key={`done-r-${rp.id}`}
                d={rp.d}
                stroke="rgba(74, 222, 128, 0.24)"
                strokeWidth={2.5}
                strokeDasharray="4 14"
              />
            );
          }
          return null;
        })}
      </g>

      <g fill="none" strokeLinecap="round">
        {geometry.relationships.map((road) => (
          <path key={`related-${road.id}`} className="mm-related-road" d={road.d} />
        ))}
      </g>

      {/* 7. 개념 광장 바닥면 (유도 궤적이 광장 경계에서 자연스럽게 멈추도록 위에 얹는다) */}
      <g strokeLinecap="round" strokeLinejoin="round">
        {geometry.clearingShapes.map((cs) => {
          const isActive = activeNodeId === cs.nodeId;
          const isCleared = cs.isFinal ? finalCleared : (clearedSet?.has(`node:${cs.nodeId}`) ?? false);
          const isStudied = !cs.isFinal && (studiedSet?.has(cs.nodeId) ?? false);
          const fill = cs.isFinal
            ? isActive
              ? TERRAIN.finalActiveSurface
              : isCleared
                ? TERRAIN.clearedSurface
                : TERRAIN.finalIdleSurface
            : isActive
              ? TERRAIN.activeClearing
              : isCleared
                ? TERRAIN.clearedSurface
                : isStudied
                  ? TERRAIN.studiedSurface
                  : TERRAIN.idleSurface;
          return <path key={`surf-c-${cs.id}`} d={cs.innerD} fill={fill} stroke="none" />;
        })}
      </g>

      {nearbyRelationships.map(({ road }) => (
        <text key={`relation-label-${road.id}`} className="mm-relation-label" x={road.point[0]} y={road.point[1] - 13}>{road.label}</text>
      ))}

      {/* 9. 광장 바닥 상태 표식: 완료 링 / 현재 집중 광장 조명 링 */}
      {geometry.clearingShapes.map((cs) => {
        const isActive = activeNodeId === cs.nodeId;
        const isCleared = cs.isFinal ? finalCleared : (clearedSet?.has(`node:${cs.nodeId}`) ?? false);
        const isStudied = !cs.isFinal && (studiedSet?.has(cs.nodeId) ?? false);
        if (!isActive && !isCleared && !isStudied) return null;

        return (
          <g key={`seal-${cs.id}`}>
            {isActive && (
              <>
                <circle
                  cx={cs.cx}
                  cy={cs.cy}
                  r={cs.r + 22}
                  fill={
                    cs.isFinal
                      ? `url(#focus-final-glow-${world.chapterNumber})`
                      : `url(#focus-pad-glow-${world.chapterNumber})`
                  }
                />
                <circle
                  className="mm-active-pad-ring"
                  cx={cs.cx}
                  cy={cs.cy}
                  r={cs.r - 12}
                  fill="none"
                  stroke={cs.isFinal ? 'rgba(250, 204, 21, 0.65)' : 'rgba(125, 211, 252, 0.56)'}
                  strokeWidth={2.2}
                  strokeDasharray="10 8"
                />
              </>
            )}
            {!isActive && (isCleared || isStudied) && (
              <circle
                cx={cs.cx}
                cy={cs.cy}
                r={cs.r - 14}
                fill="none"
                stroke={isCleared ? 'rgba(74, 222, 128, 0.34)' : 'rgba(56, 189, 248, 0.3)'}
                strokeWidth={2}
              />
            )}
          </g>
        );
      })}

      {/* 10. 플레이어 아메바 주변을 부드럽게 밝히는 동적 랜턴 광원 */}
      {playerPos && (
        <circle
          cx={playerPos.x}
          cy={playerPos.y}
          r={185}
          fill={`url(#player-lantern-${world.chapterNumber})`}
        />
      )}
    </svg>
  );
}

/** 개념 공간(비주얼 노벨) 및 OX 전투 씬의 전 챕터 통일 정갈한 배경 */
export function EncounterBackdrop({
  chapterNumber,
  mood = 'study',
  imageUrl,
}: {
  chapterNumber: number;
  motif?: BiomeMotif;
  mood?: 'study' | 'battle';
  imageUrl?: string;
}) {
  const accent = CHAPTER_ACCENT[chapterNumber] ?? CHAPTER_ACCENT[7]!;
  const uid = `enc-${chapterNumber}-${mood}`;

  return (
    <div className={`scene-backdrop is-${mood}`} aria-hidden>
      <svg className="scene-backdrop-svg" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={`sky-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#090f1d" />
            <stop offset="55%" stopColor="#0d1527" />
            <stop offset="100%" stopColor="#080e1a" />
          </linearGradient>
          <radialGradient id={`glow-${uid}`} cx="50%" cy={mood === 'battle' ? '34%' : '20%'} r="46%">
            <stop offset="0%" stopColor={accent.glow} />
            <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
          </radialGradient>
        </defs>

        <rect x="0" y="0" width="1200" height="720" fill={`url(#sky-${uid})`} />
        <rect x="0" y="0" width="1200" height="720" fill={`url(#glow-${uid})`} />

        {/* 가독성을 방해하지 않는 아주 옅은 원경 능선 */}
        <path
          d="M0 580 Q 320 538 620 572 T 1200 552 L 1200 720 L 0 720 Z"
          fill="#070c17"
          opacity={mood === 'battle' ? 0.72 : 0.45}
        />

        {/* 절제된 정적 배경 점광 */}
        <g fill={accent.dot} opacity={mood === 'battle' ? 0.18 : 0.12}>
          <circle cx="160" cy="120" r="1.8" />
          <circle cx="340" cy="86" r="1.4" />
          <circle cx="620" cy="108" r="1.6" />
          <circle cx="890" cy="92" r="2" />
          <circle cx="1040" cy="140" r="1.5" />
        </g>
      </svg>
      {imageUrl && <img key={imageUrl} className="scene-backdrop-image" src={imageUrl} alt="" decoding="async" onError={(event) => { event.currentTarget.hidden = true; }} />}
    </div>
  );
}
