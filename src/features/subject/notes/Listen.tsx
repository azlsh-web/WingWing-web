/**
 * 🎧 듣기: 단원마다 브릿지 → 개념 구어체(숨김) 순서로 한 문장씩 읽는다.
 * - 브릿지는 화면 글자에서 문장을 잘라 읽고, 읽는 문장을 칠한다.
 * - 구어체는 화면에 없으니, 그 문장과 낱말이 가장 많이 겹치는 개념 Box 항목(li)을 칠한다.
 * 조작: [⏮ 이전 문장] [⏸/▶ 일시정지·다시] [⏭ 다음 문장] [1×] [⏹ 중지] — ⏹는 원래 [🎧 듣기] 자리라 같은 곳을 다시 누르면 멈춘다.
 * 속도는 누를 때마다 1× → 1.25× → 1.5× → 2× (이 브라우저에 기억). 2열 블록 옆 ▶로 "이 블록부터 듣기".
 * 일시정지는 브라우저 pause가 불안정해서, 멈췄다가 그 문장 처음부터 다시 읽는다.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Headphones, Pause, Play, SkipBack, SkipForward, Square } from 'lucide-react';
import type { Id } from '../../../types/schema';
import { stripCites } from '../../../ui';
import type { Unit } from './content';
import { rangeFor, textNodes } from './pen';
import { useSubjectView } from './view';
import { PetFace } from './Pet';
import { PETS } from './pets';

type Line = { unitId: Id; text: string; target: { kind: 'range'; blockId: Id; start: number; end: number } | { kind: 'li'; blockId: Id } };

const HL = 'tts-now';
const RATES = [1, 1.25, 1.5, 2];
const RATE_KEY = 'wingwing:tts-rate';
const loadRate = () => { try { const r = Number(localStorage.getItem(RATE_KEY)); return RATES.includes(r) ? r : 1; } catch { return 1; } };
const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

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

export function useListen(root: RefObject<HTMLElement | null>, units: Unit[], host: HTMLElement | null, scopeKey?: string) {
  const [state, setState] = useState<'off' | 'playing' | 'paused'>('off');
  const pet = useSubjectView().voice ?? 'textbook';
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

  /** 지금 읽는 곳을 칠하고 화면 가운데로 */
  function mark(line: Line) {
    const el = root.current;
    clearMarks();
    if (!el) return;
    const block = el.querySelector<HTMLElement>(`[data-mark-block="${line.target.blockId}"]`);
    if (!block) return;
    if (line.target.kind === 'range') {
      const r = rangeFor(textNodes(block), line.target.start, line.target.end);
      if (r && 'highlights' in CSS) CSS.highlights.set(HL, new Highlight(r));
      (r?.startContainer.parentElement ?? block).scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else {
      const items = [...block.querySelectorAll('li')];
      const i = bestItem(line.text, items.map((li) => li.textContent ?? ''));
      const target = items[i];
      if (target) { target.classList.add('tts-li'); lastLi.current = target; }
      (target ?? block).scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  function build(): Line[] {
    const el = root.current;
    const out: Line[] = [];
    // 화면에 보이는 글 블록을 문장마다 읽고, 읽는 문장을 칠한다
    const readShown = (unitId: Id, blockId: Id) => {
      const block = el?.querySelector<HTMLElement>(`[data-mark-block="${blockId}"]`);
      if (!block) return;
      const text = textNodes(block).map((t) => t.data).join('');
      for (const s of sentences(text)) out.push({ unitId, text: text.slice(s.start, s.end), target: { kind: 'range', blockId, start: s.start, end: s.end } });
    };
    for (const u of units) {
      if (u.bridge) readShown(u.node.id, u.bridge.blockId);
      // v2: 펫쌤 설명(항목 아래 → 단원 끝) 순서대로
      for (const it of u.blocks.items) for (const sp of it.supplements) readShown(u.node.id, sp.block.id);
      for (const sp of u.blocks.looseSupplements) readShown(u.node.id, sp.block.id);
      if (u.speech?.markdown.trim() && u.concept) {
        const text = speakable(u.speech.markdown);
        for (const s of sentences(text)) out.push({ unitId: u.node.id, text: text.slice(s.start, s.end), target: { kind: 'li', blockId: u.concept.blockId } });
      }
    }
    return out;
  }

  function speakAt(i: number) {
    const synth = window.speechSynthesis;
    const my = ++token.current;
    synth.cancel();
    const line = lines.current[i];
    if (!line) { stop(); return; }
    setAt(i);
    setState('playing');
    mark(line);
    const utter = new SpeechSynthesisUtterance(speakable(line.text));
    utter.lang = 'ko-KR';
    utter.rate = rateRef.current;
    utter.onend = () => { if (token.current === my) speakAt(i + 1); };
    synth.speak(utter);
  }

  function start() {
    lines.current = build();
    if (!lines.current.length) return;
    // 지금 화면에 보이는 단원부터 읽는다
    const el = root.current;
    const top = el ? [...el.querySelectorAll('[data-unit]')].find((n) => n.getBoundingClientRect().bottom > 120) : null;
    const from = top ? lines.current.findIndex((l) => l.unitId === top.getAttribute('data-unit')) : 0;
    speakAt(Math.max(0, from));
  }
  /** 2열 블록 옆 ▶: 그 블록의 첫 문장부터 */
  function startFrom(blockId: string) {
    lines.current = build();
    const i = lines.current.findIndex((l) => l.target.blockId === blockId);
    if (i >= 0) speakAt(i);
  }
  function nextRate() {
    const r = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!;
    setRate(r);
    rateRef.current = r;
    try { localStorage.setItem(RATE_KEY, String(r)); } catch { /* 기억 못 해도 지금은 쓴다 */ }
    if (state === 'playing') speakAt(at); // 지금 문장부터 새 속도로
  }
  function pause() { token.current++; window.speechSynthesis.cancel(); setState('paused'); }
  function stop() { token.current++; if (canSpeak()) window.speechSynthesis.cancel(); clearMarks(); setState('off'); }

  // 화면을 떠나거나 범위가 바뀌거나 목차에서 다른 곳을 고르면 멈춘다
  const unitKey = units.map((u) => u.node.id).join(',');
  useEffect(() => () => {
    token.current++;
    if (canSpeak()) window.speechSynthesis.cancel();
    if (typeof CSS !== 'undefined' && 'highlights' in CSS) CSS.highlights.delete(HL);
    document.querySelectorAll('.tts-li').forEach((n) => n.classList.remove('tts-li'));
    setState('off');
  }, [unitKey, scopeKey]);

  if (!canSpeak()) return { node: null, startFrom: null };
  const total = lines.current.length;
  const playing = state !== 'off';
  if (!host) return { node: null, startFrom, playing };
  return { startFrom, playing, node: createPortal(
    <span className={`listen ${state}`} role="group" aria-label="듣기">
      {state !== 'off' && (
        <>
          <span className="listen-pet" title={`${PETS[pet].name}이 읽어 줘요`}><PetFace voice={pet} size={32} title="" /></span>
          <button onClick={() => speakAt(Math.max(0, at - 1))} disabled={at === 0} aria-label="이전 문장" title="이전 문장"><SkipBack size={16} aria-hidden /></button>
          {state === 'playing'
            ? <button onClick={pause} aria-label="일시정지" title="일시정지"><Pause size={16} aria-hidden /></button>
            : <button onClick={() => speakAt(at)} aria-label="다시 듣기" title="이어서 듣기"><Play size={16} aria-hidden /></button>}
          <button onClick={() => speakAt(at + 1)} disabled={at >= total - 1} aria-label="다음 문장" title="다음 문장"><SkipForward size={16} aria-hidden /></button>
          <button className="listen-rate" onClick={nextRate} aria-label={`읽는 속도 ${rate}배 (누르면 바꿈)`} title="읽는 속도">{rate}×</button>
        </>
      )}
      {state === 'off'
        ? <button className="listen-main" onClick={start} aria-label="듣기" title="설명과 개념을 소리로 들어요 (지금 보는 단원부터)"><Headphones size={18} aria-hidden /></button>
        : <button className="listen-main stop" onClick={stop} aria-label="듣기 중지" title="중지"><Square size={16} aria-hidden /></button>}
    </span>,
    host,
  ) };
}
