/**
 * 머리줄 🐾 — 펫쌤 설명 보기 메뉴: 모두 펼치기/접기 + 어느 펫쌤으로 볼지(📘 교과서 · 🔥 도파민).
 * 항목·단원 옆 🐾와 🎧도 여기서 고른 펫쌤을 쓴다. 고른 것은 이 브라우저에 기억(view.ts).
 */
import { useEffect, useRef, useState } from 'react';
import type { PetVoice } from '../../../types/schema';

const VOICES: { id: PetVoice; label: string; hint: string }[] = [
  { id: 'textbook', label: '📘 교과서 펫쌤', hint: '차근차근 풀어 쓴 설명' },
  { id: 'hype', label: '🔥 도파민 펫쌤', hint: '귀에 쏙 들어오게 신나는 설명' },
];

export function PetMenu({ showNotes, voice, hasHype, onShow, onVoice }: {
  showNotes: boolean; voice: PetVoice; hasHype: boolean; onShow: (on: boolean) => void; onVoice: (v: PetVoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  // 바깥을 누르거나 Esc면 닫는다
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <span className="pet-menu" ref={box}>
      <button className={`magic-btn ${showNotes ? 'on' : ''}`} onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}
        aria-label="펫쌤 설명 보기 고르기" title="펫쌤 설명: 펼치기 · 어느 펫쌤으로 볼지">
        {voice === 'hype' && hasHype ? '🔥' : '🐾'}
      </button>
      {open && (
        <div className="pet-pop" role="menu" aria-label="펫쌤 설명">
          <button role="menuitemcheckbox" aria-checked={showNotes} className={showNotes ? 'on' : ''} onClick={() => onShow(!showNotes)}>
            <strong>{showNotes ? '모두 펼쳐 둠' : '접어 둠 (필기만)'}</strong>
            <small>{showNotes ? '누르면 접어요' : '누르면 모든 설명을 펼쳐요'}</small>
          </button>
          <hr />
          {VOICES.map((v) => {
            const off = v.id === 'hype' && !hasHype;
            return (
              <button key={v.id} role="menuitemradio" aria-checked={voice === v.id} className={voice === v.id ? 'on' : ''} disabled={off}
                onClick={() => { onVoice(v.id); setOpen(false); }}>
                <strong>{v.label}</strong>
                <small>{off ? '아직 이 과목에 없어요' : v.hint}</small>
              </button>
            );
          })}
        </div>
      )}
    </span>
  );
}
