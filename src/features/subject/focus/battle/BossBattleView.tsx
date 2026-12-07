/**
 * 순수 고속 OX 대결 씬:
 * - 문제가 보스 말풍선(.fb-boss-bubble)으로 직접 떠서 보스가 문제를 내는 느낌을 살린다.
 * - 바닥은 원근으로 멀어지는 5레인(O⚡ · O · 💡 · X · X⚡). O가 왼쪽, X가 오른쪽.
 * - "체력 유지·재출제" 같은 설명 글자 없이, 체력바 예고(깎일 만큼 깜빡임)·타일 색·VFX로만 상황을 보여 준다.
 * - 체력바 한 칸 = 개념 하나. 크리티컬은 남은 칸을 한 번에, 그냥 정답은 1/3칸씩 깎는다.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Gift, Lightbulb, RotateCcw, Shield, Zap } from 'lucide-react';
import { AmoebaSprite } from './AmoebaSprite';
import { playHintSfx, playHitSfx, playVictorySfx, playWrongSfx } from './battleSfx';
import type { BiomeMotif } from './mapLayout';
import { EncounterBackdrop } from './SceneBackdrop';
import { LANE_ZONES, MAX_POS_X, MIN_POS_X, laneCenter, laneIndexAt, perspectiveX, posToZone, trapezoidPoints } from './oxLanes';
import type { BattleSessionConfig, ConfidenceZone } from './types';
import { SEGMENT_HP, getOxDamage, useBattleEngine } from './useBattleEngine';
import './BossBattle.css';

const GROUND_SPEED = 58;
const SPARK_ANGLES = [0, 24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 264, 288, 312, 336];
const SHARD_COUNT = 8;
const SPEED_LINES = 18;
/** 바닥 맨 아래 타일 높이(px). 소실점까지의 거리와 상관없이 손가락으로 누르기 좋은 크기를 유지 */
const TILE_PX = 92;
const TILE_GAP_PX = 6;
/** 바닥에 새긴 표식: O는 왼쪽 두 레인 사이, X는 오른쪽 두 레인 사이, 💡는 가운데 */
const FLOOR_MARKS = [
  { key: 'o', xBase: 20, side: 1 },
  { key: 'mid', xBase: 50, side: 0 },
  { key: 'x', xBase: 80, side: -1 },
] as const;

function zoneTone(zone: ConfidenceZone): 'o' | 'x' | 'mid' {
  return zone > 0 ? 'o' : zone < 0 ? 'x' : 'mid';
}

