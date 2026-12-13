/**
 * 🎧 듣기 (설계 지도 F1, 사용자 2026-11-27): 개념을 읽을 때만 개념 칸 오른쪽 아래에 🎧가 떠 있다(펫쌤을 끄면 없음, 문제 푸는 중엔 없음).
 * 누르면 보던 단원부터 바로 읽는다 — 판 · ▶ 이어서는 없다. 블록 옆 ▶는 "이 블록부터 듣기".
 * 단원마다 브릿지 → 펫쌤 설명(v1은 숨긴 구어체) 순서로 한 문장씩 읽는다.
 * - 화면에 있는 글은 그 글자에서 문장을 잘라 읽고, 읽는 문장을 칠한다.
 * - 구어체는 화면에 없으니, 그 문장과 낱말이 가장 많이 겹치는 개념 Box 항목(li)을 칠한다.
 * 듣는 동안 조작 [1×] [⏮] [⏸/▶] [⏭] [⏹]: PC는 🎧 자리에 떠 있는 묶음, 폰은 아래 막대가 통째로 이 조작으로 바뀌고 ⏹면 원래 막대로.
 * 문제 고르기를 열거나 풀기를 시작하면 바깥(stopN)에서 멈춘다. 듣기는 "끝"이 없다 — 진행 점 없음.
 * 속도는 누를 때마다 1× → 1.25× → 1.5× → 2× (이 브라우저에 기억). 일시정지는 브라우저 pause가 불안정해서, 멈췄다가 그 문장 처음부터 다시 읽는다.
 * 목소리 (2026-12-12): 이 브라우저 안의 Supertonic 모델로 만든 쌤 목소리를 쓴다 — API 토큰 없이, 기기와 상관없이 같은 소리(tts/ · ttsAudio.ts).
 *   모델은 ⚙️ 🎧 목소리에서 받아 둔 경우에만 쓴다(🎧는 받지 않는다). 받아 두지 않았으면 기기 목소리(speechSynthesis).
 *   🎧 · ▶는 누르면 늘 바로 읽는다 (2026-12-13: 첫 🎧가 안내 없이 ⚙️만 열었다). 받아 둔 모델이 없으면 기기 목소리로 읽고
 *   처음 한 번만 "⚙️에서 쌤 목소리를 받을 수 있어요" 한 줄. 기기 목소리도 없어 정말 못 읽으면 무엇이 필요한지 한 줄.
 * 목차로 옮기기 (2026-12-13): 듣는 중에 ☰로 다른 곳을 고르면 듣기도 그곳으로 옮겨 간다 — 읽던 곳으로 화면을 다시 끌고 가지 않게.
 *   문장마다 그 설명을 쓴 쌤의 목소리, ⚙️에서 목소리를 고르면 그 목소리. 받아 둔 모델을 꺼내는 몇 초는 기다렸다가 처음부터 쌤 목소리로 읽는다.
 *   모델이 어떤 문장을 못 만들면 그 문장만 기기 목소리로 읽고, 다음 문장은 다시 쌤 목소리로 (사용자 2026-12-12: 고른 목소리가 듣다가 예전 목소리로 바뀌어 버렸다).
 * 미리 만들기 (2026-12-13): 🎧가 보이는 동안 보는 곳부터 1시간 분량을 조용히 만들어 기기에 남긴다(ttsPrebuild) — 폰 · 배속에서 끊기지 않게.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Headphones, Pause, Play, SkipBack, SkipForward, Square } from 'lucide-react';
import { DEFAULT_VOICE, isPetVoice, type Id, type PetVoice } from '../../../types/schema';
import { stripCites, useToast } from '../../../ui';
import type { Unit } from './content';
import { rangeFor, textNodes } from './pen';
import { allowScroll } from './scrollKeeper';
import { duckBgm } from '../sound/audio';
import { useSubjectView } from './view';
import { speakerFor } from './ttsVoices';
import { hasSavedModel, modelSettled, modelState, modelSupported, modelView, openSavedModel, voiceHint } from './tts/modelVoice';
import { dropPending, speechUrl, unlock } from './ttsAudio';
import { startPrebuild } from './ttsPrebuild';

type Line = { unitId: Id; text: string; voice: PetVoice; target: { kind: 'range'; blockId: Id; start: number; end: number } | { kind: 'li'; blockId: Id } };

/** 바깥(index.tsx)과 주고받기 */
export type ListenCtl = {
  /** 늘어날 때마다 멈춘다 — 문제 고르기를 열거나 풀기를 시작할 때 */
  stopN: number;
};

