/**
 * 순수 고속 OX 대결 씬:
 * - 문제가 보스 말풍선(.fb-boss-bubble)으로 직접 떠서 보스가 문제를 내는 느낌을 살린다.
 * - 보스 HP 바의 세로 구분선이 전체 개념(문제) 수를 보여 주며, 양끝 크리티컬(±2)로 맞힐 때만 정확히 1칸씩 깎인다.
 * - 답을 고르기 전 이동 중에도 HP 바 위에서 깎일 1칸(크리티컬) vs HP 유지(일반·힌트)가 실시간으로 예고된다.
 * - 콤보 표시는 답을 골라 크리티컬에 성공했을 때(피드백 단계)에만 뜬다.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Gift, Lightbulb, RotateCcw, Shield, Zap } from 'lucide-react';
import { AmoebaSprite } from './AmoebaSprite';
import { playHintSfx, playHitSfx, playVictorySfx, playWrongSfx } from './battleSfx';
import type { BiomeMotif } from './mapLayout';
import { EncounterBackdrop } from './SceneBackdrop';
import type { BattleSessionConfig, ConfidenceZone } from './types';
import { useBattleEngine } from './useBattleEngine';
import './BossBattle.css';

const GROUND_SPEED = 58;
const MIN_POS_X = 12;
const MAX_POS_X = 88;
const SPARK_ANGLES = [15, 58, 104, 146, 196, 238, 286, 332];

/** 바닥 연속 좌표를 5단계 판정(양끝 = ±2 크리티컬, 안쪽 = ±1 일반 확인, 가운데 = 0 힌트)으로 변환 */
function posToZone(posX: number): ConfidenceZone {
  if (posX <= 24) return -2;
  if (posX < 39) return -1;
  if (posX <= 61) return 0;
  if (posX < 76) return 1;
  return 2;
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

  const currentQ = state.queue[0]?.question;
  const roundKey = `${state.stage}:${currentQ?.id ?? ''}:${state.totalAttempts}`;
  const [posState, setPosState] = useState({ roundKey, x: 50 });
  const posX = posState.roundKey === roundKey ? posState.x : 50;
  const [facing, setFacing] = useState<'left' | 'right'>('right');
  const [moving, setMoving] = useState(false);
  const isMoving = state.stage === 'question' && moving;

  // 개념 수 기준 세그먼트 HP 바 (1칸 = 1개 개념, 크리티컬 정답 시에만 정확히 1칸 감소)
  const totalSegments = Math.max(1, state.totalSegments);
  const remainingSegments = state.queue.length;
  const hpPct = (remainingSegments / totalSegments) * 100;
  const [trailHpPct, setTrailHpPct] = useState(100);
  useEffect(() => {
    const delay = hpPct > trailHpPct ? 0 : 210;
    const t = window.setTimeout(() => setTrailHpPct(hpPct), delay);
    return () => window.clearTimeout(t);
  }, [hpPct, trailHpPct]);

  const groundRef = useRef<HTMLDivElement>(null);
  const reportedVictoryRef = useRef(false);
  const lastFeedbackSfxRef = useRef<number>(-1);

  const zone = posToZone(posX);
  const isCritArmed = zone === -2 || zone === 2;
  const isSoftZone = zone === -1 || zone === 1;

  useEffect(() => {
    if (state.stage === 'question') {
      posRef.current = 50;
      targetXRef.current = null;
    }
  }, [state.stage, roundKey]);

  // 타격감 효과음 (크리티컬/피버/일반 확인/오답/힌트/승리)
  useEffect(() => {
    if (state.stage === 'feedback' && state.feedback && lastFeedbackSfxRef.current !== state.totalAttempts) {
      lastFeedbackSfxRef.current = state.totalAttempts;
      const k = state.feedback.kind;
      if (k === 'hit-full' || k === 'hit-fever') {
        playHitSfx(Math.max(1, state.feedback.comboAfter), true);
      } else if (k === 'hit-half') {
        playHitSfx(0, false);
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

  // 60fps 아메바 이동 루프 (키보드·양옆 화살표·바닥 클릭 목표 지점 부드럽게 이동)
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
        const step = GROUND_SPEED * 1.15 * dt;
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

  // 바닥 클릭 = 거기로 이동만 한다 (바로 공격 X)
  const handleGroundPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (state.stage !== 'question') return;
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = groundRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = Math.max(MIN_POS_X, Math.min(MAX_POS_X, ((e.clientX - rect.left) / rect.width) * 100));
    targetXRef.current = pct;
  };

  const reviewList = Object.values(state.reviewNotes);
  const fbKind = state.stage === 'feedback' ? state.feedback?.kind : null;
  const isCritHit = fbKind === 'hit-full' || fbKind === 'hit-fever';
  const isSoftHit = fbKind === 'hit-half';
  const isBossHit = isCritHit || isSoftHit;
  const isBossTaunt = fbKind === 'wrong-strong' || fbKind === 'wrong-mild';
  const isDodge = fbKind === 'dodge';
  // 피버 테두리 효과 역시 답을 골라 피버 크리티컬이 터졌을 때만 켠다
  const fever = state.stage === 'feedback' && fbKind === 'hit-fever';

  const cameraClass =
    fbKind === 'hit-fever'
      ? ' cam-fever-zoom'
      : isCritHit
        ? ' cam-hit-zoom'
        : isSoftHit
          ? ' cam-light-hit'
          : isBossTaunt
            ? ' cam-wrong-shake'
            : '';

  const zoneTone = zone < 0 ? 'x' : zone > 0 ? 'o' : 'mid';
  const strikeAngle = Math.atan2(-230, (50 - posX) * 6.4) * (180 / Math.PI) + 90;

  // 목차명(config.title)과 보스 이름이 같으면 중복 표시하지 않는다
  const showDistinctBossName =
    config.bossName.trim().length > 0 && config.bossName.trim() !== config.title.trim();

  const bubbleToneClass =
    state.stage === 'victory'
      ? ' is-victory'
      : isCritHit
        ? ' is-crit'
        : isSoftHit
          ? ' is-hit'
          : isDodge
            ? ' is-dodge'
            : isBossTaunt
              ? ' is-wrong'
              : '';

  // 보스 HP 바 상태 클래스 + 실시간 변화 예고 라벨
  const hpBarClass =
    state.stage === 'question'
      ? isCritArmed
        ? ' is-crit-preview'
        : isSoftZone
          ? ' is-guarded'
          : ''
      : isCritHit
        ? ' is-hit-break'
        : isSoftHit
          ? ' is-blocked'
          : isBossTaunt
            ? ' is-wrong-block'
            : '';

  const hpCue = (() => {
    if (state.stage === 'victory') return null;
    if (state.stage === 'question') {
      if (isCritArmed) return { tone: 'crit', icon: 'zap' as const, text: '맞히면 HP -1칸' };
      if (isSoftZone) return { tone: 'guard', icon: 'shield' as const, text: 'HP 유지 · 맞혀도 재출제' };
      return { tone: 'hint', icon: 'hint' as const, text: '양끝 ⚡ 크리티컬로만 HP -1칸' };
    }
    if (isCritHit) return { tone: 'crit', icon: 'zap' as const, text: 'HP -1칸!' };
    if (isSoftHit) return { tone: 'guard', icon: 'shield' as const, text: 'HP 유지 · 크리티컬 필요' };
    if (isDodge) return { tone: 'hint', icon: 'hint' as const, text: 'HP 유지 · 힌트 확인' };
    return { tone: 'wrong', icon: 'shield' as const, text: 'HP 유지 · 같은 개념 재출제' };
  })();

  const requeueLabel = state.feedback?.requeuedDifferent ? '다른 질문으로 재출제' : '같은 개념 재출제';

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

        {/* 통합 게임 아레나: 보스 말풍선(문제 출제) + 세그먼트 보스 HP + 타격 VFX + 크리티컬 양끝 OX 바닥 */}
        <section className={`fb-game-window${fever ? ' is-fever-border' : ''}`}>
          {/* 적중 순간 전체 임팩트 플래시 */}
          {state.stage === 'feedback' && isCritHit && (
            <div
              className={`fb-impact-flash is-crit${fbKind === 'hit-fever' ? ' is-fever' : ''}`}
              key={`flash-${state.totalAttempts}`}
              aria-hidden
            />
          )}

          <div className={`fb-camera${cameraClass}`} key={`cam-${isBossHit || isBossTaunt ? state.totalAttempts : 'idle'}`}>
            {/* 보스 말풍선 + 보스 무대 */}
            <div className="fb-boss-stage">
              {/* 💬 보스 말풍선: 문제 단계에는 콤보 없이 문제 문장만 깔끔히 표시 */}
              <div className={`fb-boss-bubble${bubbleToneClass}`} aria-live="polite">
                {state.stage === 'question' && currentQ && (
                  <p className="fb-bubble-text">{currentQ.prompt}</p>
                )}

                {state.stage === 'feedback' && state.feedback && (
                  <p className="fb-bubble-text">{state.feedback.question.prompt}</p>
                )}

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

              {/* 보스 HP(세로 구분선 = 문제 수) & 타격 팝업 */}
              <div className="fb-boss-core">
                {state.stage === 'feedback' && state.feedback && isBossHit && (
                  <div
                    className={`fb-overhead-pop${isCritHit ? ' is-crit' : ''}${fbKind === 'hit-fever' ? ' is-fever' : ''}`}
                    key={state.totalAttempts}
                  >
                    {isCritHit ? (
                      <>
                        <span className="fb-overhead-crit"><Zap size={15} aria-hidden /> CRITICAL!</span>
                        {state.feedback.comboAfter >= 2 && (
                          <span className="fb-overhead-combo">{state.feedback.comboAfter} COMBO</span>
                        )}
                        <span className="fb-overhead-dmg">-1칸</span>
                        <span className="fb-overhead-xp">+{fbKind === 'hit-fever' ? 50 : 30} XP</span>
                      </>
                    ) : (
                      <span className="fb-overhead-guard">
                        <Shield size={14} aria-hidden /> HP 유지 · 크리티컬 필요
                      </span>
                    )}
                  </div>
                )}

                <div className="fb-boss-head-hud">
                  {hpCue && (
                    <span className={`fb-hp-cue is-${hpCue.tone}`} aria-live="polite">
                      {hpCue.icon === 'zap' && <Zap size={12} fill="currentColor" aria-hidden />}
                      {hpCue.icon === 'shield' && <Shield size={12} aria-hidden />}
                      {hpCue.icon === 'hint' && <Lightbulb size={12} aria-hidden />}
                      <span>{hpCue.text}</span>
                    </span>
                  )}

                  <div
                    className={`fb-overhead-hp${totalSegments >= 12 ? ' is-wide' : ''}${hpBarClass}`}
                    role="progressbar"
                    aria-label="보스 남은 개념 수"
                    aria-valuemin={0}
                    aria-valuemax={totalSegments}
                    aria-valuenow={remainingSegments}
                  >
                    <div className="fb-overhead-hp-trail" style={{ width: `${trailHpPct}%` }} />
                    <div className="fb-overhead-hp-fill" style={{ width: `${hpPct}%` }} />

                    {/* 크리티컬 구역에 서 있을 때 다음 1칸이 깎일 것을 HP 바 위에서 직접 예고 */}
                    {state.stage === 'question' && isCritArmed && remainingSegments > 0 && (
                      <div
                        className="fb-hp-target-seg"
                        style={{
                          left: `${((remainingSegments - 1) / totalSegments) * 100}%`,
                          width: `${(1 / totalSegments) * 100}%`,
                        }}
                        aria-hidden
                      />
                    )}

                    {/* 문제(개념) 수만큼 중간중간 세로 구분선 */}
                    {totalSegments > 1 && (
                      <div className="fb-overhead-hp-ticks" aria-hidden>
                        {Array.from({ length: totalSegments - 1 }, (_, i) => (
                          <span
                            key={i}
                            className="fb-hp-tick"
                            style={{ left: `${((i + 1) / totalSegments) * 100}%` }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className={`fb-boss-sprite${isCritHit ? ' is-hit is-crit-hit' : isSoftHit ? ' is-soft-hit' : ''}${fbKind === 'hit-fever' ? ' is-fever-hit' : ''}${isBossTaunt ? ' is-taunt' : ''}${state.stage === 'victory' ? ' is-defeated' : ''}`}
                  style={{ '--boss-accent': config.themeColor } as CSSProperties}
                >
                  <div className="fb-boss-aura" aria-hidden />
                  {config.avatarUrl ? (
                    <img src={config.avatarUrl} alt={config.bossName} />
                  ) : (
                    <span className="fb-boss-emoji" aria-hidden>{config.avatarEmoji}</span>
                  )}

                  {/* 크리티컬 적중 타격감 VFX: 충격파 링 + 크로스 슬래시 + 8방향 불꽃 파편 */}
                  {isCritHit && (
                    <div className="fb-hit-vfx is-crit" key={`vfx-${state.totalAttempts}`} aria-hidden>
                      <span className="fb-shockwave" />
                      <span className="fb-shockwave is-outer" />
                      <span className="fb-slash is-a" />
                      <span className="fb-slash is-b" />
                      {SPARK_ANGLES.map((deg) => (
                        <span
                          key={deg}
                          className="fb-spark"
                          style={{ '--spark-deg': `${deg}deg` } as CSSProperties}
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div className="fb-boss-pedestal" aria-hidden />
                {showDistinctBossName && <span className="fb-boss-name">{config.bossName}</span>}
              </div>
            </div>

            {/* 아메바 → 보스 에너지 타격 빔 (양끝 크리티컬 시 황금 강화 빔, 일반 확인 시 얇은 민트 빔) */}
            {state.stage === 'feedback' && isBossHit && (
              <div
                className={`fb-strike-beam${isCritHit ? ' is-crit' : ''}${fbKind === 'hit-fever' ? ' is-fever' : ''}`}
                key={`beam-${state.totalAttempts}`}
                style={{ left: `${posX}%`, '--beam-rot': `${strikeAngle}deg` } as CSSProperties}
                aria-hidden
              />
            )}

            {/* 상황 맞춤 성소 바닥: 발광 룬 X · 💡힌트 · O + 양끝 황금 ⚡ 구역 + 답 선택 시 해설 덮개 */}
            {state.stage !== 'victory' && (
              <div className="fb-floor-zone">
                <div
                  ref={groundRef}
                  className={`fb-ground-field tone-${zoneTone}${isCritArmed ? ' is-crit-armed' : ''}${state.stage === 'feedback' ? ' is-covered' : ''}`}
                  onPointerDown={handleGroundPointerDown}
                  role="region"
                  aria-hidden={state.stage === 'feedback'}
                  aria-label="전투 바닥 (클릭하거나 방향키로 X·힌트·O 위치로 이동, 양끝은 크리티컬 구역, Space로 공격 또는 힌트 보기)"
                >
                  {/* 양끝 크리티컬 구역: 황금빛 색과 번개 아이콘 */}
                  <div className={`fb-crit-edge is-left${zone === -2 ? ' is-armed' : ''}`} aria-hidden>
                    <span className="fb-crit-badge"><Zap size={15} fill="currentColor" strokeWidth={2.2} /></span>
                  </div>
                  <div className={`fb-crit-edge is-right${zone === 2 ? ' is-armed' : ''}`} aria-hidden>
                    <span className="fb-crit-badge"><Zap size={15} fill="currentColor" strokeWidth={2.2} /></span>
                  </div>

                  {/* 바닥에 새겨진 3개 발광 룬 표식 */}
                  <div className="fb-rune-floor" aria-hidden>
                    <div className={`fb-rune is-x${zone < 0 ? ' is-lit' : ''}${zone === -2 ? ' is-crit' : ''}`}>
                      <span className="fb-rune-glow" />
                      <span className="fb-rune-glyph">X</span>
                    </div>
                    <div className={`fb-rune is-mid${zone === 0 ? ' is-lit' : ''}`}>
                      <span className="fb-rune-glow" />
                      <span className="fb-rune-glyph fb-rune-hint">
                        <span className="fb-hint-orb">
                          <Lightbulb size={20} strokeWidth={2.3} />
                        </span>
                        <span className="fb-rune-hint-label">힌트</span>
                      </span>
                    </div>
                    <div className={`fb-rune is-o${zone > 0 ? ' is-lit' : ''}${zone === 2 ? ' is-crit' : ''}`}>
                      <span className="fb-rune-glow" />
                      <span className="fb-rune-glyph">O</span>
                    </div>
                  </div>

                  {/* 아메바 + 멈춰 있을 때 머리 위 [⚡ -1칸 Space / 🛡️ HP유지 Space / 💡 힌트 Space] + 양옆 좌우 화살표 */}
                  <div
                    className={`fb-player-anchor${isMoving ? ' is-moving' : ''}${isCritArmed && state.stage === 'question' ? ' is-crit-armed' : ''}${isBossHit ? ' is-lunge' : ''}${isDodge ? ' is-dodge' : ''}`}
                    style={{ left: `${posX}%` }}
                  >
                    {state.stage === 'question' && !isMoving && (
                      <button
                        type="button"
                        className={`fb-head-space tone-${zoneTone}${isCritArmed ? ' is-crit' : ''}`}
                        onClick={() => answerOx(zone)}
                        aria-label={
                          zone === -2
                            ? 'X 크리티컬 공격 — 보스 HP 1칸 감소 (Space)'
                            : zone === -1
                              ? 'X 일반 확인 — 보스 HP 유지 후 재출제 (Space)'
                              : zone === 2
                                ? 'O 크리티컬 공격 — 보스 HP 1칸 감소 (Space)'
                                : zone === 1
                                  ? 'O 일반 확인 — 보스 HP 유지 후 재출제 (Space)'
                                  : '힌트 보기 — 보스 HP 유지 후 재출제 (Space)'
                        }
                      >
                        {isCritArmed && (
                          <>
                            <Zap size={13} className="fb-head-icon" fill="currentColor" aria-hidden />
                            <span className="fb-head-label">-1칸</span>
                          </>
                        )}
                        {isSoftZone && (
                          <>
                            <Shield size={12} className="fb-head-icon" aria-hidden />
                            <span className="fb-head-label">HP유지</span>
                          </>
                        )}
                        {zone === 0 && (
                          <>
                            <Lightbulb size={13} className="fb-head-icon" aria-hidden />
                            <span className="fb-head-label">힌트</span>
                          </>
                        )}
                        <kbd>Space</kbd>
                      </button>
                    )}

                    {state.stage === 'question' && posX > MIN_POS_X + 2 && (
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
                          targetXRef.current = Math.max(MIN_POS_X + 2, posRef.current - 32);
                        }}
                        aria-label="왼쪽으로 이동"
                      >
                        <ChevronLeft size={18} aria-hidden />
                      </button>
                    )}

                    <div className="fb-player-sprite">
                      {isCritArmed && state.stage === 'question' && <span className="fb-crit-ring" aria-hidden />}
                      {isDodge && <span className="fb-dodge-bubble"><Lightbulb size={13} aria-hidden /></span>}
                      <AmoebaSprite size={58} facing={facing} moving={isMoving || isBossHit} />
                    </div>

                    {state.stage === 'question' && posX < MAX_POS_X - 2 && (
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
                          targetXRef.current = Math.min(MAX_POS_X - 2, posRef.current + 32);
                        }}
                        aria-label="오른쪽으로 이동"
                      >
                        <ChevronRight size={18} aria-hidden />
                      </button>
                    )}
                  </div>
                </div>

                {/* 답을 고르면 OX 바닥을 덮는 해설 패널 — Space로 다음 문제로 이동 */}
                {state.stage === 'feedback' && state.feedback && (
                  <div
                    className={`fb-explain-overlay${bubbleToneClass}`}
                    key={`explain-${state.totalAttempts}`}
                    role="region"
                    aria-live="polite"
                    aria-label={isDodge ? '문제 힌트' : '문제 해설'}
                  >
                    <div className="fb-explain-badges">
                      <span className={`fb-bubble-badge${isCritHit ? ' is-crit' : isSoftHit ? ' is-hit' : isDodge ? ' is-dodge' : ' is-wrong'}`}>
                        {fbKind === 'hit-fever'
                          ? '⚡ FEVER CRITICAL · -1칸'
                          : isCritHit
                            ? '⚡ CRITICAL · -1칸'
                            : isSoftHit
                              ? '정답 · HP 유지'
                              : isDodge
                                ? (<><Lightbulb size={12} aria-hidden /> 힌트</>)
                                : '오답 · HP 유지'}
                      </span>
                      {!isDodge && (
                        <span className={`fb-answer-chip is-${state.feedback.question.answer ? 'o' : 'x'}`}>
                          정답 {state.feedback.question.answer ? 'O' : 'X'}
                        </span>
                      )}
                      {isSoftHit && (
                        <span className="fb-explain-subtag">양끝 ⚡ 크리티컬로만 HP 감소 · {requeueLabel}</span>
                      )}
                      {isDodge && (
                        <span className="fb-explain-subtag">HP 유지 · {requeueLabel}</span>
                      )}
                      {isBossTaunt && (
                        <span className="fb-explain-subtag">{requeueLabel}</span>
                      )}
                      {isCritHit && state.feedback.comboAfter >= 2 && (
                        <span className="fb-fast-tag">⚡ {state.feedback.comboAfter} COMBO</span>
                      )}
                    </div>

                    <div className="fb-explain-main">
                      <p className="fb-explain-body">
                        {isDodge ? state.feedback.bossLine : state.feedback.question.explanation}
                      </p>
                      <button type="button" className="fb-primary-btn fb-explain-next" onClick={next}>
                        {state.queue.length === 0 ? '결과 보기' : '다음 문제'} <kbd className="fb-kbd">Space</kbd> <ArrowRight size={15} aria-hidden />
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
