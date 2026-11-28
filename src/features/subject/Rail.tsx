/**
 * 학습 화면 버튼 한 줄 — 맨 윗줄 없이 버튼을 한곳에 모은다 (설계 지도 F0, 사용자 2026-11-27 · 11-28 폰 다이얼).
 * PC = 왼쪽 세로 줄: ⌂ · ☰ │ 빈칸 · OX · 3지 · 5지 │ 📒 … 맨 아래 ⚙   (네 개를 따로 — PC는 다이얼 없음)
 * 폰 = 아래 막대:   ☰ │ ⚔️ │ 📒   (세 칸 등분, ⌂ · ⚙는 ☰ 목차 판 맨 위 줄)
 *   ⚔️ 도전 = 손가락으로 돌리는 바퀴: 누르면 동그란 칸 넷이 ⚔️ 위 반원에 펼쳐지고, 좌우로 밀면 돈다.
 *   손을 떼면 한 칸이 맨 위 가운데에 딱 멈춘다(관성 짧게). 계산은 dialWheel.ts.
 *   개념: 맨 위에 멈춘 칸이 골라진다(손 뗄 때). 칸을 누르면 그 칸이 맨 위로 돌아오며 바로 고른다. 켜진 채 ⚔️를 누르면 바로 꺼짐.
 *   📒 목록: 칸을 누를 때마다 그 유형을 켜고 끈다(여러 개). 돌리기는 보기만 옮기고, 고를 때마다 닫히지 않는다 (사용자 2026-11-28).
 * 네 개(PC 줄 · 폰 다이얼 같음): 개념을 볼 때는 빈칸 · OX · 3지 · 5지(공부 순서대로 놓았을 뿐, 아무거나),
 *   📒 오답노트 목록에서는 모두 · OX · 3지 · 5지 = 목록 유형 거르기(여러 개, 셋 다면 모두로).
 * 🎧 듣기는 줄에 없다 — 개념을 읽을 때만 개념 칸 오른쪽 아래에 떠 있다. 폰에서 듣는 동안은 이 막대가 통째로 듣기 조작이 된다.
 */
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Home, Menu, Swords, X } from 'lucide-react';
import { QUIZ_FORMAT_LABEL } from '../../types/schema';
import { FormatIcon } from './quiz/FormatIcon';
import { RAIL_FORMATS, type RailFormat } from './railFormat';
import { WHEEL_RADIUS, dragRot, keyTop, snapTop, wheelAngle, wheelScale } from './dialWheel';
import './Rail.css';

/** 네 칸 중 하나: 빈칸(셀로판지) · 모두(📒 유형 거르기 풀기) · 유형 */
export type DialItem = 'blank' | 'all' | RailFormat;
type Progress = { share: number | null; solved: number; total: number };

const ITEM_LABEL: Record<DialItem, string> = { blank: '빈칸', all: '모두', ...QUIZ_FORMAT_LABEL };
/** 칸이 맨 위로 돌아와 멈추는 시간 — Rail.css 의 transition 과 같게 */
const SETTLE_MS = 200;
/** 이만큼 밀어야 누르기가 아니라 돌리기 */
const DRAG_PX = 6;
const still = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function ItemIcon({ item, on, size }: { item: DialItem; on: boolean; size: number }) {
  if (item === 'blank') return <img className="rail-img" src={on ? '/icons/blank-on.svg' : '/icons/blank-off.svg'} alt="" />;
  return <FormatIcon format={item === 'all' ? null : item} size={size} />;
}

type Drag = { id: number; x0: number; rot0: number; moved: boolean; samples: { x: number; t: number }[] };

