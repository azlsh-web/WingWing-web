/**
 * 순수 고속 OX 대결 씬 (게임 타격감 + 상황 맞춤 바닥 룬 UI + 플레이어 머리 위 [Space] · 양옆 이동 화살표).
 * - 바닥을 클릭하면 바로 공격하지 않고 아메바가 그 자리로 부드럽게 이동한다.
 * - 아메바가 멈춰 서 있으면 머리 위에 [Space] 안내가 뜨고, 양옆에는 은은한 좌우 이동 화살표가 따라다닌다.
 * - 공격 적중 시 에너지 빔, 화이트 히트스톱 플래시, 대각선 베기, 충격파, 불꽃 파편, 2단 잔상 HP바, 카메라 진동, 타격 효과음이 함께 터진다.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Crown, Gift, RotateCcw, Shield, Swords, Zap } from 'lucide-react';
import { AmoebaSprite } from './AmoebaSprite';
import { playHintSfx, playHitSfx, playVictorySfx, playWrongSfx } from './battleSfx';
import type { BiomeMotif } from './mapLayout';
import { EncounterBackdrop } from './SceneBackdrop';
import type { BattleSessionConfig } from './types';
import { useBattleEngine } from './useBattleEngine';
import './BossBattle.css';

type CleanZone = -2 | 0 | 2;

const GROUND_SPEED = 58;
const SPARK_ANGLES = [15, 58, 104, 146, 196, 238, 286, 332];

function posToCleanZone(posX: number): CleanZone {
  if (posX < 36) return -2;
  if (posX > 64) return 2;
  return 0;
}

export function BossBattleView({
  config,
  chapterNumber = 7,
  motif,
  onVictory,
  onClose,
  onNextNode,
}: {
  config: BattleSessionConfig;
  chapterNumber?: number;
  motif?: BiomeMotif;
  onVictory: (battleKey: string, maxCombo: number, lootId: string) => void;
  onClose: () => void;
  onNextNode?: () => void;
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

  // 2단 잔상 HP 바 (피격 직후 잠깐 멈췄다가 부드럽게 깎임)
  const hpPct = Math.round((state.bossHp / state.bossMaxHp) * 100);
  const [trailHpPct, setTrailHpPct] = useState(100);
  useEffect(() => {
    const t = window.setTimeout(() => setTrailHpPct(hpPct), 210);
    return () => window.clearTimeout(t);
  }, [hpPct]);

  const groundRef = useRef<HTMLDivElement>(null);
  const reportedVictoryRef = useRef(false);
  const lastFeedbackSfxRef = useRef<number>(-1);

  const fever = state.combo >= 3;
  const zone = posToCleanZone(posX);

  useEffect(() => {
    if (state.stage === 'question') {
      posRef.current = 50;
      targetXRef.current = null;
    }
  }, [state.stage, roundKey]);

  // 타격감 효과음 (정답/피버/오답/힌트/승리)
  useEffect(() => {
    if (state.stage === 'feedback' && state.feedback && lastFeedbackSfxRef.current !== state.totalAttempts) {
      lastFeedbackSfxRef.current = state.totalAttempts;
      const k = state.feedback.kind;
      if (k === 'hit-full' || k === 'hit-fever' || k === 'hit-half') {
        playHitSfx(state.feedback.comboAfter, k === 'hit-fever');
      } else if (k === 'dodge') {
        playHintSfx();
      } else {
        playWrongSfx();
      }
    }
  }, [state.stage, state.feedback, state.totalAttempts]);

  useEffect(() => {
    if (state.stage !== 'feedback' || !state.feedback?.fastAdvance) return;
    const t = window.setTimeout(() => next(), 680);
    return () => window.clearTimeout(t);
  }, [state.stage, state.feedback, next]);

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
        posRef.current = Math.max(14, Math.min(86, posRef.current + keyDir * GROUND_SPEED * dt));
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
          posRef.current = Math.max(14, Math.min(86, posRef.current + dir * step));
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
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (state.stage === 'feedback') {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); next(); }
        return;
      }
      if (state.stage === 'question') {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); keysRef.current.left = true; }
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); keysRef.current.right = true; }
        else if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          targetXRef.current = null;
          answerOx(posToCleanZone(posRef.current));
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

  // 바닥 클릭 = 거기로 이동만 한다 (바로 공격 X!)
  const handleGroundPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (state.stage !== 'question') return;
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = groundRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = Math.max(14, Math.min(86, ((e.clientX - rect.left) / rect.width) * 100));
    targetXRef.current = pct;
  };

  const reviewList = Object.values(state.reviewNotes);
  const fbKind = state.stage === 'feedback' ? state.feedback?.kind : null;
  const isBossHit = fbKind === 'hit-full' || fbKind === 'hit-fever' || fbKind === 'hit-half';
  const isBossTaunt = fbKind === 'wrong-strong' || fbKind === 'wrong-mild';
  const isDodge = fbKind === 'dodge';

  const cameraClass =
    fbKind === 'hit-fever'
      ? ' cam-fever-zoom'
      : isBossHit
        ? ' cam-hit-zoom'
        : isBossTaunt
          ? ' cam-wrong-shake'
          : '';

  const zoneTone = zone === -2 ? 'x' : zone === 2 ? 'o' : 'mid';
  const strikeAngle = Math.atan2(-230, (50 - posX) * 6.4) * (180 / Math.PI) + 90;

  return (
    <div className="fb-backdrop" role="dialog" aria-modal="true" aria-label={`${config.bossName} OX 대결`}>
      <EncounterBackdrop chapterNumber={chapterNumber} motif={motif} mood="battle" />

      <div className="fb-scene-shell">
        <header className="fb-hud">
          <button type="button" className="fb-exit-btn" onClick={onClose}>
            <ArrowLeft size={16} aria-hidden />
            <span>맵으로 나가기</span>
          </button>

          <div className="fb-hud-center">
            <span className={`fb-kind-icon${config.kind === 'chapter-boss' ? ' is-final' : ''}`} aria-hidden>
              {config.kind === 'chapter-boss' ? <Crown size={15} /> : <Swords size={14} />}
            </span>
            <h2 className="fb-hud-title">{config.title}</h2>
          </div>

          <span className="fb-remain-pill">{state.queue.length}문항 남음</span>
        </header>

        {/* 중앙 게임 아레나 */}
        <section className={`fb-game-window${fever ? ' is-fever-border' : ''}`}>
          {/* 적중 순간 전체 임팩트 플래시 */}
          {state.stage === 'feedback' && isBossHit && (
            <div className={`fb-impact-flash${fbKind === 'hit-fever' ? ' is-fever' : ''}`} key={`flash-${state.totalAttempts}`} aria-hidden />
          )}

          <div className={`fb-camera${cameraClass}`} key={`cam-${isBossHit || isBossTaunt ? state.totalAttempts : 'idle'}`}>
            {/* 보스 무대 + 타격 이펙트(충격파·대각선 베기·불꽃 파편·2단 잔상 HP바) */}
            <div className="fb-boss-stage">
              {state.stage === 'feedback' && state.feedback && isBossHit && (
                <div className={`fb-overhead-pop${fbKind === 'hit-fever' ? ' is-fever' : ''}`} key={state.totalAttempts}>
                  {state.feedback.comboAfter >= 2 && (
                    <span className="fb-overhead-combo"><Zap size={15} aria-hidden /> {state.feedback.comboAfter} COMBO!</span>
                  )}
                  <span className="fb-overhead-dmg">-{state.feedback.damage}</span>
                  <span className="fb-overhead-xp">+{fbKind === 'hit-fever' ? 50 : 25} XP</span>
                </div>
              )}

              <div className="fb-boss-head-hud">
                <span className="fb-boss-overhead-name">{config.bossName}</span>
                <div className="fb-overhead-hp">
                  <div className="fb-overhead-hp-trail" style={{ width: `${trailHpPct}%` }} />
                  <div className="fb-overhead-hp-fill" style={{ width: `${hpPct}%` }} />
                </div>
              </div>

              <div
                className={`fb-boss-sprite${isBossHit ? ' is-hit' : ''}${fbKind === 'hit-fever' ? ' is-fever-hit' : ''}${isBossTaunt ? ' is-taunt' : ''}${state.stage === 'victory' ? ' is-defeated' : ''}`}
                style={{ '--boss-accent': config.themeColor } as CSSProperties}
              >
                <div className="fb-boss-aura" aria-hidden />
                {config.avatarUrl ? (
                  <img src={config.avatarUrl} alt={config.bossName} />
                ) : (
                  <span className="fb-boss-emoji" aria-hidden>{config.avatarEmoji}</span>
                )}

                {/* 적중 타격감 VFX: 충격파 링 + 크로스 슬래시 + 8방향 불꽃 파편 */}
                {isBossHit && (
                  <div className="fb-hit-vfx" key={`vfx-${state.totalAttempts}`} aria-hidden>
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
            </div>

            {/* 아메바 → 보스 에너지 타격 빔 */}
            {state.stage === 'feedback' && isBossHit && (
              <div
                className={`fb-strike-beam${fbKind === 'hit-fever' ? ' is-fever' : ''}`}
                key={`beam-${state.totalAttempts}`}
                style={{ left: `${posX}%`, '--beam-rot': `${strikeAngle}deg` } as CSSProperties}
                aria-hidden
              />
            )}

            {/* 상황 맞춤 성소 바닥 (버튼 박스 대신 바닥에 새겨진 발광 룬 X · 🛡️ · O · 클릭 시 이동만!) */}
            {state.stage !== 'victory' && (
              <div className="fb-floor-zone">
                <div
                  ref={groundRef}
                  className={`fb-ground-field tone-${zoneTone}`}
                  onPointerDown={handleGroundPointerDown}
                  role="region"
                  aria-label="전투 바닥 (클릭하거나 방향키로 X·방어·O 위치로 이동 후 Space로 공격)"
                >
                  {/* 바닥에 은은히 새겨진 3개 룬 표식 (버튼 박스 X) */}
                  <div className="fb-rune-floor" aria-hidden>
                    <div className={`fb-rune is-x${zone === -2 ? ' is-lit' : ''}`}>
                      <span className="fb-rune-glow" />
                      <span className="fb-rune-glyph">X</span>
                    </div>
                    <div className={`fb-rune is-mid${zone === 0 ? ' is-lit' : ''}`}>
                      <span className="fb-rune-glow" />
                      <span className="fb-rune-glyph"><Shield size={22} /></span>
                    </div>
                    <div className={`fb-rune is-o${zone === 2 ? ' is-lit' : ''}`}>
                      <span className="fb-rune-glow" />
                      <span className="fb-rune-glyph">O</span>
                    </div>
                  </div>

                  {/* 아메바 + 멈춰 있을 때 머리 위 [Space] + 양옆 은은한 좌우 이동 화살표 */}
                  <div
                    className={`fb-player-anchor${isMoving ? ' is-moving' : ''}${isBossHit ? ' is-lunge' : ''}${isDodge ? ' is-dodge' : ''}`}
                    style={{ left: `${posX}%` }}
                  >
                    {state.stage === 'question' && !isMoving && (
                      <button
                        type="button"
                        className={`fb-head-space tone-${zoneTone}`}
                        onClick={() => answerOx(zone)}
                        aria-label={zone === -2 ? 'X로 공격 (Space)' : zone === 2 ? 'O로 공격 (Space)' : '힌트 보기 (Space)'}
                      >
                        <kbd>Space</kbd>
                      </button>
                    )}

                    {state.stage === 'question' && posX > 18 && (
                      <button
                        type="button"
                        className="fb-side-arrow is-left"
                        onPointerDown={(e) => { e.stopPropagation(); targetXRef.current = null; keysRef.current.left = true; }}
                        onPointerUp={() => { keysRef.current.left = false; }}
                        onPointerLeave={() => { keysRef.current.left = false; }}
                        onPointerCancel={() => { keysRef.current.left = false; }}
                        onClick={(e) => { e.stopPropagation(); targetXRef.current = Math.max(18, posRef.current - 28); }}
                        aria-label="왼쪽으로 이동"
                      >
                        <ChevronLeft size={18} aria-hidden />
                      </button>
                    )}

                    <div className="fb-player-sprite">
                      {isDodge && <span className="fb-dodge-bubble"><Shield size={12} aria-hidden /></span>}
                      <AmoebaSprite size={58} facing={facing} moving={isMoving || isBossHit} />
                    </div>

                    {state.stage === 'question' && posX < 82 && (
                      <button
                        type="button"
                        className="fb-side-arrow is-right"
                        onPointerDown={(e) => { e.stopPropagation(); targetXRef.current = null; keysRef.current.right = true; }}
                        onPointerUp={() => { keysRef.current.right = false; }}
                        onPointerLeave={() => { keysRef.current.right = false; }}
                        onPointerCancel={() => { keysRef.current.right = false; }}
                        onClick={(e) => { e.stopPropagation(); targetXRef.current = Math.min(82, posRef.current + 28); }}
                        aria-label="오른쪽으로 이동"
                      >
                        <ChevronRight size={18} aria-hidden />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {state.stage === 'victory' && (
              <div className="fb-loot-drop">
                <div className="fb-loot-badge"><Gift size={15} aria-hidden /> 도감에 전리품 획득</div>
                <div className={`fb-loot-card rarity-${config.loot.rarity}`}>
                  <div className="fb-loot-emoji" aria-hidden>{config.loot.emoji}</div>
                  <strong>{config.loot.name}</strong>
                  <p>{config.loot.summary}</p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 깔끔한 하단 대사창 (별도 좌우/공격 버튼 제거 → 대사 집중!) */}
        <section className="fb-vn-panel" aria-live="polite">
          {state.stage === 'question' && currentQ && (
            <>
              <div className="fb-vn-speaker-row">
                <span className="fb-vn-speaker">{config.bossName}</span>
                {state.combo >= 2 && <span className="fb-fast-tag">⚡ {state.combo} COMBO</span>}
              </div>
              <p className="fb-vn-text">{currentQ.prompt}</p>
            </>
          )}

          {state.stage === 'feedback' && state.feedback && (
            <>
              <div className="fb-vn-speaker-row">
                <span className={`fb-vn-speaker${isBossHit ? ' is-hit' : isDodge ? ' is-dodge' : ' is-wrong'}`}>
                  {isBossHit ? '적중!' : isDodge ? '힌트' : '오답 · 다시 출제됨'}
                </span>
                {state.feedback.fastAdvance && <span className="fb-fast-tag">자동 전환</span>}
              </div>
              <p className="fb-vn-text">{state.feedback.bossLine}</p>
              {!isDodge && (
                <p className="fb-vn-explain">
                  <strong>정답 {state.feedback.question.answer ? 'O' : 'X'}</strong> · {state.feedback.question.explanation}
                </p>
              )}
              {!state.feedback.fastAdvance && (
                <div className="fb-vn-controls is-end">
                  <button type="button" className="fb-primary-btn" onClick={next}>
                    다음 문항 <ArrowRight size={15} aria-hidden />
                  </button>
                </div>
              )}
            </>
          )}

          {state.stage === 'victory' && (
            <>
              <div className="fb-vn-speaker-row">
                <span className="fb-vn-speaker is-win">승리 · 최고 {state.maxCombo} 콤보</span>
              </div>
              <p className="fb-vn-text">{config.defeatLine}</p>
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
              <div className="fb-vn-controls is-end">
                <button type="button" className="fb-ghost-btn" onClick={restart}>
                  <RotateCcw size={14} aria-hidden /> 다시 도전
                </button>
                <button type="button" className="fb-ghost-btn" onClick={onClose}>
                  <ArrowLeft size={14} aria-hidden /> 맵으로 나가기
                </button>
                {onNextNode && (
                  <button type="button" className="fb-primary-btn" onClick={onNextNode}>
                    다음 개념 <ArrowRight size={15} aria-hidden />
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
