/**
 * 효과음·BGM — CC0 소리 파일(Supabase Storage 공개 버킷 sounds)을 Web Audio로 튼다.
 * 크기를 GainNode로 조절하는 이유: 아이폰 Safari는 <audio>.volume을 무시한다.
 * 효과음은 짧아서 미리 받아 두고(바로 나게), BGM은 <audio>로 흘려 받으며 반복한다.
 */
import { useSyncExternalStore } from 'react';
import { BGM_SLOTS, PICKS, SOUNDS, type Bgm, type Sfx, type Slot, type SoundSet } from './catalog';
import { getSoundPrefs, liveLevel, SOUND_ENABLED, subscribeSoundPrefs } from './prefs';

export type { Bgm, Sfx } from './catalog';

const BASE = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
/** 소리 파일 주소. Supabase 주소가 없는 환경(테스트 등)에서는 소리 없이 */
export function soundUrl(key: string): string | null {
  return BASE ? `${BASE}/storage/v1/object/public/sounds/${key}.mp3` : null;
}

type Engine = { ctx: AudioContext; sfx: GainNode; bgm: GainNode };
type Track = { key: string; el: HTMLAudioElement; src: MediaElementAudioSourceNode; gain: GainNode; timer: ReturnType<typeof setTimeout> | null };

const DUCK = 0.2; // 🎧 듣는 동안 BGM 크기
/* BGM은 늘 하나만: 곡이 바뀌면 앞 곡을 FADE_OUT 동안 줄여 끝낸 뒤에 새 곡을 FADE_IN 동안 키운다 — 겹치지도, 딱 끊기지도 않게 (사용자 2026-11-25) */
const FADE_OUT = 1;
const FADE_IN = 1.5;
let engine: Engine | null = null;
let unavailable = false;
let set: SoundSet = 'base';
let wanted: Bgm | null = null;
let playing: Track | null = null;
let ducked = false;
let held = false; // ⚙️에서 곡을 미리 듣는 동안 지금 곡은 0
let yielded = false; // 다른 WingWing 탭이 곡을 틀고 있으면 이 탭은 쉰다
const tabId = Math.random().toString(36).slice(2);
let startedAt = 0; // 이 탭이 마지막으로 곡을 시작한 때
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('wingwing-bgm') : null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();

const isBgmKey = (key: string) => (BGM_SLOTS as readonly string[]).some((b) => key.includes(`-${b}-`));
const hidden = () => typeof document !== 'undefined' && document.hidden;

/** 이 칸에 지금 틀 후보: 칸별로 바꾼 것 → 없으면 지금 세트에서 고른 것 */
export function soundKeyFor(slot: Slot, s: SoundSet = set, swap = getSoundPrefs().swap): string {
  return swap[slot] ?? `${s}-${slot}-${PICKS[s][slot]}`;
}
export function getSoundSet(): SoundSet { return set; }

