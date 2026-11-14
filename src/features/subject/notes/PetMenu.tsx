/**
 * 머리줄 오른쪽 위 두 버튼.
 *   펫쌤 얼굴 = 펫쌤 설명 켜기/끄기만 (누르면 바로 바뀐다)
 *   ⚙️ 설정 = 어느 펫쌤으로 볼지 · 출처 쪽 보이기
 * 🎧 듣기도 여기서 고른 펫쌤을 쓴다. 고른 것은 이 브라우저에 기억(view.ts).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Settings } from 'lucide-react';
import type { PetVoice } from '../../../types/schema';
import { PetFace } from './Pet';
import { PETS } from './pets';

const VOICES: PetVoice[] = ['textbook', 'hype'];

export function PetToggle({ showNotes, voice, onShow }: { showNotes: boolean; voice: PetVoice; onShow: (on: boolean) => void }) {
  return (
    <span className="pet-menu">
      <button className={`magic-btn ${showNotes ? 'on' : ''}`} onClick={() => onShow(!showNotes)} aria-pressed={showNotes}
        aria-label="펫쌤 설명 켜기·끄기" title={showNotes ? `${PETS[voice].name} 설명 끄기` : `${PETS[voice].name} 설명 켜기`}>
        <PetFace voice={voice} size={26} title="" />
      </button>
    </span>
  );
}

export function SettingsMenu({ voice, hasHype, onVoice, showSources, onSources, account }: {
  voice: PetVoice; hasHype: boolean; onVoice: (v: PetVoice) => void; showSources: boolean; onSources: (on: boolean) => void;
  /** 계정 칸(닉네임·로그아웃) — 앱 셸이 넘긴다 */
  account?: ReactNode;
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
    <span className="set-menu" ref={box}>
      <button className={`magic-btn ${open ? 'on' : ''}`} onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}
        data-tour="settings" aria-label="설정" title="설정: 펫쌤 · 출처 쪽 · 닉네임 · 로그아웃">
        <Settings size={18} aria-hidden />
      </button>
      {open && (
        <div className="pet-pop" role="menu" aria-label="설정">
          <p className="set-label">펫쌤</p>
          {VOICES.map((v) => {
            const off = v === 'hype' && !hasHype;
            return (
              <button key={v} role="menuitemradio" aria-checked={voice === v} className={`pet-pick ${voice === v ? 'on' : ''}`} disabled={off}
                onClick={() => onVoice(v)}>
                <PetFace voice={v} size={40} title="" />
                <span><strong>{PETS[v].name}</strong><small>{off ? '아직 이 과목에 없어요' : PETS[v].tagline}</small></span>
              </button>
            );
          })}
          <hr />
          <button role="menuitemcheckbox" aria-checked={showSources} className={`set-switch ${showSources ? 'on' : ''}`} onClick={() => onSources(!showSources)}>
            <span><strong>출처 쪽 보이기</strong><small>항목 끝에 '교재 12쪽'처럼 붙고, 누르면 그 쪽만 열려요</small></span>
            <i className="set-knob" aria-hidden />
          </button>
          {account && <><hr />{account}</>}
        </div>
      )}
    </span>
  );
}
