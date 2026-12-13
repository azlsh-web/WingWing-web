/**
 * 순수 고속 OX 대결 씬:
 * - 문제가 보스 말풍선(.fb-boss-bubble)으로 직접 떠서 보스가 문제를 내는 느낌을 살린다.
 * - 바닥은 원근으로 멀어지는 5레인(O⚡ · O · 💡 · X · X⚡). O가 왼쪽, X가 오른쪽.
 * - "체력 유지·재출제" 같은 설명 글자 없이, 체력바 예고(깎일 만큼 깜빡임)·타일 색·VFX로만 상황을 보여 준다.
 * - 체력바 한 칸 = 개념 하나. 크리티컬은 남은 칸을 한 번에, 그냥 정답은 1/3칸씩 깎는다.
 * - 개념마다 처음 고른 답은 기억 단계에 남고(useBattleMemory), 결과 화면에서 단계 변화와 다음 복습 때를 보여 준다.
 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, Lightbulb, RotateCcw, Shield, Trophy, Zap } from 'lucide-react';
import { AmoebaSprite } from './AmoebaSprite';
import { playHintSfx, playHitSfx, playVictorySfx, playWrongSfx } from './battleSfx';
import { GameAvatar } from './GameAvatar';
import type { BiomeMotif } from './mapLayout';
import { dueLabel, MAX_BOX, memoryState, type MemoryChange } from './memory';
import { MemoryPips } from './MemoryPips';
import { EncounterBackdrop } from './SceneBackdrop';
import { LANE_ZONES, MAX_POS_X, MIN_POS_X, laneCenter, laneIndexAt, posToZone } from './oxLanes';
import type { BattleSessionConfig, ConfidenceZone } from './types';
import { SEGMENT_HP, buildVictoryReviewItems, getOxDamage, healthBarCells, useBattleEngine } from './useBattleEngine';
import { useBattleAttempts } from './useBattleAttempts';
import { useBattleMemory } from './useBattleMemory';
import { playSfx, useBgmClaim } from '../../sound/audio';
import { Markdown } from '../../../../ui';
import './BossBattle.css';

const GROUND_SPEED = 58;
const SPARK_ANGLES = [0, 24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 264, 288, 312, 336];
const SHARD_COUNT = 8;
const SPEED_LINES = 18;
/** 결과 화면에서 기본으로 펼칠 '다시 볼 개념' 수 (초과 시 더 보기 버튼) */
const REVIEW_PREVIEW_LIMIT = 3;
/** 결과 화면에서 기본으로 펼칠 '기억 단계' 줄 수 */
const MEMORY_PREVIEW_LIMIT = 5;

/** 이번 전투가 그 개념의 기억 단계를 어떻게 바꿨는지 한마디로 */
function memoryNote(change: MemoryChange): { tone: 'up' | 'same' | 'down'; text: string } {
  const before = change.before?.box ?? 0;
  if (change.outcome === 'sure-wrong') return { tone: 'down', text: '확신하고 틀림' };
  if (change.outcome === 'unsure-wrong') return { tone: 'down', text: '틀림' };
  if (change.outcome === 'hint') return { tone: 'down', text: '힌트 봄' };
  if (change.after.box > before) return { tone: 'up', text: before > 0 ? '한 단계 위로' : change.after.box > 1 ? '기억하고 있었어요' : '첫 기억' };
  if (change.outcome === 'unsure-right') return { tone: 'same', text: '애매하게 맞힘' };
  if (before === MAX_BOX && change.before && change.after.dueAt > change.before.dueAt) return { tone: 'same', text: '가장 높은 단계 유지' };
  return { tone: 'same', text: '복습 때 전이라 그대로' };
}
const MEMORY_TONE_ORDER = { down: 0, same: 1, up: 2 } as const;
/** '다음 문제' 키를 누른 뒤 이 시간 안의 같은 키는 가운데 칸 선택으로 치지 않는다 */
const KEY_REPEAT_GUARD_MS = 400;

function zoneTone(zone: ConfidenceZone): 'o' | 'x' | 'mid' {
  return zone > 0 ? 'o' : zone < 0 ? 'x' : 'mid';
}