function ramp(param: AudioParam, value: number, seconds: number): void {
  if (!engine) return;
  const now = engine.ctx.currentTime;
  // 페이드 도중에도 지금 크기에서 이어서 — 딸깍 소리를 막는다
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

function updateVolume(): void {
  if (!engine) return;
  ramp(engine.sfx.gain, liveLevel('sfx'), 0.05);
  ramp(engine.bgm.gain, held ? 0 : liveLevel('bgm') * (ducked ? DUCK : 1), 0.3);
}

function ensureAudio(): Engine | null {
  if (engine) return engine;
  // 꺼 둔 동안은 AudioContext도 만들지 않는다
  if (!SOUND_ENABLED || !BASE || unavailable || typeof window === 'undefined' || typeof window.AudioContext !== 'function') return null;
  try {
    const ctx = new window.AudioContext();
    const sfx = ctx.createGain();
    const bgm = ctx.createGain();
    sfx.gain.value = 0;
    bgm.gain.value = 0;
    sfx.connect(ctx.destination);
    bgm.connect(ctx.destination);
    engine = { ctx, sfx, bgm };
    updateVolume();
    // 자동 재생이 막혀도 다음 사용자 동작에서 곡을 시작한다. 이 탭을 만지면 곡도 이 탭으로 온다
    const claim = () => { yielded = false; wake(); };
    window.addEventListener('pointerdown', claim, { passive: true });
    window.addEventListener('keydown', claim);
    document.addEventListener('visibilitychange', () => { if (!hidden()) yielded = false; syncBgm(); });
    // 나중에 튼 탭이 이긴다 (동시에 틀면 id로 한쪽만) — 둘 다 양보해서 둘 다 꺼지지 않게
    channel?.addEventListener('message', (e: MessageEvent<{ from?: string; at?: number }>) => {
      const { from, at = 0 } = e.data ?? {};
      if (!from || from === tabId || !playing) return;
      if (at > startedAt || (at === startedAt && from > tabId)) { yielded = true; syncBgm(); }
    });
    ctx.addEventListener('statechange', syncBgm);
    subscribeSoundPrefs(() => { updateVolume(); preloadSfx(); syncBgm(); });
    preloadSfx();
    return engine;
  } catch {
    unavailable = true;
    engine = null;
    return null;
  }
}

function wake(): void {
  if (!engine) return;
  try {
    if (engine.ctx.state === 'suspended') void engine.ctx.resume().then(syncBgm, () => {});
    else syncBgm();
  } catch { /* 오디오가 막혀도 학습 흐름은 그대로 */ }
}

function buffer(key: string): Promise<AudioBuffer | null> {
  let b = buffers.get(key);
  if (!b) {
    const url = soundUrl(key);
    const ctx = engine?.ctx;
    b = !url || !ctx ? Promise.resolve(null)
      : fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((a) => ctx.decodeAudioData(a))
        .catch(() => { buffers.delete(key); return null; }); // 실패하면 다음에 다시 받는다
    buffers.set(key, b);
  }
  return b;
}

/** 지금 세트의 효과음 5개를 미리 받아 둔다 — 맞히는 순간 바로 나게 */
function preloadSfx(): void {
  if (!engine || liveLevel('sfx') === 0) return;
  for (const s of ['correct', 'wrong', 'snack', 'flip', 'done'] as const) void buffer(soundKeyFor(s));
}

function playBuffer(key: string, target: GainNode): void {
  void buffer(key).then((b) => {
    if (!b || !engine) return;
    const node = engine.ctx.createBufferSource();
    node.buffer = b;
    node.connect(target);
    node.onended = () => node.disconnect();
    node.start();
  });
}

export function playSfx(s: Sfx): void {
  if (liveLevel('sfx') === 0) return;
  if (!ensureAudio()) return;
  wake();
  try { playBuffer(soundKeyFor(s), engine!.sfx); } catch { /* 소리만 생략 */ }
}

/** 곡 하나를 delay초 뒤에 0에서 FADE_IN 동안 키우며 시작한다 */
function startTrack(key: string, out: GainNode, loop: boolean, delay = 0): Track | null {
  const url = soundUrl(key);
  if (!engine || !url) return null;
  const el = new Audio();
  el.crossOrigin = 'anonymous'; // Web Audio로 크기를 조절하려면 CORS로 받아야 한다
  el.loop = loop;
  el.preload = 'auto';
  el.src = url; // 앞 곡이 줄어드는 동안 미리 받아 둔다
  const src = engine.ctx.createMediaElementSource(el);
  const gain = engine.ctx.createGain();
  gain.gain.value = 0;
  src.connect(gain);
  gain.connect(out);
  const t: Track = { key, el, src, gain, timer: null };
  const begin = () => {
    t.timer = null;
    void el.play().catch(() => { /* 첫 동작 전이면 wake에서 다시 */ });
    ramp(gain.gain, 1, FADE_IN);
  };
  if (delay > 0) t.timer = setTimeout(begin, delay * 1000); else begin();
  return t;
}

function stopTrack(t: Track, fade = FADE_OUT): void {
  const clean = () => { t.el.pause(); t.el.removeAttribute('src'); t.el.load(); t.src.disconnect(); t.gain.disconnect(); };
  // 아직 시작 전(앞 곡이 줄어드는 중)이면 틀지 않고 바로 치운다
  if (t.timer !== null) { clearTimeout(t.timer); clean(); return; }
  ramp(t.gain.gain, 0, fade);
  setTimeout(clean, fade * 1000 + 50);
}

/** 늦게 끝나는 앞 곡이 있으면 그 곡이 다 줄어든 뒤에 시작한다 */
let quietAt = 0;

function syncBgm(): void {
  if (!engine) return;
  const key = wanted ? soundKeyFor(wanted) : null;
  const now = performance.now();
  if (!key || liveLevel('bgm') === 0 || hidden() || yielded || engine.ctx.state !== 'running') {
    if (playing) {
      const fade = hidden() ? 0.05 : FADE_OUT;
      if (playing.timer === null) quietAt = Math.max(quietAt, now + fade * 1000 + 60);
      stopTrack(playing, fade);
      playing = null;
    }
    return;
  }
  if (playing?.key === key) { if (playing.timer === null && playing.el.paused) void playing.el.play().catch(() => {}); return; }
  if (playing) {
    if (playing.timer === null) quietAt = Math.max(quietAt, now + FADE_OUT * 1000 + 60);
    stopTrack(playing);
  }
  playing = startTrack(key, engine.bgm, true, Math.max(0, quietAt - now) / 1000);
  // 다른 탭에 '이제 내가 튼다'고 알린다 — 그 탭은 곡을 줄여 끈다
  startedAt = Date.now();
  channel?.postMessage({ from: tabId, at: startedAt });
}

export function setBgm(b: Bgm | null): void {
  wanted = b;
  if (ensureAudio()) wake();
}

/** 지금 바라는 곡 — 과목을 떠나 null이 된 뒤 풀이 화면 정리가 읽기 곡을 되살리지 않게 */
export function getBgm(): Bgm | null { return wanted; }

/** 펫쌤을 따라 세트를 바꾼다 (펫쌤 끔 = 기본 세트) */
export function setSoundSet(s: SoundSet): void {
  if (s === set) return;
  set = s;
  if (engine) { preloadSfx(); syncBgm(); }
}

export function duckBgm(on: boolean): void {
  ducked = on;
  if (!ensureAudio()) return;
  wake();
  updateVolume();
}

/* ── ⚙️ 칸별 바꾸기에서 미리 듣기: 한 번에 하나, 다시 누르면 멈춤 ── */
let preview: { key: string; stop: () => void } | null = null;
const previewListeners = new Set<() => void>();
const previewChanged = () => previewListeners.forEach((f) => f());

export function stopPreview(): void {
  if (!preview) return;
  preview.stop();
  preview = null;
  held = false;
  updateVolume();
  previewChanged();
}

export function togglePreview(key: string): void {
  const same = preview?.key === key;
  stopPreview();
  if (same || !ensureAudio() || !SOUNDS.some((s) => s.key === key)) return;
  const e = engine!;
  if (e.ctx.state === 'suspended') void e.ctx.resume();
  const p = getSoundPrefs();
  // 끈 칸이라도 고를 땐 들려 준다
  const out = e.ctx.createGain();
  out.gain.value = isBgmKey(key) ? (p.bgm || 0.35) : (p.sfx || 0.7);
  out.connect(e.ctx.destination);
  if (isBgmKey(key)) {
    held = true; // 지금 곡은 미리 듣는 동안 0 — 슬라이드 바를 움직여도 다시 커지지 않게
    updateVolume();
    const t = startTrack(key, out, false, 0.3);
    if (!t) return;
    t.el.addEventListener('ended', () => { if (preview?.key === key) stopPreview(); });
    preview = { key, stop: () => { stopTrack(t, 0.2); setTimeout(() => out.disconnect(), 400); } };
  } else {
    playBuffer(key, out);
    const timer = setTimeout(() => { if (preview?.key === key) stopPreview(); }, 2500);
    preview = { key, stop: () => { clearTimeout(timer); setTimeout(() => out.disconnect(), 3000); } };
  }
  previewChanged();
}

const getPreview = () => preview?.key ?? null;
export function usePreviewKey(): string | null {
  return useSyncExternalStore((f) => { previewListeners.add(f); return () => { previewListeners.delete(f); }; }, getPreview, getPreview);
}