const HL = 'tts-now';
const RATES = [1, 1.25, 1.5, 2];
const RATE_KEY = 'wingwing:tts-rate';
/**
 * 몇 문장 앞까지 미리 만들어 둘지 (사용자 2026-12-12 "문장 사이마다 끊겨"). 한 문장만 미리 만들면 모델이 그 뒤로 쉬다가
 * 짧은 문장 다음 긴 문장에서 빈 시간이 생겼다 — 모델이 쉬지 않고 앞서 나가게 한다. 너무 많으면 건너뛸 때 버리는 일이 는다
 */
const AHEAD = 3;
const loadRate = () => { try { const r = Number(localStorage.getItem(RATE_KEY)); return RATES.includes(r) ? r : 1; } catch { return 1; } };
const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
/** 쌤 목소리(<audio>)나 브라우저 목소리 중 하나라도 있으면 🎧를 보인다 */
const canListen = () => canSpeak() || typeof Audio !== 'undefined';

/** 마크다운·수식 기호를 뺀 읽을 글 */
export function speakable(markdown: string) {
  return stripCites(markdown).replace(/\\[a-zA-Z]+/g, ' ').replace(/[$^{}]/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#>*_`~=|-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** 문장 나누기: 마침표·물음표·느낌표(와 줄바꿈) 뒤에서 자른다. [시작, 끝) 위치와 함께 */
export function sentences(text: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  const re = /[^.!?。\n]+[.!?。]*/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let start = m.index;
    let end = m.index + m[0].length;
    while (start < end && /\s/.test(text[start]!)) start++;
    while (end > start && /\s/.test(text[end - 1]!)) end--;
    if (end - start > 1) out.push({ start, end });
  }
  return out;
}

/** 글을 실제로 스크롤하는 상자 (PC는 2열, 폰은 문서 전체) */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/** 스크롤 상자 안에서 보이는 위·아래 경계 (창 전체가 스크롤되면 아래 막대를 뺀다 — 맨 윗줄은 없다) */
function viewOf(sc: HTMLElement) {
  if (sc === document.scrollingElement || sc === document.documentElement) {
    const tools = document.querySelector('.subject-rail');
    const tb = tools && getComputedStyle(tools).position === 'fixed' ? tools.getBoundingClientRect().top : window.innerHeight;
    return { top: 0, bottom: tb };
  }
  const r = sc.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom };
}

