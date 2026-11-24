/** 효과음·BGM — 소리 파일 없이 Web Audio로 그 자리에서 만든다 (새 패키지·자산 없음). 몸통은 Codex(C7)가 씀. */
import { getSoundPrefs, SOUND_ENABLED, subscribeSoundPrefs } from './prefs';

export type Sfx = 'correct' | 'wrong' | 'snack' | 'turn' | 'finish';
export type Bgm = 'read' | 'solve' | 'result';

type Engine = { ctx: AudioContext; master: GainNode; sfx: GainNode; bgm: GainNode };
type Track = {
  name: Bgm; gain: GainNode; voices: Set<OscillatorNode>; stopped: boolean;
  next: number; step: number; start: number;
};

const BGM_LEVEL = 0.075;
const CHORDS = [
  [48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 52],
  [40, 43, 47, 50], [45, 48, 52, 55], [38, 41, 45, 48], [43, 47, 50, 53],
] as const;
let engine: Engine | null = null;
let unavailable = false;
let wanted: Bgm | null = null;
let playing: Track | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let ducked = false;
let resultDone = false;

function hidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function ramp(param: AudioParam, value: number, seconds: number): void {
  if (!engine) return;
  const now = engine.ctx.currentTime;
  // 페이드 도중에도 현재 음량에서 이어서 클릭음을 막는다.
  if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
  else {
    const current = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(current, now);
  }
  param.linearRampToValueAtTime(value, now + seconds);
}

function updateVolume(): void {
  if (!engine) return;
  const volume = getSoundPrefs().volume;
  ramp(engine.master.gain, Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0, 0.05);
}

function ensureAudio(): Engine | null {
  if (engine) return engine;
  // 꺼 둔 동안은 AudioContext도 만들지 않는다
  if (!SOUND_ENABLED || unavailable || typeof window === 'undefined' || typeof window.AudioContext !== 'function') return null;
  let ctx: AudioContext | null = null;
  try {
    ctx = new window.AudioContext();
    const master = ctx.createGain();
    const sfx = ctx.createGain();
    const bgm = ctx.createGain();
    master.gain.value = 0;
    sfx.gain.value = 0.24;
    bgm.gain.value = BGM_LEVEL * (ducked ? 0.2 : 1);
    sfx.connect(master);
    bgm.connect(master);
    master.connect(ctx.destination);
    engine = { ctx, master, sfx, bgm };
    updateVolume();
    // 자동 재생이 막혀도 다음 사용자 동작에서 선택한 음악을 시작한다.
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('keydown', wake);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
      if (hidden()) syncBgm();
      else wake();
    });
    ctx.addEventListener('statechange', syncBgm);
    subscribeSoundPrefs(() => { updateVolume(); wake(); });
    return engine;
  } catch {
    unavailable = true;
    engine = null;
    if (ctx) void ctx.close().catch(() => {});
    return null;
  }
}

function wake(): void {
  if (!engine) return;
  try {
    if (engine.ctx.state === 'suspended') void engine.ctx.resume().then(syncBgm, () => {});
    syncBgm();
  } catch { /* 오디오가 차단돼도 학습 흐름은 유지한다. */ }
}

function hz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function tone(
  target: AudioNode, at: number, duration: number, frequency: number,
  level: number, shape: OscillatorType = 'sine', attack = 0.012,
  cutoff = 2400, endFrequency = frequency, track?: Track,
): void {
  if (!engine) return;
  const { ctx } = engine;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  osc.type = shape;
  osc.frequency.setValueAtTime(frequency, at);
  osc.frequency.exponentialRampToValueAtTime(endFrequency, at + duration);
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  filter.Q.value = 0.45;
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(level, at + attack);
  // 패드는 음을 유지해 마디 사이의 빈틈을 부드럽게 잇는다.
  if (attack >= 0.15) env.gain.linearRampToValueAtTime(level * 0.8, at + duration * 0.65);
  env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  env.gain.linearRampToValueAtTime(0, at + duration + 0.015);
  osc.connect(filter);
  filter.connect(env);
  env.connect(target);
  track?.voices.add(osc);
  osc.onended = () => {
    osc.disconnect();
    filter.disconnect();
    env.disconnect();
    track?.voices.delete(osc);
    if (track?.stopped && track.voices.size === 0) track.gain.disconnect();
  };
  osc.start(at);
  osc.stop(at + duration + 0.02);
}