export function Rail({ phone, tocOpen, notes, dial, on, progress, disabled, onHome, onToc, onPick, onOff, onNotes, listening, listenSlot, settings }: {
  phone: boolean;
  tocOpen: boolean;
  notes: boolean;
  /** 네 칸이 무엇인지 — 개념(빈칸 · 유형) / 📒 목록(모두 · 유형) */
  dial: 'concept' | 'notes';
  /** 지금 켜진 것 — 개념: 없거나 하나(PC는 그 버튼, 폰은 가운데가 그 아이콘). 📒: 거르는 유형들(빈 목록 = 모두) */
  on: readonly DialItem[];
  /** 유형마다 진행 점: 그 유형 패널 범위에서 풀어 본 문제 / 전체 (개념일 때만). 빈칸은 끝이 없어 점이 없다 */
  progress: Record<RailFormat, Progress>;
  /** 고를 수 없는 칸 (목차가 없으면 유형 · 📒 범위에 그 유형 문제가 없으면 그 유형) */
  disabled: (item: DialItem) => boolean;
  onHome: () => void;
  onToc: () => void;
  /** 개념: 그 칸을 고름. 📒: 그 칸을 켜고 끔('모두' = 거르기 풀기) */
  onPick: (item: DialItem) => void;
  /** 개념에서 켜진 것을 다시 누름 */
  onOff: () => void;
  onNotes: () => void;
  /** 폰에서 듣는 중 — 막대의 버튼을 감추고 듣기 조작만 */
  listening: boolean;
  /** 폰 막대 안 듣기 조작 자리 (Listen이 여기에 그린다) */
  listenSlot: (el: HTMLElement | null) => void;
  /** ⚙ 버튼 — PC만 (폰은 ☰ 판 안) */
  settings: ReactNode;
}) {
  const multi = dial === 'notes';
  const items: DialItem[] = [multi ? 'all' : 'blank', ...RAIL_FORMATS];
  // 개념에서 켜진 것(하나). 📒는 거르기가 켜져 있어도 ⚔️가 다이얼을 연다
  const active: DialItem | null = multi ? null : on[0] ?? null;
  const lit = (item: DialItem) => (multi && item === 'all' ? on.length === 0 : on.includes(item));

  // 다이얼은 연 순간의 상태(켜진 것 · 화면)를 기억한다 — 다른 일로 그게 바뀌면 저절로 닫힌 셈.
  // 📒는 여러 개를 고르는 중이라 켜진 것이 바뀌어도 열린 채
  const openKey = `${multi ? 'notes' : on.join()}|${tocOpen}|${listening}|${phone}`;
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === openKey;
  const wrap = useRef<HTMLSpanElement>(null);
  // 바퀴: rot = 맨 위에 온 칸 번호(돌아가는 중엔 소수). settle = 손을 뗀 뒤 제자리로 미끄러지는 중
  const [rot, setRot] = useState(0);
  const [settle, setSettle] = useState(false);
  const top = Math.max(0, Math.min(items.length - 1, Math.round(rot)));
  // 개념 다이얼을 펼칠 때 맨 위에 올 '지난번 것' (처음엔 빈칸)
  const [last, setLast] = useState<DialItem>('blank');
  if (active && active !== last) setLast(active);
  const drag = useRef<Drag | null>(null);
  const swallowClick = useRef(false);
  const pickTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pickTimer.current), []);

  const openDial = () => {
    const first = multi ? on[0] ?? 'all' : active ?? last;
    setSettle(false);
    setRot(Math.max(0, items.indexOf(first)));
    setOpenedAt(openKey);
  };
  const closeDial = () => setOpenedAt(null);

  // 다이얼은 바깥을 누르거나 Esc면 닫힌다 (팝업 공통 규칙)
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpenedAt(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpenedAt(null); wrap.current?.querySelector<HTMLElement>('.rail-dial-hub')?.focus(); } };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', esc, true);
    // 펼치면 맨 위 칸에 포커스 — ← / → 로 돌리고 Enter · Space 로 고른다
    wrap.current?.querySelector<HTMLElement>('.rail-dial-item.top:not(:disabled)')?.focus();
    return () => { document.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', esc, true); };
  }, [open]);

  const settleTo = (i: number) => { setSettle(true); setRot(i); };
  // 칸 i를 맨 위로 돌려 고른다. 📒는 돌리지 않고 켜고 끄기만(여러 개 고르는 중엔 덜 움직이게)
  const choose = (i: number) => {
    const item = items[i];
    if (!item) return;
    if (disabled(item)) { if (!multi) settleTo(i); return; }
    if (multi) { onPick(item); return; }
    settleTo(i);
    if (item === active) { closeDial(); return; }
    window.clearTimeout(pickTimer.current);
    pickTimer.current = window.setTimeout(() => { setOpenedAt(null); onPick(item); }, still() ? 0 : SETTLE_MS);
  };

  // 좌우로 밀어 돌리기 (pointer 이벤트로 직접 — 손가락 · 마우스 같음)
  const onDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    drag.current = { id: e.pointerId, x0: e.clientX, rot0: rot, moved: false, samples: [{ x: e.clientX, t: e.timeStamp }] };
  };
  const onMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    if (!d.moved) {
      if (Math.abs(dx) < DRAG_PX) return;
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      window.clearTimeout(pickTimer.current);
      setSettle(false);
    }
    d.samples = [...d.samples.filter((s) => e.timeStamp - s.t < 100), { x: e.clientX, t: e.timeStamp }];
    setRot(dragRot(d.rot0, dx, items.length));
  };
  const onUp = (e: ReactPointerEvent<HTMLElement>, cancel = false) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) {
      // 칸이 아닌 빈 곳을 누름 = 바깥과 같이 닫기
      if (!cancel && (e.target as Element).classList.contains('rail-dial-pad')) closeDial();
      return;
    }
    // 끌고 난 뒤 따라오는 click 은 고르기가 아니다
    swallowClick.current = true;
    window.setTimeout(() => { swallowClick.current = false; }, 0);
    const first = d.samples[0] ?? { x: e.clientX, t: e.timeStamp };
    const dt = e.timeStamp - first.t;
    const velocity = dt > 0 ? ((e.clientX - first.x) / dt) * 1000 : 0;
    const now = dragRot(d.rot0, e.clientX - d.x0, items.length);
    const stop = snapTop(now, cancel ? 0 : velocity, items.length);
    // 개념은 멈춘 칸을 고르고, 📒는 보기만 옮긴다
    if (multi || cancel) settleTo(stop); else choose(stop);
  };
  const onKey = (e: ReactKeyboardEvent<HTMLElement>) => {
    const next = keyTop(top, e.key, items.length);
    if (next === null) return;
    e.preventDefault();
    settleTo(next);
    wrap.current?.querySelectorAll<HTMLElement>('.rail-dial-item')[next]?.focus();
  };

  const progressOf = (item: DialItem) => (!multi && item !== 'blank' && item !== 'all' ? progress[item] : null);
  const itemLabel = (item: DialItem) => {
    const p = progressOf(item);
    return `${ITEM_LABEL[item]}${p && p.share !== null ? ` (${p.total}문제 중 ${p.solved}문제 풀어 봄)` : ''}`;
  };
  // 귀퉁이 작은 원: 초록이 차오른다 (다 풀어 보면 꽉 참)
  const dot = (item: DialItem) => {
    const p = progressOf(item);
    return p && p.share !== null && <i className="rail-pg" style={{ '--p': `${Math.round(p.share * 100)}%` } as CSSProperties} aria-hidden />;
  };
  // PC: 개념은 켜진 것을 다시 누르면 끈다. 📒는 누를 때마다 켜고 끈다('모두'는 이미 모두면 할 일이 없다)
  const pressPc = (item: DialItem) => {
    if (multi) { if (!(item === 'all' && lit(item))) onPick(item); return; }
    if (item === active) onOff(); else onPick(item);
  };
  const pcTitle = (item: DialItem) => (multi
    ? item === 'all' ? '모든 유형 보기' : lit(item) ? `${ITEM_LABEL[item]} 빼기` : on.length ? `${ITEM_LABEL[item]} 문제도 보기` : `${ITEM_LABEL[item]} 문제만 보기`
    : item === active ? `${ITEM_LABEL[item]} 끄기`
    : item === 'blank' ? '빈칸: 셀로판지 판을 올려 핵심어를 가려요' : `${ITEM_LABEL[item]} 문제 풀기`);

  // 가운데 버튼: 개념은 켜진 것, 📒는 거르는 유형(하나 = 그 아이콘, 둘 = 두 아이콘을 작게 겹쳐), 없으면 ⚔️. 숫자 · 글자는 쓰지 않는다
  const hubIcon = active ? <ItemIcon item={active} on size={20} />
    : multi && on.length === 1 && on[0] ? <ItemIcon item={on[0]} on size={20} />
    : multi && on.length > 1 ? <span className="rail-hub-pair">{on.map((f) => <ItemIcon key={f} item={f} on size={15} />)}</span>
    : <Swords size={20} aria-hidden />;
  const hubOn = on.length > 0;
  const hubLabel = active ? `${ITEM_LABEL[active]} 끄기` : multi && hubOn ? `도전: ${on.map((f) => ITEM_LABEL[f]).join(' · ')}만` : '도전';
  const challenge = phone ? (
    <span className="rail-dial-wrap" ref={wrap}>
      <button type="button" data-tour="challenge" className={`rail-btn rail-dial-hub ${hubOn ? 'on' : ''}`}
        aria-pressed={hubOn} aria-expanded={active ? undefined : open} aria-label={hubLabel}
        onClick={() => { if (active) { closeDial(); onOff(); } else if (open) closeDial(); else openDial(); }}>
        {hubIcon}
      </button>
      {open && (
        <span className={`rail-dial ${settle ? 'settle' : ''}`} role="group" aria-label={multi ? '오답노트 유형 (← → 로 돌려요)' : '도전 고르기 (← → 로 돌려요)'}
          style={{ '--dial-r': `${WHEEL_RADIUS}px` } as CSSProperties}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={(e) => onUp(e)} onPointerCancel={(e) => onUp(e, true)} onKeyDown={onKey}>
          {/* 칸 사이 빈 곳을 잡아도 돌아가게 깐 바닥 (누르기만 하면 닫힘) */}
          <span className="rail-dial-pad" aria-hidden />
          {items.map((item, i) => (
            <button key={item} type="button" tabIndex={i === top ? 0 : -1}
              className={`rail-dial-item ${lit(item) ? 'on' : ''} ${i === top ? 'top' : ''}`}
              style={{ '--a': `${wheelAngle(i, rot)}deg`, '--s': wheelScale(i, rot), '--i': i } as CSSProperties}
              disabled={disabled(item)} aria-pressed={lit(item)} aria-label={itemLabel(item)}
              onClick={() => { if (!swallowClick.current) choose(i); }}>
              <ItemIcon item={item} on={false} size={22} />
              {dot(item)}
            </button>
          ))}
        </span>
      )}
    </span>
  ) : (
    <span className="rail-group" data-tour="challenge">
      {items.map((item) => (
        <button key={item} type="button" className={`rail-btn ${lit(item) ? 'on' : ''}`} aria-pressed={lit(item)} disabled={disabled(item)}
          onClick={() => pressPc(item)} aria-label={itemLabel(item)} title={pcTitle(item)}>
          <ItemIcon item={item} on={lit(item)} size={20} />
          {dot(item)}
        </button>
      ))}
    </span>
  );

  return (
    <nav className={`subject-rail ${phone && listening ? 'listening' : ''}`} aria-label="학습 도구">
      {phone && <span className="rail-listen-bar" ref={listenSlot} />}
      {!phone && <button type="button" className="rail-btn" onClick={onHome} aria-label="홈으로" title="홈으로"><Home size={20} aria-hidden /></button>}
      <button type="button" data-tour="toc" className={`rail-btn ${tocOpen ? 'on' : ''}`} onClick={onToc} aria-expanded={tocOpen} aria-label="목차" title={tocOpen ? "목차 닫기" : "목차 열기"}>
        {tocOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
      </button>
      <i className="rail-sep" aria-hidden />
      {challenge}
      <i className="rail-sep" aria-hidden />
      {/* 📒 오답노트: 범위 판 → 목록. 켜져 있을 때 다시 누르면 보던 개념으로. 지금 보는 쪽 책이 앞 */}
      <button type="button" data-tour="notes" className={`rail-btn ${notes ? 'on notes-on' : ''}`} aria-pressed={notes} onClick={onNotes}
        aria-label={notes ? '오답노트 닫기' : '오답노트'} title={notes ? '오답노트 닫기' : '오답노트'}>
        <img className="rail-img" src={notes ? '/icons/books-wrong.svg' : '/icons/books-concept.svg'} alt="" />
      </button>
      {!phone && <><span className="rail-space" />{settings}</>}
    </nav>
  );
}