export function BossBattleView({
  config,
  chapterNumber: requestedChapter,
  motif,
  portraitUrl,
  landscapeUrl,
  examAt,
  readableNodeIds,
  onReadConcept,
  onContinue,
  continueLabel,
  onVictory,
  onClose,
}: {
  config: BattleSessionConfig;
  chapterNumber?: number;
  motif?: BiomeMotif;
  portraitUrl?: string;
  landscapeUrl?: string;
  /** 시험 시각 (ms). 가까울수록 복습 간격을 줄인다 */
  examAt?: number;
  /** 결과 화면에서 '개념 읽기'로 바로 열 수 있는 개념 (지금 맵에 게시판이 있는 것) */
  readableNodeIds?: ReadonlySet<string>;
  onReadConcept?: (nodeId: string) => void;
  /** 복습할 개념이 더 남았을 때 바로 다음 판으로 */
  onContinue?: () => void;
  continueLabel?: string;
  onVictory: (battleKey: string, maxCombo: number) => void;
  onClose: () => void;
}) {
  const { state, answerOx, next, restart } = useBattleEngine(config);
  // 이번 판의 칸별 개념 (몹은 같은 개념이 여러 칸) — 맞힌 결과는 그 개념의 칸을 다 답한 뒤에 기억에 남긴다
  const roundNodeIds = useMemo(() => {
    const nodeOf = new Map(config.questions.map((question) => [question.id, question.nodeId]));
    return state.roundQuestionIds.map((id) => nodeOf.get(id) ?? id);
  }, [config.questions, state.roundQuestionIds]);
  const { changes: memoryChanges, at: memoryOpenedAt, rebase: rebaseMemory } = useBattleMemory(state.firstAnswers, roundNodeIds, examAt, state.seenAnswers);
  // '다음 복습 n분 뒤'는 마지막으로 답한 때부터 센다
  const memoryAt = state.firstAnswers.reduce((latest, answer) => Math.max(latest, answer.at ?? latest), memoryOpenedAt);
  const chapterFromKey = Number(config.battleKey.match(/^chapter:(\d+)/)?.[1]);
  const chapterNumber = requestedChapter ?? (chapterFromKey || 7);
  const posRef = useRef(50);
  const targetXRef = useRef<number | null>(null);
  const keysRef = useRef({ left: false, right: false });
  /** 키보드로 '다음 문제'를 누른 시각 — 같은 키를 연달아 눌러 가운데 힌트 칸이 실수로 열리지 않게 한다 */
  const keyNextAtRef = useRef(0);

  const currentItem = state.queue[0];
  const currentQ = currentItem?.question;
  const feedback = state.stage === 'feedback' ? state.feedback : null;
  const resetAttempts = useBattleAttempts(feedback);
  const roundKey = `${state.stage}:${currentQ?.id ?? ''}:${state.totalAttempts}`;
  const [posState, setPosState] = useState({ roundKey, x: 50 });
  // 해설 단계에서는 고른 레인 위에 아메바를 그대로 세워 둔다
  const posX = feedback
    ? laneCenter(LANE_ZONES.indexOf(feedback.zone))
    : posState.roundKey === roundKey ? posState.x : 50;
  const [facing, setFacing] = useState<'left' | 'right'>('right');
  const [moving, setMoving] = useState(false);
  const [showAllReview, setShowAllReview] = useState(false);
  const [showAllMemory, setShowAllMemory] = useState(false);
  const isMoving = state.stage === 'question' && moving;

  // 2단 잔상 HP 바 (피격 직후 잠깐 멈췄다가 부드럽게 깎임; 재도전 시엔 즉시 복구)
  const totalSegments = Math.max(1, state.totalSegments);
  // 칸마다 자기 개념 체력만 그린다. 깎임·예고·잔상은 지금 개념 칸(focusIndex) 안에서만 보인다.
  const { hps: segHps, focusIndex } = healthBarCells(state);
  const [trailHp, setTrailHp] = useState(state.bossHp);
  const trailLag = Math.max(0, trailHp - state.bossHp);
  useEffect(() => {
    if (trailHp === state.bossHp) return;
    const t = window.setTimeout(() => setTrailHp(state.bossHp), trailHp < state.bossHp ? 0 : 260);
    return () => window.clearTimeout(t);
  }, [state.bossHp, trailHp]);

  const groundRef = useRef<HTMLDivElement>(null);
  const pedestalRef = useRef<HTMLDivElement>(null);
  const gradId = useId().replace(/:/g, '');
  // 소실점 = 보스 발밑. 바닥 위쪽 끝에서 보스 받침까지의 거리를 재서 레인이 그쪽으로 모이게 한다.
  const [floorGeo, setFloorGeo] = useState({ fieldH: 150, gap: 220 });
  const reportedVictoryRef = useRef(false);
  const lastFeedbackSfxRef = useRef<number>(-1);
  // 배경 음악: 대결 중엔 ⚙️ '문제 풀기' 곡, 이기면 '대결 결과' 곡. 맵으로 나가면 원래 곡으로 돌아간다
  useBgmClaim(state.stage === 'victory' ? 'result' : 'solve');

  const zone = feedback ? feedback.zone : posToZone(posX);
  const activeLane = LANE_ZONES.indexOf(zone);
  const isCritArmed = state.stage === 'question' && (zone === -2 || zone === 2);
  // 체력바 예고: 지금 자리에서 맞히면 깎일 만큼을 깜빡여 보여 준다 (크리티컬 = 남은 칸 전부, 그냥 정답 = 1/3칸)
  const previewDamage = state.stage === 'question' && currentItem && zone !== 0
    ? getOxDamage(currentItem, zone === -2 || zone === 2)
    : 0;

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
      // ⚙️ '대결 승리' 칸의 소리. 소리 파일을 못 틀면(파일 주소가 없는 환경 등) 합성 팡파르로 — 둘 다 소리 스위치를 따른다
      if (!playSfx('done')) playVictorySfx();
      onVictory(config.battleKey, state.maxCombo);
    }
    if (state.stage === 'question') reportedVictoryRef.current = false;
  }, [state.stage, state.maxCombo, config.battleKey, onVictory]);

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
          (onContinue ?? onClose)();
        }
        return;
      }
      if (state.stage === 'feedback') {
        if (e.target instanceof Element && e.target.closest('.learn-hint summary')) return;
        if (isSpaceKey(e) || e.key === 'Enter') {
          e.preventDefault();
          if (e.repeat) return;
          keyNextAtRef.current = e.timeStamp;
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
          // 문제는 가운데(힌트) 칸에서 시작한다. '다음 문제' 직후의 연타는 힌트로 치지 않는다 (힌트는 기억 단계를 내린다)
          if (posToZone(posRef.current) === 0 && e.timeStamp - keyNextAtRef.current < KEY_REPEAT_GUARD_MS) return;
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
  }, [state.stage, answerOx, next, onClose, onContinue]);

  // 바닥 클릭 = 거기로 이동만 한다 (바로 공격 X)
  const handleGroundPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (state.stage !== 'question') return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    const rect = groundRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    targetXRef.current = Math.max(MIN_POS_X, Math.min(MAX_POS_X, ((e.clientX - rect.left) / rect.width) * 100));
  };

  const stepLane = (dir: -1 | 1) => {
    const idx = laneIndexAt(posRef.current);
    const nextIdx = Math.max(0, Math.min(LANE_ZONES.length - 1, idx + dir));
    targetXRef.current = laneCenter(nextIdx);
  };

  const handleRestart = () => {
    setShowAllReview(false);
    setShowAllMemory(false);
    rebaseMemory();
    resetAttempts();
    restart();
  };

  const reviewItems = buildVictoryReviewItems(state.reviewNotes);
  const visibleReviewItems = showAllReview ? reviewItems : reviewItems.slice(0, REVIEW_PREVIEW_LIMIT);
  const conceptTitles = new Map(config.questions.map((question) => [question.nodeId, question.conceptTitle ?? '']));
  const memoryRows = memoryChanges
    .map((change) => ({ change, note: memoryNote(change), title: conceptTitles.get(change.nodeId) ?? '' }))
    .filter((row) => row.title)
    .sort((a, b) => MEMORY_TONE_ORDER[a.note.tone] - MEMORY_TONE_ORDER[b.note.tone]);
  const visibleMemoryRows = showAllMemory ? memoryRows : memoryRows.slice(0, MEMORY_PREVIEW_LIMIT);
  const memoryUp = memoryRows.filter((row) => row.note.tone === 'up').length;
  const memoryDown = memoryRows.filter((row) => row.note.tone === 'down').length;
  const isReview = config.kind === 'review';
  const fbKind = feedback?.kind ?? null;
  // 해설 옆 한 줄: 이 답이 기억에 어떻게 남는지 (확신하고 틀림 = 착각 표시, 착각했던 개념을 힌트 없이 맞힘 = 표시 지움)
  const feedbackChange = feedback ? memoryChanges.find((change) => change.nodeId === feedback.question.nodeId) : undefined;
  const feedbackFirst = feedback ? state.firstAnswers.find((answer) => answer.slot === feedback.slot) : undefined;
  // 오답 노트에 있던 문제를 처음 고른 답으로 맞혔을 때: 뗐는지, 왜 남겼는지 알려 준다
  const noteId = feedback && feedbackFirst?.questionId === feedback.question.id ? feedback.question.id : undefined;
  const wasOnNote = Boolean(noteId && feedbackChange?.before?.missed.includes(noteId));
  const keptOnNote = Boolean(wasOnNote && noteId && feedbackChange?.after.missed.includes(noteId));
  const noteLine = !wasOnNote
    ? null
    : !keptOnNote
      ? '오답 노트에 있던 문제를 맞혔어요. 노트에서 뗄게요.'
      : feedbackFirst?.outcome === 'hint'
        ? '힌트를 보고 맞혀서 오답 노트에는 남겨 둘게요. 10분쯤 지나 힌트 없이 맞히면 떼어져요.'
        : '방금 본 문제라 오답 노트에는 남겨 둘게요. 본 지 10분이 지나 다시 맞히면 떼어져요.';
  const memoryLine = !feedback || fbKind === 'dodge'
    ? null
    : fbKind === 'wrong-strong' && feedbackFirst?.outcome === 'sure-wrong'
      ? `확신하고 틀린 개념이에요. 복습에서 가장 먼저 다시 물어볼게요.${feedbackFirst.questionId === feedback.question.id ? ' 문제는 게시판 오답 노트에 붙여 둘게요.' : ''}`
      : (fbKind === 'wrong-strong' || fbKind === 'wrong-mild') && feedbackFirst?.questionId === feedback.question.id
        ? '틀린 문제는 이 개념 게시판의 오답 노트에 붙여 둘게요.'
      : !(fbKind === 'hit-full' || fbKind === 'hit-fever' || fbKind === 'hit-half') || !feedbackChange
        ? null
        : feedbackChange.before?.misconception && !feedbackChange.after.misconception
          ? `전에 확신하고 틀렸던 개념을 이번엔 바로잡았어요.${keptOnNote ? ' 이 문제는 방금 본 문제라 오답 노트에는 남겨 둘게요.' : ''}`
          : noteLine;
  const feedbackConcept = feedback && state.totalSegments > 1 ? feedback.question.conceptTitle : undefined;
  // 여러 개념을 섞어 묻는 전투에서는 힌트가 '어느 개념 문제인지'를 알려 준다 (떠올릴 실마리)
  const hintConcept = fbKind === 'dodge' && feedbackConcept && config.questions.some((question) => question.nodeId !== feedback?.question.nodeId)
    ? feedbackConcept
    : undefined;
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

  const bubbleToneClass = resultTone ? ` is-${resultTone}` : '';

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

  const showMinorTicks = totalSegments <= 10;
  const segPct = (hp: number) => `${(Math.max(0, hp) / SEGMENT_HP) * 100}%`;

  // 원근 바닥 좌표 (SVG 0~100, 위 끝 = 보스 발밑)
  const svgH = floorGeo.fieldH + floorGeo.gap;

  return (
    <div className="fb-backdrop" role="dialog" aria-modal="true" aria-label={`${config.title} OX 대결`}>
      <EncounterBackdrop chapterNumber={chapterNumber} motif={motif} mood="battle" imageUrl={landscapeUrl} />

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

        {/* 통합 게임 아레나: 전투 중엔 보스·원근 바닥, 승리 시엔 깔끔한 결과 전용 씬 */}
        <section className={`fb-game-window${fever ? ' is-fever-border' : ''}${state.stage === 'victory' ? ' is-victory' : ''}`}>
          {state.stage === 'victory' ? (
            <div className="fb-victory-stage">
              <div className="fb-victory-scroll">
                <div className="fb-victory-inner">
                  <div className="fb-victory-hero">
                    <div className="fb-victory-eyebrow">
                      <Trophy size={13} aria-hidden />
                      <span>{reviewItems.length === 0 ? '완벽 승리' : '전투 승리'}</span>
                      {state.maxCombo >= 2 && (
                        <>
                          <span className="fb-victory-dot" aria-hidden />
                          <span>최고 {state.maxCombo} 콤보</span>
                        </>
                      )}
                    </div>
                    <h3 className="fb-victory-line">{config.defeatLine}</h3>
                  </div>

                  {config.loot && <section className="fb-game-reward" aria-label="전리품">
                    <span className="fb-reward-icon" aria-hidden>{config.loot.emoji}</span>
                    <div>
                      <p className="fb-reward-rarity">{config.loot.rarity} 전리품</p>
                      <h4>{config.loot.name}</h4>
                      <p>{config.loot.summary}</p>
                    </div>
                  </section>}

                  {memoryRows.length > 0 && (
                    <section className="fb-victory-review fb-memory" aria-label="기억 단계">
                      <div className="fb-victory-review-head">
                        <strong>기억 단계</strong>
                        {memoryUp > 0 && <span className="fb-memory-sum is-up">오름 {memoryUp}</span>}
                        {memoryDown > 0 && <span className="fb-memory-sum is-down">다시 {memoryDown}</span>}
                      </div>
                      <ul className="fb-memory-list">
                        {visibleMemoryRows.map(({ change, note, title }) => (
                          <li key={change.nodeId} className="fb-memory-row">
                            <MemoryPips box={change.after.box} grew={note.tone === 'up'} tone={memoryState(change.after)} />
                            <span className="fb-memory-title">{title}</span>
                            <span className={`fb-memory-note is-${note.tone}`}>{note.text}</span>
                            <span className="fb-memory-due">다음 복습 {dueLabel(change.after.dueAt, memoryAt)}</span>
                            {note.tone === 'down' && onReadConcept && readableNodeIds?.has(change.nodeId) && (
                              <button type="button" className="fb-memory-read" onClick={() => onReadConcept(change.nodeId)}>
                                <BookOpen size={13} aria-hidden /> 개념 읽기
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                      {memoryRows.length > MEMORY_PREVIEW_LIMIT && (
                        <button
                          type="button"
                          className="fb-victory-review-more"
                          onClick={(e) => {
                            if (e.detail > 0) e.currentTarget.blur();
                            setShowAllMemory((v) => !v);
                          }}
                        >
                          {showAllMemory ? '접기' : `${memoryRows.length - MEMORY_PREVIEW_LIMIT}개 더 보기`}
                        </button>
                      )}
                    </section>
                  )}

                  {!!config.unitSummary?.length && <section className="fb-game-wrapup">
                    <h4>1쪽 정리</h4>
                    <ul>{config.unitSummary.map((point, index) => <li key={index}>{point}</li>)}</ul>
                  </section>}

                  {config.nextChapter && <section className="fb-game-wrapup">
                    <h4>다음 장으로</h4>
                    <p>{config.nextChapter}</p>
                  </section>}

                  {reviewItems.length > 0 && (
                    <div className="fb-victory-review">
                      <div className="fb-victory-review-head">
                        <strong>다시 볼 개념</strong>
                        <span className="fb-victory-review-count">{reviewItems.length}</span>
                      </div>
                      <ul className="fb-victory-review-list">
                        {visibleReviewItems.map((item) => (
                          <li key={item.id} className="fb-victory-review-item">
                            <span className={`fb-review-tag is-${item.tone}`}>{item.label}</span>
                            <p className="fb-review-text"><Markdown inline markdown={item.explanation} /></p>
                          </li>
                        ))}
                      </ul>
                      {reviewItems.length > REVIEW_PREVIEW_LIMIT && (
                        <button
                          type="button"
                          className="fb-victory-review-more"
                          onClick={(e) => {
                            if (e.detail > 0) e.currentTarget.blur();
                            setShowAllReview((v) => !v);
                          }}
                        >
                          {showAllReview ? '접기' : `${reviewItems.length - REVIEW_PREVIEW_LIMIT}개 더 보기`}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="fb-victory-actions">
                {/* 복습은 같은 판을 바로 다시 풀어도 기억에 도움이 안 된다. 남은 개념이 있으면 다음 판으로 이어 간다 */}
                {isReview ? onContinue && (
                  <button type="button" className="fb-ghost-btn" onClick={onClose}>
                    <Check size={14} aria-hidden /> 맵으로
                  </button>
                ) : (
                  <button type="button" className="fb-ghost-btn" onClick={handleRestart}>
                    <RotateCcw size={14} aria-hidden />
                    {config.questions.length > state.totalSegments ? '다른 문제로 다시 도전' : '다시 도전'}
                  </button>
                )}
                {onContinue ? (
                  <button type="button" className="fb-primary-btn" onClick={onContinue}>
                    {continueLabel ?? '이어서 복습'} <kbd className="fb-kbd">Space</kbd> <ArrowRight size={14} aria-hidden />
                  </button>
                ) : (
                  <button type="button" className="fb-primary-btn" onClick={onClose}>
                    <Check size={14} aria-hidden /> 완료 · 맵으로 <kbd className="fb-kbd">Space</kbd>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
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
                    {config.usesGameText && state.totalAttempts === 0 && <p className="fb-boss-greeting">{config.introLine}</p>}
                    {state.stage === 'question' && currentQ && (
                      <p className="fb-bubble-text"><Markdown inline markdown={currentQ.prompt} /></p>
                    )}

                    {feedback && <p className="fb-bubble-text"><Markdown inline markdown={feedback.question.prompt} /></p>}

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
                          className={`fb-overhead-hp${hpBarClass}${showMinorTicks ? ' has-minor' : ''}`}
                          role="meter"
                          aria-label={`보스 체력 (개념 ${totalSegments}칸)`}
                          aria-valuemin={0}
                          aria-valuemax={state.bossMaxHp}
                          aria-valuenow={state.bossHp}
                        >
                          {segHps.map((hp, i) => {
                            const isActive = i === focusIndex;
                            const chipped = isActive ? (feedback?.damage ?? 0) : 0;
                            const preview = isActive ? Math.min(hp, previewDamage) : 0;
                            const trail = isActive ? Math.min(SEGMENT_HP, hp + trailLag) : hp;
                            return (
                              <div key={i} className={`fb-hp-seg${isActive && state.stage === 'question' ? ' is-current' : ''}${hp <= 0 ? ' is-empty' : ''}`}>
                                <div className="fb-hp-seg-trail" style={{ width: segPct(trail) }} />
                                <div className="fb-hp-seg-fill" style={{ width: segPct(hp) }} />
                                {preview > 0 && (
                                  <div
                                    className={`fb-hp-seg-preview${isCritArmed ? ' is-crit' : ''}`}
                                    style={{ left: segPct(hp - preview), width: segPct(preview) }}
                                  />
                                )}
                                {/* 깎인 조각이 그 칸에서 떨어져 나간다 (칸이 깨지면 파편까지) */}
                                {chipped > 0 && (
                                  <div
                                    className={`fb-hp-chunk${isCritHit || segmentBroke ? ' is-break' : ''}`}
                                    key={`chunk-${state.totalAttempts}`}
                                    style={{ left: segPct(hp), width: segPct(chipped) }}
                                    aria-hidden
                                  >
                                    {(isCritHit || segmentBroke) &&
                                      Array.from({ length: SHARD_COUNT }, (_, k) => (
                                        <span
                                          key={k}
                                          className="fb-hp-shard"
                                          style={{ '--shard-i': k } as CSSProperties}
                                        />
                                      ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`fb-boss-sprite${isCritHit || segmentBroke ? ' is-hit is-crit-hit' : isSoftHit ? ' is-soft-hit' : ''}${fbKind === 'hit-fever' ? ' is-fever-hit' : ''}${isBossTaunt ? ' is-taunt' : ''}`}
                      style={{ '--boss-accent': config.themeColor } as CSSProperties}
                    >
                      <div className="fb-boss-aura" aria-hidden />
                      <GameAvatar url={portraitUrl} fallback={config.avatarEmoji} className="fb-boss-emoji" />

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

                {/* 원근 바닥 + 답 선택 시 해설 덮개 */}
                <div className="fb-floor-zone">
                  <div
                    ref={groundRef}
                    className={`fb-ground-field${isCritArmed ? ' is-crit-armed' : ''}${feedback ? ' is-covered' : ''}`}
                    onPointerDown={handleGroundPointerDown}
                    role="region"
                    aria-hidden={Boolean(feedback)}
                    aria-label="전투 바닥: 왼쪽 끝 O 크리티컬, O, 가운데 힌트, X, 오른쪽 끝 X 크리티컬. 방향키나 클릭으로 이동하고 Space로 고른다"
                  >
                    {/* 선·칸 없이 보스 발밑으로 옅어지는 바닥만. O/X는 아메바 머리 위에서만 보여 준다. */}
                    <div className="fb-lane-stage" style={{ height: svgH }} aria-hidden>
                      <svg className="fb-lane-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
                        <defs>
                          <linearGradient id={`${gradId}-floor`} x1="0" y1="1" x2="0" y2="0">
                            <stop offset="0" stopColor="#0f172a" stopOpacity="0.9" />
                            <stop offset="1" stopColor="#1e293b" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <polygon points="0,100 100,100 50,0" fill={`url(#${gradId}-floor)`} />
                      </svg>
                    </div>

                    {/* 아메바 + 머리 위 O/💡/X [Space] + 양옆 좌우 이동 화살표 */}
                    <div
                      className={`fb-player-anchor${isMoving ? ' is-moving' : ''}${isCritArmed ? ' is-crit-armed' : ''}${isBossHit ? ' is-lunge' : ''}${isDodge ? ' is-dodge' : ''}${isBossTaunt ? ' is-knockback' : ''}`}
                      style={{ left: `${posX}%` }}
                    >
                      {/* 머리 위 표시: 지금 자리의 답(O · 💡 · X). 크리티컬 자리면 노란색. */}
                      {state.stage === 'question' && (
                        <button
                          type="button"
                          className={`fb-head-space tone-${zoneTone(zone)}${isCritArmed ? ' is-crit' : ''}${isMoving ? ' is-moving' : ''}`}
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
                          <span className="fb-head-glyph" key={zone} aria-hidden>
                            {zone === 0 ? <Lightbulb size={20} strokeWidth={2.6} /> : zone > 0 ? 'O' : 'X'}
                          </span>
                          <kbd>Space</kbd>
                        </button>
                      )}

                      {/* 고른 순간: 고른 답이 머리 위에서 결과 색으로 찍히고, 발밑에 파동이 퍼진다 */}
                      {feedback && (
                        <>
                          <span className={`fb-pick-stamp is-${resultTone ?? 'mid'}`} key={`stamp-${state.totalAttempts}`} aria-hidden>
                            {feedback.zone === 0 ? <Lightbulb size={26} strokeWidth={2.6} /> : feedback.zone > 0 ? 'O' : 'X'}
                          </span>
                          <span className={`fb-pick-ripple is-${resultTone ?? 'mid'}`} key={`ripple-${state.totalAttempts}`} aria-hidden />
                        </>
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
                        <div className="fb-explain-copy">
                          {!isDodge && feedbackConcept && <p className="fb-explain-concept">{feedbackConcept}</p>}
                          {hintConcept && <p className="fb-explain-concept">‘{hintConcept}’ 개념 문제예요</p>}
                          {!isDodge && config.usesGameText && <p className="fb-explain-talk">{feedback.bossLine}</p>}
                          <p className="fb-explain-body">
                            {isDodge ? feedback.bossLine : <Markdown inline markdown={feedback.question.explanation} />}
                          </p>
                          {memoryLine && <p className={`fb-explain-memory${fbKind === 'wrong-strong' || fbKind === 'wrong-mild' ? ' is-slip' : ''}`}>{memoryLine}</p>}
                        </div>
                        <button type="button" className="fb-primary-btn fb-explain-next" onClick={next}>
                          {isDodge ? '문제로 돌아가기' : state.queue.length === 0 ? '결과 보기' : '다음 문제'} <kbd className="fb-kbd">Space</kbd> <ArrowRight size={15} aria-hidden />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
