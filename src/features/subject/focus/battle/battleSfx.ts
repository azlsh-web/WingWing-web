/**
 * OX 전투 타격감용 경량 Web Audio 효과음 합성기 (외부 오디오 파일·의존성 0).
 * - 정답 적중: 묵직한 타격 펀치 + 콤보가 쌓일수록 높아지는 맑은 타격음 (3콤보 이상 피버 화음)
 * - 오답: 낮고 짧은 둔탁음
 * - 힌트(방어): 부드러운 종소리
 * - 승리: 상승 아르페지오 팡파르 (⚙️ 소리의 '대결 승리' 파일을 못 틀 때만)
 * ⚙️ 🔊 소리 스위치 · 효과음 크기를 따른다: 꺼 두면 소리를 내지 않고, 크기만큼 줄여 낸다 (2026-12-13, 전엔 꺼도 났다)
 */
import { liveLevel } from '../../sound/prefs';

let sharedCtx: AudioContext | null = null;
/** 이번 소리에 곱할 크기 (0~1) — getAudioCtx가 부를 때마다 ⚙️ 값으로 맞춘다 */
let level = 1;

function getAudioCtx(): AudioContext | null {
  // 소리를 끄거나 효과음 크기가 0이면 AudioContext도 만들지 않는다
  level = liveLevel('sfx');
  if (level <= 0) return null;
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak * level), now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** 정답 타격음: 묵직한 임팩트 펀치 + 콤보 상승 타격음 */
export function playHitSfx(combo: number, fever: boolean) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    // 1. 묵직한 저음 타격 펀치
    playTone(ctx, 190, 44, 0.14, 'triangle', 0.28, 0);
    // 2. 콤보에 따라 음정이 올라가는 맑은 타격 스파크
    const base = 420 * Math.pow(1.075, Math.min(combo, 8));
    playTone(ctx, base, base * 1.38, 0.16, 'sine', 0.16, 0.015);
    if (fever) {
      // 3콤보 이상 피버 화음 보강
      playTone(ctx, base * 1.25, base * 1.5, 0.22, 'triangle', 0.13, 0.03);
      playTone(ctx, base * 1.5, base * 2.0, 0.24, 'sine', 0.11, 0.05);
    }
  } catch {
    // 오디오 정책으로 막혀도 조용히 무시
  }
}

/** 오답 둔탁음 */
export function playWrongSfx() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    playTone(ctx, 165, 92, 0.2, 'sawtooth', 0.1, 0);
  } catch {
    // ignore
  }
}

/** 중앙 힌트(방어)음 */
export function playHintSfx() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    playTone(ctx, 520, 660, 0.16, 'sine', 0.1, 0);
  } catch {
    // ignore
  }
}

/** 승리 팡파르 */
export function playVictorySfx() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(ctx, n, n, 0.24, 'triangle', 0.14, idx * 0.075);
    });
  } catch {
    // ignore
  }
}

/** 개념 학습·전투 완료 후 맵 복귀 시 은은한 성취 차임 */
export function playReturnChimeSfx(kind: 'study' | 'battle' | 'final') {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    if (kind === 'study') {
      playTone(ctx, 587.33, 622.25, 0.18, 'sine', 0.07, 0);
      playTone(ctx, 880, 932.33, 0.26, 'sine', 0.075, 0.085);
    } else if (kind === 'battle') {
      playTone(ctx, 523.25, 523.25, 0.16, 'triangle', 0.07, 0);
      playTone(ctx, 659.25, 659.25, 0.18, 'triangle', 0.075, 0.07);
      playTone(ctx, 783.99, 880, 0.28, 'sine', 0.08, 0.14);
    } else {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        playTone(ctx, n, n, 0.28, 'sine', 0.085, idx * 0.07);
      });
    }
  } catch {
    // ignore
  }
}
