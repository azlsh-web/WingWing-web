/**
 * 순수 고속 OX 대결 씬.
 * - 챕터·개념 위치에 맞춘 유기적 배경 풍경(EncounterBackdrop) 위에서 펼쳐진다.
 * - 동일한 크기의 X · 🛡️(힌트) · O 세 구역만 깔끔하게 배치하고, 불필요한 수식어(확실히/아마 등)를 쓰지 않는다.
 * - 아메바 캐릭터가 바닥을 뽈롱뽈롱 이동하며 공격하고, 상단 나가기 버튼·Esc로 언제든 페이드아웃하며 맵으로 돌아갈 수 있다.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, ArrowRight, Crown, Gift, RotateCcw, Shield, Swords, Zap } from 'lucide-react';
import { AmoebaSprite } from './AmoebaSprite';
import type { BiomeMotif } from './mapLayout';
import { EncounterBackdrop } from './SceneBackdrop';
import type { BattleSessionConfig } from './types';
import { useBattleEngine } from './useBattleEngine';
import './BossBattle.css';

type CleanZone = -2 | 0 | 2;

const GROUND_SPEED = 115;

function posToCleanZone(posX: number): CleanZone {
  if (posX < 36) return -2;
  if (posX > 64) return 2;
  return 0;
}

const ZONE_ACTION: Record<CleanZone, { label: string; tone: 'x' | 'mid' | 'o' }> = {
  '-2': { label: 'X 선택', tone: 'x' },
  0: { label: '힌트 보기', tone: 'mid' },
  2: { label: 'O 선택', tone: 'o' },
};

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
  const zone = posToCleanZone(posX);
  const activeAction = ZONE_ACTION[zone];

  useEffect(() => {
    if (state.stage === 'question') {
      posRef.current = 50;
    }
  }, [state.stage, roundKey]);

  useEffect(() => {
    if (state.stage !== 'feedback' || !state.feedback?.fastAdvance) return;
    const t = window.setTimeout(() => next(), 640);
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
        posRef.current = Math.max(12, Math.min(88, posRef.current + dir * GROUND_SPEED * dt));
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

  const chooseDirect = (targetZone: CleanZone) => {
    if (state.stage !== 'question') return;
    const targetX = targetZone === -2 ? 18 : targetZone === 2 ? 82 : 50;
    if (targetX !== posRef.current) setFacing(targetX < posRef.current ? 'left' : 'right');
    posRef.current = targetX;
    setPosState({ roundKey, x: targetX });
    answerOx(targetZone);
  };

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

  const setFromClientX = (clientX: number) => {
    const rect = groundRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = Math.max(12, Math.min(88, ((clientX - rect.left) / rect.width) * 100));
    if (Math.abs(pct - posRef.current) > 0.5) setFacing(pct < posRef.current ? 'left' : 'right');
    posRef.current = pct;
    setPosState({ roundKey, x: pct });
  };

  const handleGroundDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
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
          <div className={`fb-camera${cameraClass}`}>
            {/* 중앙 테두리 없는 누끼 보스 + HP · 콤보 · 데미지 · XP */}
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

            {/* 동일 크기의 깔끔한 X · 🛡️ · O 3구역 바닥 */}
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
                  <div className="fb-ground-zones">
                    <button
                      type="button"
                      className={`fb-gzone g-x${zone === -2 ? ' is-lit' : ''}`}
                      onClick={() => chooseDirect(-2)}
                      aria-label="X 선택"
                    >
                      <span>X</span>
                    </button>
                    <button
                      type="button"
                      className={`fb-gzone g-mid${zone === 0 ? ' is-lit' : ''}`}
                      onClick={() => chooseDirect(0)}
                      aria-label="힌트 보기"
                    >
                      <Shield size={20} aria-hidden />
                    </button>
                    <button
                      type="button"
                      className={`fb-gzone g-o${zone === 2 ? ' is-lit' : ''}`}
                      onClick={() => chooseDirect(2)}
                      aria-label="O 선택"
                    >
                      <span>O</span>
                    </button>
                  </div>

                  <div
                    className={`fb-player-sprite${isMoving ? ' is-run' : ''}${isBossHit ? ' is-lunge' : ''}${isDodge ? ' is-dodge' : ''}`}
                    style={{ left: `${posX}%` }}
                  >
                    {isDodge && <span className="fb-dodge-bubble"><Shield size={12} aria-hidden /></span>}
                    <AmoebaSprite size={56} facing={facing} moving={isMoving || isBossHit} />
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

        {/* 분리된 하단 대사창 */}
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
                <button
                  type="button"
                  className={`fb-fire-btn tone-${activeAction.tone}`}
                  onClick={() => answerOx(zone)}
                >
                  {activeAction.label} <kbd className="fb-kbd">Space</kbd>
                </button>
              </div>
            </>
          )}

          {state.stage === 'feedback' && state.feedback && (
            <>
              <div className="fb-vn-speaker-row">
                <span className={`fb-vn-speaker${isBossHit ? ' is-hit' : isDodge ? ' is-dodge' : ' is-wrong'}`}>
                  {isBossHit ? '정답' : isDodge ? '힌트' : '오답 · 다시 출제됨'}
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