/** 읽는 곳이 화면 위(-1)·안(0)·아래(1) 어디에 있나 */
export function sideOf(rect: { top: number; bottom: number }, view: { top: number; bottom: number }): -1 | 0 | 1 {
  if (rect.bottom < view.top + 8) return -1;
  if (rect.top > view.bottom - 8) return 1;
  return 0;
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const words = (s: string) => new Set(s.replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter((w) => w.length >= 2));

/** 구어체 문장과 낱말이 가장 많이 겹치는 개념 항목 번호 (없으면 -1) */
export function bestItem(sentence: string, items: string[]): number {
  const ws = words(sentence);
  let best = -1;
  let score = 0;
  items.forEach((item, i) => {
    let s = 0;
    for (const w of words(item)) if ([...ws].some((x) => x.includes(w) || w.includes(x))) s++;
    if (s > score) { score = s; best = i; }
  });
  return best;
}

/**
 * 목차에서 고른 곳부터 이어 들을 문장 번호. target = 고른 단원이나 장 · 절(null이면 맨 앞).
 * 장 · 절이면 그 아래 첫 단원부터, 고른 단원에 읽을 글이 없으면 뒤로 가장 가까운 단원의 첫 문장. 없으면 -1
 */
export function relocateIndex(lines: readonly { unitId: Id }[], unitOrder: readonly Id[], target: Id | null, chainOf: (unitId: Id) => readonly Id[]): number {
  const from = target === null ? 0 : unitOrder.findIndex((u) => u === target || chainOf(u).includes(target));
  if (from < 0) return -1;
  const pos = new Map(unitOrder.map((u, i) => [u, i] as const));
  return lines.findIndex((l) => (pos.get(l.unitId) ?? -1) >= from);
}

/** 목차 · 🔍로 화면을 옮긴 곳 (Reading의 순간이동 명령과 같은 모양) */
export type ListenMove = { unitId?: Id | null; blockId?: Id };

/** host = 🎧를 그릴 자리(떠 있는 모서리), bar = 듣는 동안 조작을 그릴 자리(폰 아래 막대 · 없으면 host) */
export function useListen(root: RefObject<HTMLElement | null>, units: Unit[], host: HTMLElement | null, scopeKey: string | undefined, ctl?: ListenCtl) {
  const picked = useSubjectView().voice ?? DEFAULT_VOICE;
  const toast = useToast();
  const [state, setStateRaw] = useState<'off' | 'playing' | 'paused'>('off');
  /** 지금 상태를 이벤트 · 효과에서 바로 읽으려고 ref에도 둔다 (목차로 옮길 때 같은 그리기 안에서 멈춘 것을 알아야 한다) */
  const live = useRef<'off' | 'playing' | 'paused'>('off');
  const setState = (next: 'off' | 'playing' | 'paused') => { live.current = next; setStateRaw(next); };
  const audio = useRef<HTMLAudioElement | null>(null);
  /** 듣기를 켤 때(누른 순간) — 이 요소로 소리를 틀 수 있게 받아 둔다 */
  function prime() {
    openSavedModel(); // ⚙️에서 받아 둔 모델이 있으면 꺼낸다 — 🎧는 받지 않는다 (꺼내는 동안 · 없으면 기기 목소리)
    if (typeof Audio === 'undefined') return;
    audio.current ??= new Audio();
    unlock(audio.current);
  }
  function hush() {
    const a = audio.current;
    if (a) { a.onended = null; a.onerror = null; a.pause(); }
    if (canSpeak()) window.speechSynthesis.cancel();
  }
  // 펫쌤이 읽어 주는 동안 BGM을 줄여 목소리가 묻히지 않게
  useEffect(() => { duckBgm(state === 'playing'); return () => duckBgm(false); }, [state]);
  // 받아 둔 모델이 있는지 미리 알아 둔다 — 🎧를 누른 순간 ⚙️ 안내를 할지 바로 정하려고
  useEffect(() => { void hasSavedModel(); }, []);
  const [at, setAt] = useState(0);
  const lines = useRef<Line[]>([]);
  const token = useRef(0); // 멈추거나 건너뛸 때마다 올려서, 이전 문장의 onend가 다음으로 넘어가지 않게
  const lastLi = useRef<Element | null>(null);
  const [rate, setRate] = useState(loadRate);
  const rateRef = useRef(rate);

  function clearMarks() {
    if (typeof CSS !== 'undefined' && 'highlights' in CSS) CSS.highlights.delete(HL);
    lastLi.current?.classList.remove('tts-li');
    lastLi.current = null;
  }

  // 따라가기: 사용자가 손으로 스크롤하면 멈추고, 화살표를 누르거나 읽는 줄이 다시 화면에 들어오면 다시 따라간다
  const follow = useRef(true);
  const [away, setAway] = useState<-1 | 0 | 1>(0); // 읽는 곳이 화면 위(-1)·아래(1)에 있어 화살표를 띄울 때
  const targetRect = useRef<(() => DOMRect | null) | null>(null);
  const anim = useRef(0); // 진행 중인 스르륵 이동의 requestAnimationFrame 번호 (0이면 없음)
  const lastUser = useRef(0); // 마지막으로 손으로 스크롤한 시각

  function where(): -1 | 0 | 1 | null {
    const el = root.current;
    const rect = targetRect.current?.();
    if (!el || !rect) return null;
    return sideOf(rect, viewOf(scrollerOf(el)));
  }

  const animEnd = useRef(0); // 화면이 꺼져 있거나 숨겨져 프레임이 안 돌 때를 대비한 마무리 타이머
  function stopGlide() {
    if (anim.current) cancelAnimationFrame(anim.current);
    clearTimeout(animEnd.current);
    anim.current = 0;
  }

  /** 읽는 곳을 화면 가운데로 스르륵 (브라우저 smooth는 멀면 거의 순간이동이라 직접 움직인다) */
  function glide() {
    const el = root.current;
    const rect = targetRect.current?.();
    if (!el || !rect) return;
    const sc = scrollerOf(el);
    const view = viewOf(sc);
    const delta = (rect.top + rect.bottom) / 2 - (view.top + view.bottom) / 2;
    const from = sc.scrollTop;
    const to = Math.max(0, Math.min(sc.scrollHeight - sc.clientHeight, from + delta));
    stopGlide();
    if (Math.abs(to - from) < 2) return;
    // 듣기 따라가기는 사용자가 켠 이동 — 스크롤 지킴이가 되돌리지 않게 옮길 때마다 알린다
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { allowScroll(); sc.scrollTo({ top: to, behavior: 'instant' }); return; }
    const dur = Math.min(900, 450 + Math.abs(to - from) / 4);
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      allowScroll();
      sc.scrollTo({ top: from + (to - from) * easeInOut(t), behavior: 'instant' });
      if (t < 1) anim.current = requestAnimationFrame(step);
      else stopGlide();
    };
    anim.current = requestAnimationFrame(step);
    // 프레임이 멈춰 있으면(화면 꺼짐·창 숨김) 제때 끝 자리로 바로 놓는다
    animEnd.current = window.setTimeout(() => { if (anim.current) { stopGlide(); allowScroll(); sc.scrollTo({ top: to, behavior: 'instant' }); } }, dur + 150);
  }

  /** 새 문장을 칠한 뒤: 따라가는 중이면 이동, 아니면 화살표 방향만 고친다 */
  function followNow() {
    if (!follow.current) {
      const side = where();
      if (side === 0) follow.current = true; // 사용자가 보는 곳에 읽는 줄이 있으면 다시 따라간다
      else { setAway(side ?? 0); return; }
    }
    setAway(0);
    if (Date.now() - lastUser.current > 1000) glide(); // 막 스크롤하던 손을 거스르지 않게
  }

  function jumpBack() { follow.current = true; setAway(0); glide(); }

  /** 지금 읽는 곳을 칠하고 따라간다 */
  function mark(line: Line) {
    const el = root.current;
    clearMarks();
    targetRect.current = null;
    if (!el) return;
    const block = el.querySelector<HTMLElement>(`[data-mark-block="${line.target.blockId}"]`);
    if (!block) return;
    if (line.target.kind === 'range') {
      const r = rangeFor(textNodes(block), line.target.start, line.target.end);
      if (r && 'highlights' in CSS) CSS.highlights.set(HL, new Highlight(r));
      const fallback = r?.startContainer.parentElement ?? block;
      targetRect.current = () => { const b = r?.getBoundingClientRect(); return b && b.height > 0 ? b : fallback.getBoundingClientRect(); };
    } else {
      const items = [...block.querySelectorAll('li')];
      const i = bestItem(line.text, items.map((li) => li.textContent ?? ''));
      const target = items[i];
      if (target) { target.classList.add('tts-li'); lastLi.current = target; }
      const t = target ?? block;
      targetRect.current = () => t.getBoundingClientRect();
    }
    followNow();
  }

  function build(): Line[] {
    const el = root.current;
    const out: Line[] = [];
    // 화면에 보이는 글 블록을 문장마다 읽고, 읽는 문장을 칠한다
    const readShown = (unitId: Id, blockId: Id, voice: PetVoice = picked) => {
      const block = el?.querySelector<HTMLElement>(`[data-mark-block="${blockId}"]`);
      if (!block) return;
      const text = textNodes(block).map((t) => t.data).join('');
      for (const s of sentences(text)) out.push({ unitId, text: text.slice(s.start, s.end), voice, target: { kind: 'range', blockId, start: s.start, end: s.end } });
    };
    for (const u of units) {
      if (u.bridge) readShown(u.node.id, u.bridge.blockId);
      // v2: 펫쌤 설명(항목 아래 → 단원 끝) 순서대로
      // 설명은 그 설명을 쓴 쌤의 목소리로 (목소리 없는 설명은 고른 쌤)
      const voiceOf = (v: unknown) => (isPetVoice(v) ? v : picked);
      for (const it of u.blocks.items) for (const sp of it.supplements) readShown(u.node.id, sp.block.id, voiceOf(sp.block.note?.voice));
      for (const sp of u.blocks.looseSupplements) readShown(u.node.id, sp.block.id, voiceOf(sp.block.note?.voice));
      if (u.speech?.markdown.trim() && u.concept) {
        const text = speakable(u.speech.markdown);
        for (const s of sentences(text)) out.push({ unitId: u.node.id, text: text.slice(s.start, s.end), voice: picked, target: { kind: 'li', blockId: u.concept.blockId } });
      }
    }
    return out;
  }

  const lastAt = useRef(-1);
  function speakAt(i: number) {
    const my = ++token.current;
    // 다음 문장 · 같은 문장(다시 듣기 · 속도)이 아니면 건너뛴 것 — 미리 맡긴 옛 문장들을 버려 지금 문장이 그 뒤에서 기다리지 않게
    if (i !== lastAt.current && i !== lastAt.current + 1) dropPending();
    lastAt.current = i;
    hush();
    const line = lines.current[i];
    if (!line) { stop(); return; }
    setAt(i);
    setState('playing');
    mark(line);
    const text = speakable(line.text);
    const next = () => { if (token.current === my) speakAt(i + 1); };
    // 브라우저 목소리 — 쌤 목소리가 아직 없거나 못 만들었을 때. 그것도 없으면 그만 듣고 무엇이 필요한지 알린다
    const byBrowser = () => {
      if (token.current !== my) return;
      if (!canSpeak()) {
        stop();
        toast(modelSupported()
          ? '이 기기는 기기 목소리가 없어요. ⚙️ 설정에서 쌤 목소리를 받으면 들을 수 있어요.'
          : '이 브라우저는 글을 소리로 읽지 못해요. 다른 브라우저에서 열어 주세요.', 'error');
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ko-KR';
      utter.rate = rateRef.current;
      utter.onend = next;
      window.speechSynthesis.speak(utter);
    };
    const a = audio.current;
    if (!a) { byBrowser(); return; }
    // 받아 둔 모델을 꺼내는 중(몇 초)이면 기다렸다 쌤 목소리로 — 첫 문장만 기기 목소리로 나오면 고른 목소리와 달라 어색하다
    if (modelState() === 'loading' && !modelView().downloading) {
      void modelSettled().then(() => { if (token.current === my) speakAt(i); });
      return;
    }
    speechUrl(text, speakerFor(line.voice), true).then((url) => {
      if (token.current !== my) return;
      a.src = url;
      a.playbackRate = rateRef.current;
      a.onended = next;
      // 못 틀면 이 문장만 기기 목소리 — 듣기 전체를 기기 목소리로 바꾸지 않는다(모델은 기기 안이라 다음 문장을 다시 해 봐도 기다림이 없다)
      a.onerror = () => { if (token.current === my) { a.onerror = null; byBrowser(); } };
      a.play().catch(() => { if (token.current === my) { a.onerror = null; byBrowser(); } });
    }, byBrowser);
    // 다음 몇 문장을 미리 만들어 둔다 — 문장 사이가 끊기지 않게 (이미 맡긴 것은 ttsAudio가 기억해 다시 맡기지 않는다)
    if (modelState() === 'ready') {
      for (const after of lines.current.slice(i + 1, i + 1 + AHEAD)) speechUrl(speakable(after.text), speakerFor(after.voice)).catch(() => undefined);
    }
  }

  /** 받아 둔 쌤 목소리가 없으면 처음 한 번만 한 줄 안내 — 듣기는 기기 목소리로 바로 시작한다 */
  function hint() {
    if (voiceHint() && canSpeak()) toast('기기 목소리로 읽어요. ⚙️ 설정에서 쌤 목소리를 받으면 고른 목소리로 들려요.');
  }
  function start() {
    follow.current = true;
    lines.current = build();
    if (!lines.current.length) { toast('이 범위에는 읽어 줄 펫쌤 설명이 없어요.'); return; }
    prime();
    hint();
    // 지금 화면에 보이는 단원부터 읽는다
    speakAt(shownFrom(lines.current));
  }
  /** 지금 화면에 보이는 단원의 첫 문장 번호 (없으면 0) */
  function shownFrom(list: readonly Line[]): number {
    const el = root.current;
    const top = el ? [...el.querySelectorAll('[data-unit]')].find((n) => n.getBoundingClientRect().bottom > 120) : null;
    return Math.max(0, top ? list.findIndex((l) => l.unitId === top.getAttribute('data-unit')) : 0);
  }
  /** 블록 옆 ▶: 그 블록의 첫 문장부터 */
  function startFrom(blockId: string) {
    follow.current = true;
    lines.current = build();
    const i = lines.current.findIndex((l) => l.target.blockId === blockId);
    if (i < 0) return;
    prime();
    hint();
    speakAt(i);
  }
  /**
   * 듣는 중(멈춤 포함)에 목차 · 🔍로 화면을 옮겼을 때: 듣기도 그곳으로 옮긴다 (2026-12-13 — 다음 문장에서 읽던 곳으로 화면이 끌려갔다).
   * 그곳에 읽을 글이 없으면 따라가기만 멈춘다(화살표로 돌아올 수 있다). 멈춤 중이면 자리만 옮기고 ▶로 거기서부터
   */
  function relocate(move: ListenMove, chainOf: (unitId: Id) => readonly Id[]) {
    if (live.current === 'off') return;
    const list = build();
    const i = move.blockId
      ? list.findIndex((l) => l.target.blockId === move.blockId)
      : relocateIndex(list, units.map((u) => u.node.id), move.unitId ?? null, chainOf);
    if (i < 0) { follow.current = false; return; }
    lines.current = list;
    follow.current = true;
    if (live.current === 'playing') { speakAt(i); return; }
    token.current++;
    hush();
    dropPending();
    lastAt.current = -1;
    setAt(i);
    mark(list[i]!);
  }
  // 바깥에서 멈추기: 숫자가 바뀔 때만 (처음 값은 무시)
  const stopN = ctl?.stopN ?? 0;
  const lastStop = useRef(stopN);
  useEffect(() => {
    if (stopN === lastStop.current) return;
    lastStop.current = stopN;
    stop();
    // 숫자가 바뀔 때만 — stop은 ref · setState만 쓴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopN]);
  function nextRate() {
    const r = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!;
    setRate(r);
    rateRef.current = r;
    try { localStorage.setItem(RATE_KEY, String(r)); } catch { /* 기억 못 해도 지금은 쓴다 */ }
    if (state === 'playing') speakAt(at); // 지금 문장부터 새 속도로
  }
  function pause() { token.current++; hush(); setState('paused'); }
  function stop() { token.current++; hush(); dropPending(); lastAt.current = -1; clearMarks(); stopGlide(); targetRect.current = null; setAway(0); setState('off'); }

  // 손으로 스크롤(휠·터치·키·스크롤바 끌기)하면 따라가기를 멈춘다. 스크롤할 때마다 화살표 방향·다시 따라갈지를 본다
  const on = state !== 'off';
  useEffect(() => {
    const el = root.current;
    if (!on || !el) return;
    const sc = scrollerOf(el);
    const scTarget: HTMLElement | Window = sc === document.scrollingElement || sc === document.documentElement ? window : sc;
    let frame = 0;
    const check = () => {
      frame = 0;
      if (follow.current) return;
      const side = where();
      if (side === 0) { follow.current = true; setAway(0); } else setAway(side ?? 0);
    };
    const onScroll = () => { if (!anim.current && !frame) frame = requestAnimationFrame(check); };
    const byHand = () => { lastUser.current = Date.now(); stopGlide(); follow.current = false; onScroll(); };
    // 목차·3열을 스크롤하는 건 글을 떠난 게 아니다
    const inside = (e: Event) => scTarget === window ? !(e.target instanceof Element && e.target.closest('.col-1, .col-3, .subject-rail')) : e.target instanceof Node && sc.contains(e.target);
    const onHand = (e: Event) => { if (inside(e)) byHand(); };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || t.closest('input, textarea, select, button'))) return;
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) byHand();
    };
    const onDown = (e: PointerEvent) => { if (e.target === sc) byHand(); }; // 스크롤바를 잡으면 대상이 스크롤 상자 자신
    window.addEventListener('wheel', onHand, { passive: true });
    window.addEventListener('touchmove', onHand, { passive: true });
    window.addEventListener('keydown', onKey);
    sc.addEventListener('pointerdown', onDown);
    scTarget.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('wheel', onHand);
      window.removeEventListener('touchmove', onHand);
      window.removeEventListener('keydown', onKey);
      sc.removeEventListener('pointerdown', onDown);
      scTarget.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
    // where()는 ref만 읽으므로 재생이 켜지고 꺼질 때만 다시 건다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);

  // 화면을 떠나거나 범위가 바뀌거나 목차에서 다른 곳을 고르면 멈춘다
  const unitKey = units.map((u) => u.node.id).join(',');
  // 🎧가 보이는 동안(펫쌤 켬 · 읽기 전용 아님) 보는 곳 · 읽는 곳부터 앞서 만들어 둔다. 범위가 바뀌면 새 범위로
  const prebuildOn = !!host && canListen();
  useEffect(() => {
    if (!prebuildOn) return;
    let list: Line[] = [];
    return startPrebuild({
      lines: () => { list = build(); return list.map((l) => ({ text: speakable(l.text), speaker: speakerFor(l.voice) })); },
      // 듣는 중(멈춤 포함)이면 읽는 문장, 아니면 화면에 보이는 단원
      anchor: () => (lastAt.current >= 0 ? lastAt.current : shownFrom(list)),
    });
    // 범위가 바뀔 때만 다시 시작한다 — build · shownFrom은 ref와 그때의 화면을 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey, scopeKey, prebuildOn]);
  useEffect(() => () => {
    token.current++;
    hush();
    dropPending();
    lastAt.current = -1;
    if (typeof CSS !== 'undefined' && 'highlights' in CSS) CSS.highlights.delete(HL);
    document.querySelectorAll('.tts-li').forEach((n) => n.classList.remove('tts-li'));
    if (anim.current) cancelAnimationFrame(anim.current);
    clearTimeout(animEnd.current);
    anim.current = 0;
    setAway(0);
    setState('off');
  }, [unitKey, scopeKey]);

  if (!canListen()) return { node: null, jump: null, playing: false, startFrom: null, relocate: null };
  const total = lines.current.length;
  const playing = state !== 'off';
  // 글 맨 끝에 붙은 sticky 줄이라 2열 가운데 아래(폰은 아래 막대 바로 위)에 떠 있다
  const jump = playing && away !== 0 ? (
    <div className="listen-jump">
      <button type="button" onClick={jumpBack} aria-label={away < 0 ? '위쪽 읽는 곳으로' : '아래쪽 읽는 곳으로'} title="읽는 곳으로">
        {away < 0 ? <ArrowUp size={20} aria-hidden /> : <ArrowDown size={20} aria-hidden />}
      </button>
    </div>
  ) : null;
  if (!host) return { node: null, jump, playing, startFrom, relocate };
  // 떠 있는 자리(개념 칸 오른쪽 아래): 멈춰 있으면 🎧 하나, 듣는 동안은 그 자리에 조작 막대
  return { playing, jump, startFrom, relocate, node: createPortal(
    state === 'off'
      ? <button type="button" className="listen-main" onClick={start} aria-label="듣기" title="펫쌤 설명을 소리로 들어요 (보던 단원부터)"><Headphones size={20} aria-hidden /></button>
      : <span className={`listen ${state}`} role="group" aria-label="듣기">
          {/* 속도는 맨 왼쪽 — 재생 조작(⏮⏸⏭⏹)이 한데 모이게 */}
          <button type="button" className="listen-rate" onClick={nextRate} aria-label={`읽는 속도 ${rate}배 (누르면 바꿈)`} title="읽는 속도">{rate}×</button>
          <button type="button" onClick={() => speakAt(Math.max(0, at - 1))} disabled={at === 0} aria-label="이전 문장" title="이전 문장"><SkipBack size={16} aria-hidden /></button>
          {state === 'playing'
            ? <button type="button" onClick={pause} aria-label="일시정지" title="일시정지"><Pause size={16} aria-hidden /></button>
            : <button type="button" onClick={() => { prime(); speakAt(at); }} aria-label="다시 듣기" title="이어서 듣기"><Play size={16} aria-hidden /></button>}
          <button type="button" onClick={() => speakAt(at + 1)} disabled={at >= total - 1} aria-label="다음 문장" title="다음 문장"><SkipForward size={16} aria-hidden /></button>
          <button type="button" className="listen-stop" onClick={stop} aria-label="듣기 중지" title="그만 듣기"><Square size={16} aria-hidden /></button>
        </span>,
    host,
  ) };
}