export function BossBattleView({
  config,
  chapterNumber = 7,
  motif,
  onVictory,
  onClose,
}: {
  config: BattleSessionConfig;
  chapterNumber?: number;
  motif?: BiomeMotif;
  onVictory: (battleKey: string, maxCombo: number, lootId: string) => void;
  onClose: () => void;
}) {
  const { state, answerOx, next, restart } = useBattleEngine(config);
  const posRef = useRef(50);
  const targetXRef = useRef<number | null>(null);
  const keysRef = useRef({ left: false, right: false });

  const currentItem = state.queue[0];
  const currentQ = currentItem?.question;
  const feedback = state.stage === 'feedback' ? state.feedback : null;
  const roundKey = `${state.stage}:${currentQ?.id ?? ''}:${state.totalAttempts}`;
  const [posState, setPosState] = useState({ roundKey, x: 50 });
  // 해설 단계에서는 고른 레인 위에 아메바를 그대로 세워 둔다
  const posX = feedback
    ? laneCenter(LANE_ZONES.indexOf(feedback.zone))
    : posState.roundKey === roundKey ? posState.x : 50;
  const [facing, setFacing] = useState<'left' | 'right'>('right');
  const [moving, setMoving] = useState(false);
  const isMoving = state.stage === 'question' && moving;

  // 2단 잔상 HP 바 (피격 직후 잠깐 멈췄다가 부드럽게 깎임; 재도전 시엔 즉시 복구)
  const totalSegments = Math.max(1, state.totalSegments);
  const hpPct = (state.bossHp / state.bossMaxHp) * 100;
  const [trailHpPct, setTrailHpPct] = useState(hpPct);
  useEffect(() => {
    const delay = hpPct > trailHpPct ? 0 : 260;
    const t = window.setTimeout(() => setTrailHpPct(hpPct), delay);
    return () => window.clearTimeout(t);
  }, [hpPct, trailHpPct]);

  const groundRef = useRef<HTMLDivElement>(null);
  const pedestalRef = useRef<HTMLDivElement>(null);
  const gradId = useId().replace(/:/g, '');
  // 소실점 = 보스 발밑. 바닥 위쪽 끝에서 보스 받침까지의 거리를 재서 레인이 그쪽으로 모이게 한다.
  const [floorGeo, setFloorGeo] = useState({ fieldH: 150, gap: 220 });
  const reportedVictoryRef = useRef(false);
  const lastFeedbackSfxRef = useRef<number>(-1);

  const zone = feedback ? feedback.zone : posToZone(posX);
  const activeLane = LANE_ZONES.indexOf(zone);
  const isCritArmed = state.stage === 'question' && (zone === -2 || zone === 2);
  // 체력바 예고: 지금 자리에서 맞히면 깎일 만큼을 깜빡여 보여 준다 (크리티컬 = 남은 칸 전부, 그냥 정답 = 1/3칸)
  const previewDamage = state.stage === 'question' && currentItem && zone !== 0
    ? getOxDamage(currentItem, zone === -2 || zone === 2)
    : 0;
  const previewPct = (previewDamage / state.bossMaxHp) * 100;

  useLayoutEffect(() => {
    if (state.stage !== 'question') return;
    const measure = () => {
      const ground = groundRef.current?.getBoundingClientRect();
      const ped = pedestalRef.current?.getBoundingClientRect();
      if (!ground || !ped) return;
      const gap = Math.max(60, Math.round(ground.top - (ped.top + ped.height / 2)));
      const fieldH = Math.round(ground.height);
      setFloorGeo((prev) => (prev.gap === gap && prev.fieldH === fieldH ? prev : { fieldH, gap }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (groundRef.current) ro.observe(groundRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [state.stage, roundKey]);

  useEffect(() => {
    if (state.stage === 'question') {
      posRef.current = 50;
      targetXRef.current = null;
    }
  }, [state.stage, roundKey]);

  // 타격감 효과음 (크리티컬/피버/일반 적중/오답/힌트/승리)
  useEffect(() => {
    if (state.stage === 'feedback' && state.feedback && lastFeedbackSfxRef.current !== state.totalAttempts) {
      lastFeedbackSfxRef.current = state.totalAttempts;
      const k = state.feedback.kind;
      if (k === 'hit-full' || k === 'hit-fever') {
        playHitSfx(Math.max(1, state.feedback.comboAfter), true);
      } else if (k === 'hit-half') {
        // 1/3칸이 쌓여 한 칸이 깨지는 순간은 크리티컬처럼 묵직하게
        playHitSfx(state.feedback.segmentCleared ? 1 : 0, state.feedback.segmentCleared);
      } else if (k === 'dodge') {
        playHintSfx();
      } else {
        playWrongSfx();
      }
    }
  }, [state.stage, state.feedback, state.totalAttempts]);

  useEffect(() => {
    if (state.stage === 'victory' && !reportedVictoryRef.current) {
      reportedVictoryRef.current = true;
      playVictorySfx();
      onVictory(config.battleKey, state.maxCombo, config.loot.id);
    }
    if (state.stage === 'question') reportedVictoryRef.current = false;
  }, [state.stage, state.maxCombo, config.battleKey, config.loot.id, onVictory]);

  // 60fps 아메바 이동 루프 (키보드·양옆 화살표·레인 클릭 목표 지점 부드럽게 이동)
  useEffect(() => {
    if (state.stage !== 'question') {
      keysRef.current = { left: false, right: false };
      targetXRef.current = null;
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const keyDir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);

      if (keyDir !== 0) {
        targetXRef.current = null;
        posRef.current = Math.max(MIN_POS_X, Math.min(MAX_POS_X, posRef.current + keyDir * GROUND_SPEED * dt));
        setFacing(keyDir < 0 ? 'left' : 'right');
        setPosState({ roundKey, x: posRef.current });
        setMoving(true);
      } else if (targetXRef.current !== null) {
        const diff = targetXRef.current - posRef.current;
        const step = GROUND_SPEED * 1.5 * dt;
        if (Math.abs(diff) <= step) {
          posRef.current = targetXRef.current;
          targetXRef.current = null;
          setPosState({ roundKey, x: posRef.current });
          setMoving(false);
        } else {
          const dir = diff > 0 ? 1 : -1;
          posRef.current = Math.max(MIN_POS_X, Math.min(MAX_POS_X, posRef.current + dir * step));
          setFacing(dir < 0 ? 'left' : 'right');
          setPosState({ roundKey, x: posRef.current });
          setMoving(true);
        }
      } else {
        setMoving(false);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state.stage, roundKey]);

  useEffect(() => {
    const isSpaceKey = (e: KeyboardEvent) => e.key === ' ' || e.code === 'Space';
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.target instanceof Element && e.target.closest('.fb-exit-btn')) return;
      if (state.stage === 'victory') {
        if (e.target instanceof Element && e.target.closest('button')) return;
        if (isSpaceKey(e) || e.key === 'Enter') {
          e.preventDefault();
          if (e.repeat) return;
          onClose();
        }
        return;
      }
      if (state.stage === 'feedback') {
        if (isSpaceKey(e) || e.key === 'Enter') {
          e.preventDefault();
          if (e.repeat) return;
          next();
        }
        return;
      }
      if (state.stage === 'question') {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); keysRef.current.left = true; }
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); keysRef.current.right = true; }
        else if (isSpaceKey(e) || e.key === 'Enter') {
          e.preventDefault();
          if (e.repeat) return;
          targetXRef.current = null;
          answerOx(posToZone(posRef.current));
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [state.stage, answerOx, next, onClose]);

  // 레인 클릭 = 그 레인으로 이동만 한다 (바로 공격 X). 원근으로 기운 타일도 브라우저가 정확히 맞혀 준다.
  const handleGroundPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (state.stage !== 'question') return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    const lane = target.closest('[data-lane]')?.getAttribute('data-lane');
    if (lane) {
      targetXRef.current = laneCenter(Number(lane));
      return;
    }
    const rect = groundRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    targetXRef.current = Math.max(MIN_POS_X, Math.min(MAX_POS_X, ((e.clientX - rect.left) / rect.width) * 100));
  };

  const stepLane = (dir: -1 | 1) => {
    const idx = laneIndexAt(posRef.current);
    const nextIdx = Math.max(0, Math.min(LANE_ZONES.length - 1, idx + dir));
    targetXRef.current = laneCenter(nextIdx);
  };

  const reviewList = Object.values(state.reviewNotes);
  const fbKind = feedback?.kind ?? null;
  const isCritHit = fbKind === 'hit-full' || fbKind === 'hit-fever';
  const isSoftHit = fbKind === 'hit-half';
  const isBossHit = isCritHit || isSoftHit;
  const isBossTaunt = fbKind === 'wrong-strong' || fbKind === 'wrong-mild';
  const isDodge = fbKind === 'dodge';
  const segmentBroke = Boolean(feedback?.segmentCleared);
  // 피버 테두리 효과 역시 답을 골라 피버 크리티컬이 터졌을 때만 켠다
  const fever = fbKind === 'hit-fever';
  const resultTone = isCritHit ? 'crit' : isSoftHit ? 'hit' : isDodge ? 'dodge' : isBossTaunt ? 'wrong' : null;

  const cameraClass =
    fbKind === 'hit-fever'
      ? ' cam-fever-zoom'
      : isCritHit
        ? ' cam-hit-zoom'
        : isSoftHit
          ? segmentBroke ? ' cam-hit-zoom' : ' cam-light-hit'
          : isBossTaunt
            ? ' cam-wrong-shake'
            : isDodge
              ? ' cam-hint-pulse'
              : '';

  const strikeAngle = Math.atan2(-230, (50 - posX) * 6.4) * (180 / Math.PI) + 90;

  // 목차명(config.title)과 보스 이름이 같으면 중복 표시하지 않는다
  const showDistinctBossName =
    config.bossName.trim().length > 0 && config.bossName.trim() !== config.title.trim();

  const bubbleToneClass =
    state.stage === 'victory' ? ' is-victory' : resultTone ? ` is-${resultTone}` : '';

  const hpBarClass =
    state.stage === 'question'
      ? isCritArmed
        ? ' is-crit-preview'
        : previewDamage > 0
          ? ' is-soft-preview'
          : ''
      : isCritHit || segmentBroke
        ? ' is-hit-break'
        : isSoftHit
          ? ' is-chipped'
          : isBossTaunt
            ? ' is-wrong-block'
            : '';

  // 이번 답으로 깎인 조각: 줄어든 체력 끝자리에서 떨어져 나가는 연출
  const chunkPct = feedback && feedback.damage > 0 ? (feedback.damage / state.bossMaxHp) * 100 : 0;
  const showMinorTicks = totalSegments <= 10;

  // 원근 바닥 좌표 (SVG 0~100, 위 끝 = 보스 발밑)
  const svgH = floorGeo.fieldH + floorGeo.gap;
  const toY = (pxFromBottom: number) => ((svgH - pxFromBottom) / svgH) * 100;
  const tileBottom = toY(TILE_GAP_PX);
  const tileTop = toY(TILE_GAP_PX + Math.min(TILE_PX, floorGeo.fieldH * 0.7));
  const markY = toY(TILE_GAP_PX + Math.min(TILE_PX, floorGeo.fieldH * 0.7) + 62);
  const sideLit = state.stage === 'question' ? Math.sign(zone) : null;

  return (
    <div className="fb-backdrop" role="dialog" aria-modal="true" aria-label={`${config.title} OX 대결`}>
      <EncounterBackdrop chapterNumber={chapterNumber} motif={motif} mood="battle" />

      <div className="fb-scene-shell">
        <header className="fb-hud">
          {state.stage === 'victory' ? (
            <span className="fb-hud-spacer" aria-hidden />
          ) : (
            <button type="button" className="fb-exit-btn" onClick={onClose}>
              <ArrowLeft size={16} aria-hidden />
              <span>맵으로</span>
            </button>
          )}

          <div className="fb-hud-center">
            <h2 className="fb-hud-title">{config.title}</h2>
          </div>

          <span className="fb-hud-spacer" aria-hidden />
        </header>

        {/* 통합 게임 아레나: 보스 말풍선(문제 출제) + 보스 무대 + 타격 VFX + 원근 5레인 OX 바닥 */}
        <section className={`fb-game-window${fever ? ' is-fever-border' : ''}`}>
          {/* 고른 순간 화면 전체에 번지는 결과 색 플래시 + 가장자리 비네트 */}
          {resultTone && (
            <>
              <div
                className={`fb-impact-flash is-${resultTone}${fever ? ' is-fever' : ''}${segmentBroke ? ' is-break' : ''}`}
                key={`flash-${state.totalAttempts}`}
                aria-hidden
              />
              <div className={`fb-vignette is-${resultTone}`} key={`vig-${state.totalAttempts}`} aria-hidden />
              {(isCritHit || segmentBroke) && (
                <div className={`fb-speed-lines${fever ? ' is-fever' : ''}`} key={`speed-${state.totalAttempts}`} aria-hidden>
                  {Array.from({ length: SPEED_LINES }, (_, i) => (
                    <span key={i} style={{ '--line-deg': `${(360 / SPEED_LINES) * i + (i % 2) * 7}deg` } as CSSProperties} />
                  ))}
                </div>
              )}
            </>
          )}

          <div className={`fb-camera${cameraClass}`} key={`cam-${resultTone ? state.totalAttempts : 'idle'}`}>
            {/* 보스 말풍선 + 보스 무대 */}
            <div className="fb-boss-stage">
              <div className={`fb-boss-bubble${bubbleToneClass}`} aria-live="polite">
                {state.stage === 'question' && currentQ && (
                  <p className="fb-bubble-text">{currentQ.prompt}</p>
                )}

                {feedback && <p className="fb-bubble-text">{feedback.question.prompt}</p>}

                {state.stage === 'victory' && (
                  <>
                    <div className="fb-bubble-meta">
                      <span className="fb-bubble-badge is-crit">
                        {state.maxCombo >= 2 ? `승리 · 최고 ${state.maxCombo} 콤보` : '전투 승리!'}
                      </span>
                    </div>
                    <p className="fb-bubble-text">{config.defeatLine}</p>
                  </>
                )}

                <span className="fb-bubble-tail" aria-hidden />
              </div>

              {/* 보스 체력바(굵은 세로선 = 개념 한 칸, 옅은 선 = 1/3칸) 및 타격 연출 */}
              <div className="fb-boss-core">
                {feedback && resultTone && resultTone !== 'dodge' && (
                  <div className={`fb-overhead-pop is-${resultTone}`} key={state.totalAttempts} aria-hidden>
                    {isCritHit && (
                      <>
                        <span className="fb-overhead-crit"><Zap size={15} aria-hidden /> CRITICAL!</span>
                        {feedback.comboAfter >= 2 && (
                          <span className="fb-overhead-combo">{feedback.comboAfter} COMBO</span>
                        )}
                        <span className="fb-overhead-xp">+{fbKind === 'hit-fever' ? 50 : 30} XP</span>
                      </>
                    )}
                    {isSoftHit && (
                      <>
                        <span className="fb-overhead-mark is-hit"><Check size={30} strokeWidth={3.6} /></span>
                        <span className="fb-overhead-xp">+10 XP</span>
                      </>
                    )}
                    {isBossTaunt && (
                      <span className="fb-overhead-mark is-wrong"><Shield size={28} strokeWidth={2.8} /></span>
                    )}
                  </div>
                )}

                <div className="fb-boss-head-hud">
                  <div className={`fb-hp-wrap${totalSegments >= 12 ? ' is-wide' : ''}`}>
                    <div
                      className={`fb-overhead-hp${hpBarClass}`}
                      role="meter"
                      aria-label={`보스 체력 (개념 ${totalSegments}칸)`}
                      aria-valuemin={0}
                      aria-valuemax={state.bossMaxHp}
                      aria-valuenow={state.bossHp}
                      style={{ '--fb-hp-segments': totalSegments, '--fb-hp-minor': totalSegments * SEGMENT_HP } as CSSProperties}
                    >
                      <div className="fb-overhead-hp-trail" style={{ width: `${trailHpPct}%` }} />
                      <div className="fb-overhead-hp-fill" style={{ width: `${hpPct}%` }} />
                      {previewPct > 0 && (
                        <div
                          className={`fb-overhead-hp-preview${isCritArmed ? ' is-crit' : ''}`}
                          style={{ left: `${hpPct - previewPct}%`, width: `${previewPct}%` }}
                        />
                      )}
                      {showMinorTicks && <div className="fb-overhead-hp-minor" aria-hidden />}
                      <div className="fb-overhead-hp-ticks" aria-hidden />
                    </div>

                    {/* 깎인 조각이 체력바에서 떨어져 나간다 (한 칸이 깨지면 파편까지) */}
                    {chunkPct > 0 && (
                      <div
                        className={`fb-hp-chunk${isCritHit || segmentBroke ? ' is-break' : ''}`}
                        key={`chunk-${state.totalAttempts}`}
                        style={{ left: `${hpPct}%`, width: `${chunkPct}%` }}
                        aria-hidden
                      >
                        {(isCritHit || segmentBroke) &&
                          Array.from({ length: SHARD_COUNT }, (_, i) => (
                            <span
                              key={i}
                              className="fb-hp-shard"
                              style={{ '--shard-i': i } as CSSProperties}
                            />
                          ))}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className={`fb-boss-sprite${isCritHit || segmentBroke ? ' is-hit is-crit-hit' : isSoftHit ? ' is-soft-hit' : ''}${fbKind === 'hit-fever' ? ' is-fever-hit' : ''}${isBossTaunt ? ' is-taunt' : ''}${state.stage === 'victory' ? ' is-defeated' : ''}`}
                  style={{ '--boss-accent': config.themeColor } as CSSProperties}
                >
                  <div className="fb-boss-aura" aria-hidden />
                  {config.avatarUrl ? (
                    <img src={config.avatarUrl} alt={config.bossName} />
                  ) : (
                    <span className="fb-boss-emoji" aria-hidden>{config.avatarEmoji}</span>
                  )}

                  {/* 적중 VFX: 크리티컬·칸 파괴 = 충격파 링 + 크로스 슬래시 + 15방향 불꽃, 그냥 정답 = 민트 링 + 짧은 불꽃 */}
                  {isBossHit && (
                    <div
                      className={`fb-hit-vfx${isCritHit || segmentBroke ? ' is-crit' : ' is-soft'}`}
                      key={`vfx-${state.totalAttempts}`}
                      aria-hidden
                    >
                      <span className="fb-shockwave" />
                      <span className="fb-shockwave is-outer" />
                      {(isCritHit || segmentBroke) && (
                        <>
                          <span className="fb-slash is-a" />
                          <span className="fb-slash is-b" />
                        </>
                      )}
                      {SPARK_ANGLES.filter((_, i) => isCritHit || segmentBroke || i % 2 === 0).map((deg) => (
                        <span
                          key={deg}
                          className="fb-spark"
                          style={{ '--spark-deg': `${deg}deg` } as CSSProperties}
                        />
                      ))}
                    </div>
                  )}

                  {/* 오답: 보스가 방패로 튕겨 내는 반사 링 */}
                  {isBossTaunt && (
                    <div className="fb-hit-vfx is-block" key={`block-${state.totalAttempts}`} aria-hidden>
                      <span className="fb-block-ring" />
                    </div>
                  )}
                </div>
                <div className="fb-boss-pedestal" ref={pedestalRef} aria-hidden />
                {showDistinctBossName && <span className="fb-boss-name">{config.bossName}</span>}
              </div>
            </div>

            {/* 아메바 → 보스 에너지 타격 빔 (크리티컬 시 황금빛 강화 빔) */}
            {isBossHit && (
              <div
                className={`fb-strike-beam${isCritHit || segmentBroke ? ' is-crit' : ''}${fever ? ' is-fever' : ''}`}
                key={`beam-${state.totalAttempts}`}
                style={{ left: `${posX}%`, '--beam-rot': `${strikeAngle}deg` } as CSSProperties}
                aria-hidden
              />
            )}

            {/* 원근 5레인 바닥 + 답 선택 시 해설 덮개 */}
            {state.stage !== 'victory' && (
              <div className="fb-floor-zone">
                <div
                  ref={groundRef}
                  className={`fb-ground-field${isCritArmed ? ' is-crit-armed' : ''}${feedback ? ' is-covered' : ''}`}
                  onPointerDown={handleGroundPointerDown}
                  role="region"
                  aria-hidden={Boolean(feedback)}
                  aria-label="전투 바닥: 왼쪽부터 O 크리티컬, O, 힌트, X, X 크리티컬. 방향키나 클릭으로 이동하고 Space로 고른다"
                >
                  {/* 보스 발밑으로 모이는 원근 5레인. 타일은 평소 어둡고, 아메바가 선 칸만 밝아진다. */}
                  <div className="fb-lane-stage" style={{ height: svgH }} aria-hidden>
                    <svg className="fb-lane-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id={`${gradId}-floor`} x1="0" y1="1" x2="0" y2="0">
                          <stop offset="0" stopColor="#0f172a" stopOpacity="0.9" />
                          <stop offset="1" stopColor="#1e293b" stopOpacity="0" />
                        </linearGradient>
                        <linearGradient id={`${gradId}-crit`} x1="0" y1="1" x2="0" y2="0">
                          <stop offset="0" stopColor="#fef08a" stopOpacity="1" />
                          <stop offset="0.45" stopColor="#facc15" stopOpacity="0.55" />
                          <stop offset="1" stopColor="#facc15" stopOpacity="0" />
                        </linearGradient>
                        <linearGradient id={`${gradId}-hit`} x1="0" y1="1" x2="0" y2="0">
                          <stop offset="0" stopColor="#bbf7d0" stopOpacity="1" />
                          <stop offset="0.5" stopColor="#4ade80" stopOpacity="0.45" />
                          <stop offset="1" stopColor="#4ade80" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <polygon className="fb-lane-floor" points="0,100 100,100 50,0" fill={`url(#${gradId}-floor)`} />
                      {[0, 1, 2, 3, 4, 5].map((k) => (
                        <line
                          key={k}
                          className={`fb-lane-line${k === 0 || k === 5 ? ' is-edge' : ''}`}
                          x1={k * 20}
                          y1={100}
                          x2={50}
                          y2={0}
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                      {LANE_ZONES.map((laneZone, i) => {
                        const tone = zoneTone(laneZone);
                        const isCritLane = laneZone === 2 || laneZone === -2;
                        const isActive = i === activeLane;
                        const picked = feedback && isActive ? ` is-picked is-${resultTone ?? 'mid'}` : '';
                        const pillarTone = feedback && isActive && (resultTone === 'crit' || resultTone === 'hit') ? resultTone : null;
                        return (
                          <g
                            key={`${laneZone}-${feedback && isActive ? state.totalAttempts : 'idle'}`}
                            data-lane={i}
                            className={`fb-lane tone-${tone}${isCritLane ? ' is-crit' : ''}${isActive ? ' is-active' : ''}${picked}`}
                          >
                            {pillarTone && (
                              <polygon
                                className="fb-lane-pillar"
                                points={trapezoidPoints(i, 4, tileBottom, 0.6)}
                                fill={`url(#${gradId}-${pillarTone})`}
                              />
                            )}
                            <polygon
                              className="fb-lane-tile"
                              points={trapezoidPoints(i, tileTop, tileBottom, 1.4)}
                              vectorEffect="non-scaling-stroke"
                            />
                            {feedback && isActive && (
                              <polygon
                                className="fb-lane-burst"
                                points={trapezoidPoints(i, tileTop, tileBottom, 1.4)}
                                vectorEffect="non-scaling-stroke"
                              />
                            )}
                          </g>
                        );
                      })}
                    </svg>

                    {/* 바닥 표식은 3개만: O(왼쪽 두 레인) · 💡 · X(오른쪽 두 레인). 선 쪽만 밝아진다. */}
                    {FLOOR_MARKS.map((mark) => (
                      <span
                        key={mark.key}
                        className={`fb-floor-mark is-${mark.key}${sideLit === mark.side ? ' is-lit' : ''}`}
                        style={{ left: `${perspectiveX(mark.xBase, markY)}%`, top: `${markY}%` }}
                      >
                        {mark.key === 'mid' ? <Lightbulb size={20} strokeWidth={2.4} /> : mark.key === 'o' ? 'O' : 'X'}
                      </span>
                    ))}
                  </div>

                  {/* 아메바 + 멈춰 있을 때 머리 위 [Space] + 양옆 좌우 이동 화살표 */}
                  <div
                    className={`fb-player-anchor${isMoving ? ' is-moving' : ''}${isCritArmed ? ' is-crit-armed' : ''}${isBossHit ? ' is-lunge' : ''}${isDodge ? ' is-dodge' : ''}${isBossTaunt ? ' is-knockback' : ''}`}
                    style={{ left: `${posX}%` }}
                  >
                    {state.stage === 'question' && !isMoving && (
                      <button
                        type="button"
                        className={`fb-head-space tone-${zoneTone(zone)}${isCritArmed ? ' is-crit' : ''}`}
                        onClick={() => answerOx(zone)}
                        aria-label={
                          zone === 2
                            ? 'O 크리티컬로 고르기 (Space)'
                            : zone === 1
                              ? 'O로 고르기 (Space)'
                              : zone === -1
                                ? 'X로 고르기 (Space)'
                                : zone === -2
                                  ? 'X 크리티컬로 고르기 (Space)'
                                  : '힌트 보기 (Space)'
                        }
                      >
                        {isCritArmed && <Zap size={13} className="fb-head-icon" fill="currentColor" aria-hidden />}
                        {zone === 0 && <Lightbulb size={13} className="fb-head-icon" aria-hidden />}
                        <kbd>Space</kbd>
                      </button>
                    )}

                    {state.stage === 'question' && activeLane > 0 && (
                      <button
                        type="button"
                        className="fb-side-arrow is-left"
                        onPointerDown={(e) => { e.stopPropagation(); targetXRef.current = null; keysRef.current.left = true; }}
                        onPointerUp={() => { keysRef.current.left = false; }}
                        onPointerLeave={() => { keysRef.current.left = false; }}
                        onPointerCancel={() => { keysRef.current.left = false; }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (e.detail > 0) e.currentTarget.blur();
                          stepLane(-1);
                        }}
                        aria-label="왼쪽 레인으로 이동"
                      >
                        <ChevronLeft size={18} aria-hidden />
                      </button>
                    )}

                    <div className="fb-player-sprite">
                      {isCritArmed && <span className="fb-crit-ring" aria-hidden />}
                      {isDodge && <span className="fb-dodge-bubble"><Lightbulb size={13} aria-hidden /></span>}
                      <AmoebaSprite size={58} facing={facing} moving={isMoving || isBossHit} />
                    </div>

                    {state.stage === 'question' && activeLane < LANE_ZONES.length - 1 && (
                      <button
                        type="button"
                        className="fb-side-arrow is-right"
                        onPointerDown={(e) => { e.stopPropagation(); targetXRef.current = null; keysRef.current.right = true; }}
                        onPointerUp={() => { keysRef.current.right = false; }}
                        onPointerLeave={() => { keysRef.current.right = false; }}
                        onPointerCancel={() => { keysRef.current.right = false; }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (e.detail > 0) e.currentTarget.blur();
                          stepLane(1);
                        }}
                        aria-label="오른쪽 레인으로 이동"
                      >
                        <ChevronRight size={18} aria-hidden />
                      </button>
                    )}
                  </div>
                </div>

                {/* 힌트나 해설을 읽는 동안 OX 바닥을 덮는다. 고른 타일 연출이 먼저 보이도록 살짝 늦게 올라온다. */}
                {feedback && (
                  <div
                    className={`fb-explain-overlay${bubbleToneClass}`}
                    key={`explain-${state.totalAttempts}`}
                    role="region"
                    aria-live="polite"
                    aria-label={isDodge ? '문제 힌트' : '문제 해설'}
                  >
                    {/* 표시는 하나만: 큰 정답 글자(O/X), 색 = 내 결과(초록 맞힘 · 빨강 틀림 · 금색 크리티컬). 힌트는 전구. */}
                    <span
                      className={`fb-answer-glyph is-${resultTone ?? 'mid'}`}
                      aria-label={
                        isDodge
                          ? '힌트'
                          : `정답 ${feedback.question.answer ? 'O' : 'X'} · ${isBossTaunt ? '틀림' : '맞힘'}`
                      }
                    >
                      {isDodge ? <Lightbulb size={30} strokeWidth={2.4} aria-hidden /> : feedback.question.answer ? 'O' : 'X'}
                    </span>

                    <div className="fb-explain-main">
                      <p className="fb-explain-body">
                        {isDodge ? feedback.bossLine : feedback.question.explanation}
                      </p>
                      <button type="button" className="fb-primary-btn fb-explain-next" onClick={next}>
                        {isDodge ? '문제로 돌아가기' : state.queue.length === 0 ? '결과 보기' : '다음 문제'} <kbd className="fb-kbd">Space</kbd> <ArrowRight size={15} aria-hidden />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 승리: 전리품 드롭 + 오답 요약 + 다음 동작 */}
            {state.stage === 'victory' && (
              <div className="fb-victory-dock">
                <div className="fb-loot-drop">
                  <div className="fb-loot-badge"><Gift size={15} aria-hidden /> 도감에 전리품 획득</div>
                  <div className={`fb-loot-card rarity-${config.loot.rarity}`}>
                    <div className="fb-loot-emoji" aria-hidden>{config.loot.emoji}</div>
                    <strong>{config.loot.name}</strong>
                    <p>{config.loot.summary}</p>
                  </div>
                </div>

                {reviewList.length > 0 && (
                  <div className="fb-vn-review">
                    <strong>헷갈렸던 문항 요약 ({reviewList.length})</strong>
                    <ul>
                      {reviewList.slice(0, 2).map((item, idx) => (
                        <li key={idx}>[{item.tags.join('·')}] {item.explanation}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="fb-vn-controls">
                  <button type="button" className="fb-ghost-btn" onClick={restart}>
                    <RotateCcw size={14} aria-hidden /> 다른 문제로 다시 도전
                  </button>
                  <button type="button" className="fb-primary-btn" onClick={onClose}>
                    <Check size={14} aria-hidden /> 완료 · 맵으로 <kbd className="fb-kbd">Space</kbd>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