export function playSfx(s: Sfx): void {
  if (!getSoundPrefs().sfx) return;
  const audio = ensureAudio();
  if (!audio) return;
  wake();
  try {
    const at = audio.ctx.currentTime + 0.01;
    const note = (offset: number, midi: number, length: number, level = 0.65) =>
      tone(audio.sfx, at + offset, length, hz(midi), level);
    if (s === 'correct') {
      note(0, 76, 0.2); note(0.12, 83, 0.22);
    } else if (s === 'wrong') {
      tone(audio.sfx, at, 0.17, hz(55), 0.65, 'sine', 0.015, 800, hz(52));
      note(0.15, 48, 0.18, 0.55);
    } else if (s === 'snack') {
      [72, 79, 76, 84].forEach((midi, i) =>
        tone(audio.sfx, at + i * 0.09, 0.1, hz(midi), 0.55, 'sine', 0.005, 2000, hz(midi - 5)));
    } else if (s === 'turn') {
      // 노이즈 대신 겹친 주파수 스윕으로 부드러운 바람 느낌을 낸다.
      [0, 7, 12].forEach((shift, i) =>
        tone(audio.sfx, at + i * 0.035, 0.5, hz(55 + shift), 0.2, 'triangle', 0.12, 1300, hz(79 + shift)));
    } else {
      [72, 76, 79, 84, 79, 88].forEach((midi, i) => note(i * 0.14, midi, i === 5 ? 0.46 : 0.25, 0.55));
    }
  } catch { /* 지원이 불완전한 환경에서는 소리만 생략한다. */ }
}

function stopTrack(track: Track, fade = 0.8): void {
  if (!engine || track.stopped) return;
  track.stopped = true;
  ramp(track.gain.gain, 0, fade);
  const end = engine.ctx.currentTime + fade + 0.02;
  for (const osc of track.voices) osc.stop(end);
  if (!track.voices.size) track.gain.disconnect();
}

function stopPlaying(fade = 0.8): void {
  if (timer !== null) clearInterval(timer);
  timer = null;
  if (playing) stopTrack(playing, fade);
  playing = null;
}

function scheduleStep(track: Track, beat: number): void {
  const { next: at, step, gain } = track;
  const chord = CHORDS[Math.floor(step / 8) % CHORDS.length] ?? CHORDS[0];
  const note = (midi: number, length: number, level: number, shape: OscillatorType = 'sine', attack = 0.015) =>
    tone(gain, at, length, hz(midi), level, shape, attack, 1500, hz(midi), track);
  if (track.name === 'read') {
    if (step % 8 === 0) chord.forEach((midi) => note(midi + 12, beat * 4 + 0.1, 0.12, 'triangle', 0.25));
    if (step % 8 === 2 || step % 8 === 6) note(chord[step % 8 === 2 ? 1 : 3] + 24, beat * 1.3, 0.23);
  } else if (track.name === 'solve') {
    if (step % 4 === 0) note(chord[step % 8 === 0 ? 0 : 2] - 12, beat * 1.3, 0.34);
    if (step % 2 === 0) note((chord[(step / 2) % 4] ?? chord[0]) + 12, beat * 0.65, 0.27, 'triangle');
    if (step % 8 === 3 || step % 8 === 7) note(chord[1] + 24, beat * 0.4, 0.13);
  } else {
    if (step === 0) [48, 55, 60, 64].forEach((midi) => note(midi, 3.8, 0.13, 'triangle', 0.15));
    if (step < 8) note([72, 76, 79, 83, 84, 79, 76, 84][step] ?? 84, step === 7 ? 2.15 : 0.55, 0.28);
  }
}

function tick(): void {
  if (!engine || !playing || engine.ctx.state !== 'running') return;
  const track = playing;
  const now = engine.ctx.currentTime;
  const beat = 60 / (track.name === 'read' ? 70 : track.name === 'solve' ? 100 : 120);
  const interval = beat / 2;
  // 백그라운드 지연으로 지난 음들을 한꺼번에 재생하지 않는다.
  if (track.next < now - 0.05) {
    const skipped = Math.ceil((now - track.next) / interval);
    track.step += skipped;
    track.next += skipped * interval;
  }
  if (track.name === 'result' && now >= track.start + 4) {
    resultDone = true;
    stopPlaying(0.08);
    return;
  }
  while (track.next < now + 0.3 && (track.name !== 'result' || track.step < 16)) {
    scheduleStep(track, beat);
    track.next += interval;
    track.step += 1;
  }
}

function syncBgm(): void {
  if (!engine) return;
  if (!wanted || !getSoundPrefs().bgm || hidden() || engine.ctx.state !== 'running') {
    stopPlaying();
    return;
  }
  if (playing?.name === wanted || (wanted === 'result' && resultDone)) return;
  stopPlaying();
  const gain = engine.ctx.createGain();
  gain.gain.value = 0;
  gain.connect(engine.bgm);
  const start = engine.ctx.currentTime + 0.04;
  playing = { name: wanted, gain, voices: new Set(), stopped: false, next: start, step: 0, start };
  ramp(gain.gain, 1, 0.8);
  tick();
  timer = setInterval(tick, 100);
}

export function setBgm(b: Bgm | null): void {
  if (wanted !== b) resultDone = false;
  wanted = b;
  if (ensureAudio()) wake();
}

/** 지금 바라는 곡 — 과목을 떠나 null이 된 뒤 풀이 화면 정리가 읽기 곡을 되살리지 않게 */
export function getBgm(): Bgm | null { return wanted; }

export function duckBgm(on: boolean): void {
  ducked = on;
  const audio = ensureAudio();
  if (!audio) return;
  wake();
  ramp(audio.bgm.gain, BGM_LEVEL * (on ? 0.2 : 1), 0.3);
}
