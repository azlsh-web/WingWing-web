/**
 * 고속 OX 대결 (폰·PC 공통 세로형 프레임)
 * - 불필요한 라벨(소보스/최상위 보스/50%/강공격/X쪽으로·O쪽으로)을 덜어내고,
 *   시각적 농도·크기로 확신 구간이 직관적으로 읽히는 연속 바닥(X · x · 🛡️ · o · O) 위를 치탁이 이동!
 * - 테두리 없는 누끼 보스 + 머리 위 HP 바 · ⚡ COMBO · -데미지 · +XP + 카메라 줌/쉐이크.
 * - 치탁 피격 연출 없이 보스만 아파하며, 하단 분리된 비주얼 노벨 대사창에서 도발·힌트 표시.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, ArrowRight, Crown, Gift, RotateCcw, Shield, Sparkles, Swords, X, Zap } from 'lucide-react';
import type { BattleSessionConfig, ConfidenceZone } from './types';
import { useBattleEngine } from './useBattleEngine';
import './BossBattle.css';

const GROUND_SPEED = 78; // % per second

function posToZone(pos: number): ConfidenceZone {
  if (pos < 22) return -2;
  if (pos < 40) return -1;
  if (pos <= 60) return 0;
  if (pos <= 78) return 1;
  return 2;
}

const ZONE_META: Record<ConfidenceZone, { action: string; tone: 'x-strong' | 'x-mild' | 'center' | 'o-mild' | 'o-strong' }> = {
  [-2]: { action: '확실히 X', tone: 'x-strong' },
  [-1]: { action: '아마 X', tone: 'x-mild' },
  [0]: { action: '힌트 보기', tone: 'center' },
  [1]: { action: '아마 O', tone: 'o-mild' },
  [2]: { action: '확실히 O', tone: 'o-strong' },
};

export function BossBattleView({
  config,
  onVictory,
  onClose,
  onNextNode,
}: {
  config: BattleSessionConfig;
  onVictory: (battleKey: string, maxCombo: number, lootId: string) => void;
  onClose: () => void;
  onNextNode?: () => void;
}) {
  const { state, answerOx, next, restart } = useBattleEngine(config);
  const posRef = useRef(50);
  const keysRef = useRef({ left: false, right: false });
  const currentQ = state.queue[0]?.question;
  const roundKey = `${state.stage}:${currentQ?.id ?? ''}:${state.totalAttempts}`;
  const [posState, setPosState] = useState({ roundKey, x: 50 });
  const posX = posState.roundKey === roundKey ? posState.x : 50;
  const [facing, setFacing] = useState<'left' | 'right'>('right');
  const [moving, setMoving] = useState(false);
  const isMoving = state.stage === 'question' && moving;

  const groundRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const reportedVictoryRef = useRef(false);

  const hpPct = Math.round((state.bossHp / state.bossMaxHp) * 100);
  const fever = state.combo >= 3;
  const zone = posToZone(posX);
  const activeMeta = ZONE_META[zone];

  useEffect(() => {
    if (state.stage === 'question') {
      posRef.current = 50;
    }
  }, [state.stage, roundKey]);

  useEffect(() => {
    if (state.stage !== 'feedback' || !state.feedback?.fastAdvance) return;
    const ms = state.feedback.kind === 'hit-half' ? 800 : 620;
    const t = window.setTimeout(() => next(), ms);
    return () => window.clearTimeout(t);
  }, [state.stage, state.feedback, next]);

  useEffect(() => {
    if (state.stage === 'victory' && !reportedVictoryRef.current) {
      reportedVictoryRef.current = true;
      onVictory(config.battleKey, state.maxCombo, config.loot.id);
    }
    if (state.stage === 'question') reportedVictoryRef.current = false;
  }, [state.stage, state.maxCombo, config.battleKey, config.loot.id, onVictory]);

  useEffect(() => {
    if (state.stage !== 'question') {
      keysRef.current = { left: false, right: false };
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const dir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
      if (dir !== 0) {
        posRef.current = Math.max(6, Math.min(94, posRef.current + dir * GROUND_SPEED * dt));
        setFacing(dir < 0 ? 'left' : 'right');
        setPosState({ roundKey, x: posRef.current });
        setMoving(true);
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

  const setFromClientX = (clientX: number) => {
    const rect = groundRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = Math.max(6, Math.min(94, ((clientX - rect.left) / rect.width) * 100));
    if (Math.abs(pct - posRef.current) > 0.5) setFacing(pct < posRef.current ? 'left' : 'right');
    posRef.current = pct;
    setPosState({ roundKey, x: pct });
  };

  const handleGroundDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setFromClientX(e.clientX);
  };
  const handleGroundMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    setFromClientX(e.clientX);
  };
  const handleGroundUp = () => { draggingRef.current = false; };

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
        : '';

  return (
    <div className="fb-backdrop" role="dialog" aria-modal="true" aria-label={`${config.bossName} OX 대결`}>
      <div className="fb-phone-frame">
        <header className="fb-hud">
          <div className="fb-hud-left">
            <span className={`fb-kind-icon${config.kind === 'chapter-boss' ? ' is-final' : ''}`} aria-hidden>
              {config.kind === 'chapter-boss' ? <Crown size={16} /> : <Swords size={15} />}
            </span>
            <h2 className="fb-hud-title">{config.title}</h2>
          </div>
          <div className="fb-hud-right">
            <span className="fb-remain-pill">{state.queue.length}문항 남음</span>
            <button type="button" className="fb-close" onClick={onClose} aria-label="전투 닫기">
              <X size={17} aria-hidden />
            </button>
          </div>
        </header>

        {/* 위쪽: 게임 아레나 */}
        <section className={`fb-game-window${fever ? ' is-fever-border' : ''}`}>
          <div className={`fb-camera${cameraClass}`}>
            <div className="fb-arena-bg" aria-hidden />

            {/* 중앙 테두리 없는 누끼 보스 + HP · 콤보 · 데미지 · XP */}
            <div className="fb-boss-stage">
              {state.stage === 'feedback' && state.feedback && isBossHit && (
                <div className={`fb-overhead-pop${fbKind === 'hit-fever' ? ' is-fever' : ''}`} key={state.totalAttempts}>
                  {state.feedback.comboAfter >= 2 && (
                    <span className="fb-overhead-combo"><Zap size={15} aria-hidden /> {state.feedback.comboAfter} COMBO!</span>
                  )}
                  <span className="fb-overhead-dmg">-{state.feedback.damage}</span>
                  <span className="fb-overhead-xp">+{fbKind === 'hit-fever' ? 50 : fbKind === 'hit-full' ? 25 : 10} XP</span>
                </div>
              )}

              <div className="fb-boss-head-hud">
                <span className="fb-boss-overhead-name">{config.bossName}</span>
                <div className="fb-overhead-hp">
                  <div className="fb-overhead-hp-fill" style={{ width: `${hpPct}%` }} />
                </div>
              </div>

              <div
                className={`fb-boss-sprite${isBossHit ? ' is-hit' : ''}${isBossTaunt ? ' is-taunt' : ''}${state.stage === 'victory' ? ' is-defeated' : ''}`}
                style={{ '--boss-accent': config.themeColor } as CSSProperties}
              >
                <div className="fb-boss-aura" aria-hidden />
                {config.avatarUrl ? (
                  <img src={config.avatarUrl} alt={config.bossName} />
                ) : (
                  <span className="fb-boss-emoji" aria-hidden>{config.avatarEmoji}</span>
                )}
                {isBossHit && <div className="fb-bolt-fx" aria-hidden><Zap size={42} /></div>}
              </div>
              <div className="fb-boss-pedestal" aria-hidden />
            </div>

            {/* 연속 OX 바닥: 시각적 강약(X · x · 🛡️ · o · O)만으로 확신 정도 표현 */}
            {state.stage !== 'victory' && (
              <div className="fb-floor-zone">
                <div
                  ref={groundRef}
                  className="fb-ground-field"
                  onPointerDown={handleGroundDown}
                  onPointerMove={handleGroundMove}
                  onPointerUp={handleGroundUp}
                  onPointerCancel={handleGroundUp}
                >
                  <div className="fb-ground-zones" aria-hidden>
                    <div className={`fb-gzone g-x2${zone === -2 ? ' is-lit' : ''}`}><span className="is-bold">X</span></div>
                    <div className={`fb-gzone g-x1${zone === -1 ? ' is-lit' : ''}`}><span className="is-soft">x</span></div>
                    <div className={`fb-gzone g-mid${zone === 0 ? ' is-lit' : ''}`}><Shield size={16} /></div>
                    <div className={`fb-gzone g-o1${zone === 1 ? ' is-lit' : ''}`}><span className="is-soft">o</span></div>
                    <div className={`fb-gzone g-o2${zone === 2 ? ' is-lit' : ''}`}><span className="is-bold">O</span></div>
                  </div>

                  <div
                    className={`fb-player-sprite${isMoving ? ' is-run' : ''}${isBossHit ? ' is-lunge' : ''}${isDodge ? ' is-dodge' : ''}${facing === 'left' ? ' is-left' : ''}`}
                    style={{ left: `${posX}%` }}
                  >
                    {isDodge && <span className="fb-dodge-bubble"><Shield size={12} aria-hidden /></span>}
                    <img src="/pets/chitak.webp" alt="치탁" width={54} height={54} />
                  </div>
                </div>
              </div>
            )}

            {state.stage === 'victory' && (
              <div className="fb-loot-drop">
                <div className="fb-loot-badge"><Gift size={15} aria-hidden /> 도감에 전리품 획득!</div>
                <div className={`fb-loot-card rarity-${config.loot.rarity}`}>
                  <div className="fb-loot-emoji" aria-hidden>{config.loot.emoji}</div>
                  <strong>{config.loot.name}</strong>
                  <p>{config.loot.summary}</p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 분리된 하단 비주얼 노벨 대사창 */}
        <section className="fb-vn-panel" aria-live="polite">
          {state.stage === 'question' && currentQ && (
            <>
              <div className="fb-vn-speaker-row">
                <span className="fb-vn-speaker">{config.bossName}</span>
                {state.combo >= 2 && <span className="fb-fast-tag">⚡ {state.combo} COMBO</span>}
              </div>
              <p className="fb-vn-text">{currentQ.prompt}</p>
              <div className="fb-vn-controls">
                <div className="fb-dpad-mini">
                  <button
                    type="button"
                    className="fb-step-btn"
                    onPointerDown={() => { keysRef.current.left = true; }}
                    onPointerUp={() => { keysRef.current.left = false; }}
                    onPointerLeave={() => { keysRef.current.left = false; }}
                    aria-label="왼쪽 이동"
                  >
                    <ArrowLeft size={16} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="fb-step-btn"
                    onPointerDown={() => { keysRef.current.right = true; }}
                    onPointerUp={() => { keysRef.current.right = false; }}
                    onPointerLeave={() => { keysRef.current.right = false; }}
                    aria-label="오른쪽 이동"
                  >
                    <ArrowRight size={16} aria-hidden />
                  </button>
                </div>
                <button type="button" className={`fb-fire-btn tone-${activeMeta.tone}`} onClick={() => answerOx(zone)}>
                  {activeMeta.action} <kbd className="fb-kbd">Space</kbd>
                </button>
              </div>
            </>
          )}

          {state.stage === 'feedback' && state.feedback && (
            <>
              <div className="fb-vn-speaker-row">
                <span className={`fb-vn-speaker${isBossTaunt ? ' is-taunt' : isDodge ? ' is-hint' : ' is-hit'}`}>
                  {config.bossName}
                </span>
                {state.feedback.fastAdvance && <span className="fb-fast-tag">⚡ 다음으로…</span>}
              </div>
              <p className="fb-vn-text">“{state.feedback.bossLine}”</p>
              {!state.feedback.fastAdvance && (
                <>
                  <div className="fb-vn-explain"><b>핵심</b> {state.feedback.explanation}</div>
                  <div className="fb-vn-actions">
                    <button type="button" className="fb-primary-btn" onClick={next}>
                      다음 <ArrowRight size={15} aria-hidden />
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {state.stage === 'victory' && (
            <>
              <div className="fb-vn-speaker-row">
                <span className="fb-vn-speaker is-clear"><Sparkles size={13} aria-hidden /> {config.bossName} 처치!</span>
                <span className="fb-vn-pos-tag">최고 ⚡{state.maxCombo} 콤보</span>
              </div>
              <p className="fb-vn-text">“{config.defeatLine}”</p>
              {reviewList.length > 0 && (
                <div className="fb-vn-review">
                  <b>헷갈렸던 포인트 ({reviewList.length})</b>
                  <ul>
                    {reviewList.slice(0, 3).map((r, i) => (
                      <li key={i}><span>[{r.tags.join('/')}]</span> {r.explanation}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="fb-vn-actions">
                <button type="button" className="fb-ghost-btn" onClick={restart}>
                  <RotateCcw size={14} aria-hidden /> 다시
                </button>
                <button type="button" className="fb-primary-btn" onClick={onNextNode ?? onClose}>
                  맵으로 <ArrowRight size={15} aria-hidden />
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
