/**
 * 학습 화면 버튼 한 줄 — 맨 윗줄 없이 버튼을 한곳에 모은다 (설계 지도 F0, 사용자 2026-11-27 · 11-28 폰 다이얼).
 * PC = 왼쪽 세로 줄: ⌂ · ☰ │ 빈칸 · OX · 3지 · 5지 │ 📒 … 맨 아래 ⚙   (네 개를 따로 — PC는 다이얼 없음)
 * 폰 = 아래 막대:   ☰ │ ⚔️ │ 📒   (세 칸 등분, ⌂ · ⚙는 ☰ 목차 판 맨 위 줄)
 *   ⚔️ 도전 = 다이얼: 누르면 네 개가 막대 위로 부채꼴로 펼쳐진다. 하나를 고르면 가운데 버튼이 그 아이콘으로 바뀌고 켜진다.
 *   켜진 채 다시 누르면 바로 꺼진다(개념으로 · 📒는 유형 거르기만 풀림).
 * 네 개(PC 줄 · 폰 다이얼 같음): 개념을 볼 때는 빈칸 · OX · 3지 · 5지(공부 순서대로 놓았을 뿐, 아무거나),
 *   📒 오답노트 목록에서는 모두 · OX · 3지 · 5지 = 목록 유형 거르기 (사용자 2026-11-28).
 * 🎧 듣기는 줄에 없다 — 개념을 읽을 때만 개념 칸 오른쪽 아래에 떠 있다. 폰에서 듣는 동안은 이 막대가 통째로 듣기 조작이 된다.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Home, Menu, Swords } from 'lucide-react';
import { QUIZ_FORMAT_LABEL } from '../../types/schema';
import { FormatIcon } from './quiz/FormatIcon';
import { RAIL_FORMATS, type RailFormat } from './railFormat';
import './Rail.css';

/** 네 칸 중 하나: 빈칸(셀로판지) · 모두(📒 유형 거르기 풀기) · 유형 */
export type DialItem = 'blank' | 'all' | RailFormat;
type Progress = { share: number | null; solved: number; total: number };

const ITEM_LABEL: Record<DialItem, string> = { blank: '빈칸', all: '모두', ...QUIZ_FORMAT_LABEL };

function ItemIcon({ item, on, size }: { item: DialItem; on: boolean; size: number }) {
  if (item === 'blank') return <img className="rail-img" src={on ? '/icons/blank-on.svg' : '/icons/blank-off.svg'} alt="" />;
  return <FormatIcon format={item === 'all' ? null : item} size={size} />;
}

