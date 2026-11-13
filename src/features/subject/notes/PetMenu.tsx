/**
 * 머리줄 펫쌤 얼굴 — 펫쌤 설명 보기 메뉴: 모두 펼치기/접기(설명 켜고 끄기는 여기서만) + 어느 펫쌤으로 볼지.
 * 🎧 듣기도 여기서 고른 펫쌤을 쓴다. 고른 것은 이 브라우저에 기억(view.ts).
 */
import { useEffect, useRef, useState } from 'react';
import type { PetVoice } from '../../../types/schema';
import { PetFace } from './Pet';
import { PETS } from './pets';

const VOICES: PetVoice[] = ['textbook', 'hype'];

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
        <PetFace voice={voice === 'hype' && hasHype ? 'hype' : 'textbook'} size={26} title="" />
      </button>
      {open && (
        <div className="pet-pop" role="menu" aria-label="펫쌤 설명">
          <button role="menuitemcheckbox" aria-checked={showNotes} className={showNotes ? 'on' : ''} onClick={() => onShow(!showNotes)}>
            <strong>{showNotes ? '모두 펼쳐 둠' : '접어 둠 (필기만)'}</strong>
            <small>{showNotes ? '누르면 접어요' : '누르면 모든 설명을 펼쳐요'}</small>
          </button>
          <hr />
          {VOICES.map((v) => {
            const off = v === 'hype' && !hasHype;
            return (
              <button key={v} role="menuitemradio" aria-checked={voice === v} className={`pet-pick ${voice === v ? 'on' : ''}`} disabled={off}
                onClick={() => { onVoice(v); setOpen(false); }}>
                <PetFace voice={v} size={40} title="" />
                <span><strong>{PETS[v].name}</strong><small>{off ? '아직 이 과목에 없어요' : PETS[v].tagline}</small></span>
              </button>
            );
          })}
        </div>
      )}
    </span>
  );
}