export function Rail({ phone, tocOpen, notes, dial, active, progress, disabled, onHome, onToc, onPick, onOff, onNotes, listening, listenSlot, settings }: {
  phone: boolean;
  tocOpen: boolean;
  notes: boolean;
  /** 네 칸이 무엇인지 — 개념(빈칸 · 유형) / 📒 목록(모두 · 유형) */
  dial: 'concept' | 'notes';
  /** 지금 켜진 것 — PC는 그 버튼, 폰은 가운데 버튼이 그 아이콘으로 켜진다. 없으면 폰은 ⚔️ */
  active: DialItem | null;
  /** 유형마다 진행 점: 그 유형 패널 범위에서 풀어 본 문제 / 전체 (개념일 때만). 빈칸은 끝이 없어 점이 없다 */
  progress: Record<RailFormat, Progress>;
  /** 고를 수 없는 칸 (목차가 없으면 유형 · 📒 범위에 그 유형 문제가 없으면 그 유형) */
  disabled: (item: DialItem) => boolean;
  onHome: () => void;
  onToc: () => void;
  onPick: (item: DialItem) => void;
  /** 켜진 것을 다시 누름 */
  onOff: () => void;
  onNotes: () => void;
  /** 폰에서 듣는 중 — 막대의 버튼을 감추고 듣기 조작만 */
  listening: boolean;
  /** 폰 막대 안 듣기 조작 자리 (Listen이 여기에 그린다) */
  listenSlot: (el: HTMLElement | null) => void;
  /** ⚙ 버튼 — PC만 (폰은 ☰ 판 안) */
  settings: ReactNode;
}) {
  // 다이얼은 연 순간의 상태(켜진 것 · 화면)를 기억한다 — 다른 일로 그게 바뀌면 저절로 닫힌 셈
  const openKey = `${active}|${dial}|${tocOpen}|${listening}|${phone}`;
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === openKey;
  const setOpen = (v: boolean) => setOpenedAt(v ? openKey : null);
  const wrap = useRef<HTMLSpanElement>(null);
  const items: DialItem[] = [dial === 'notes' ? 'all' : 'blank', ...RAIL_FORMATS];
  // 📒 목록에서 거르기가 없으면 '모두'가 지금 것
  const current: DialItem | null = active ?? (dial === 'notes' ? 'all' : null);

  // 다이얼은 바깥을 누르거나 Esc면 닫힌다 (팝업 공통 규칙)
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpenedAt(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpenedAt(null); wrap.current?.querySelector<HTMLElement>('.rail-dial-hub')?.focus(); } };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', esc, true);
    // 펼치면 지금 것(없으면 첫 칸)에 포커스 — 키보드로 바로 고른다
    wrap.current?.querySelector<HTMLElement>('.rail-dial-item.cur:not(:disabled), .rail-dial-item:not(:disabled)')?.focus();
    return () => { document.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', esc, true); };
  }, [open]);

  const progressOf = (item: DialItem) => (dial === 'concept' && item !== 'blank' && item !== 'all' ? progress[item] : null);
  const itemLabel = (item: DialItem) => {
    const p = progressOf(item);
    return `${ITEM_LABEL[item]}${p && p.share !== null ? ` (${p.total}문제 중 ${p.solved}문제 풀어 봄)` : ''}`;
  };
  // 귀퉁이 작은 원: 초록이 차오른다 (다 풀어 보면 꽉 참)
  const dot = (item: DialItem) => {
    const p = progressOf(item);
    return p && p.share !== null && <i className="rail-pg" style={{ '--p': `${Math.round(p.share * 100)}%` } as CSSProperties} aria-hidden />;
  };
  // PC: 켜진 것을 다시 누르면 끈다. 📒의 '모두'는 이미 모두면 할 일이 없다
  const pressPc = (item: DialItem) => {
    if (item === active) onOff();
    else if (item !== current) onPick(item);
  };
  const pcTitle = (item: DialItem) => (item === active ? `${ITEM_LABEL[item]} 끄기`
    : dial === 'notes' ? `${ITEM_LABEL[item]} 문제만 보기`
    : item === 'blank' ? '빈칸: 셀로판지 판을 올려 핵심어를 가려요' : `${ITEM_LABEL[item]} 문제 풀기`);

  const hubLabel = active ? `${ITEM_LABEL[active]} 끄기` : '도전';
  const challenge = phone ? (
    <span className="rail-dial-wrap" ref={wrap}>
      <button type="button" data-tour="challenge" className={`rail-btn rail-dial-hub ${active ? 'on' : ''}`}
        aria-pressed={!!active} aria-expanded={active ? undefined : open} aria-label={hubLabel}
        onClick={() => { if (active) { setOpen(false); onOff(); } else setOpen(!open); }}>
        {active ? <ItemIcon item={active} on size={20} /> : <Swords size={20} aria-hidden />}
      </button>
      {open && (
        <span className="rail-dial" role="group" aria-label={dial === 'notes' ? '오답노트 유형' : '도전 고르기'}>
          {items.map((item, i) => (
            <button key={item} type="button" className={`rail-dial-item ${current === item ? 'cur' : ''}`} style={{ '--i': i } as CSSProperties}
              disabled={disabled(item)} aria-pressed={current === item} aria-label={itemLabel(item)}
              onClick={() => { setOpen(false); onPick(item); }}>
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
        <button key={item} type="button" className={`rail-btn ${current === item ? 'on' : ''}`} aria-pressed={current === item} disabled={disabled(item)}
          onClick={() => pressPc(item)} aria-label={itemLabel(item)} title={pcTitle(item)}>
          <ItemIcon item={item} on={current === item} size={20} />
          {dot(item)}
        </button>
      ))}
    </span>
  );

  return (
    <nav className={`subject-rail ${phone && listening ? 'listening' : ''}`} aria-label="학습 도구">
      {phone && <span className="rail-listen-bar" ref={listenSlot} />}
      {!phone && <button type="button" className="rail-btn" onClick={onHome} aria-label="홈으로" title="홈으로"><Home size={20} aria-hidden /></button>}
      <button type="button" data-tour="toc" className={`rail-btn ${tocOpen ? 'on' : ''}`} onClick={onToc} aria-expanded={tocOpen} aria-label="목차" title="목차: 누르면 그 자리로">
        <Menu size={20} aria-hidden />
      </button>
      <i className="rail-sep" aria-hidden />
      {challenge}
      <i className="rail-sep" aria-hidden />
      {/* 📒 오답노트: 범위 판 → 목록. 켜져 있을 때 다시 누르면 보던 개념으로. 지금 보는 쪽 책이 앞 */}
      <button type="button" data-tour="notes" className={`rail-btn ${notes ? 'on notes-on' : ''}`} aria-pressed={notes} onClick={onNotes}
        aria-label={notes ? '오답노트 닫기' : '오답노트'} title={notes ? '📖 개념으로 돌아가기' : '📒 오답노트'}>
        <img className="rail-img" src={notes ? '/icons/books-wrong.svg' : '/icons/books-concept.svg'} alt="" />
      </button>
      {!phone && <><span className="rail-space" />{settings}</>}
    </nav>
  );
}
