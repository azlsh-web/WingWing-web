/**
 * 머리줄 버튼 둘.
 *   펫쌤 얼굴 = 펫쌤 설명 켜기/끄기만 (누르면 바로 바뀐다). 🎧로 읽는 동안엔 이 얼굴이 들썩인다(얼굴은 하나만)
 *   ⚙️ 설정 = 3열 패널: 어느 펫쌤 · 출처 쪽 · 글씨 크기 · 사용법 · 계정
 * 🎧 듣기도 여기서 고른 펫쌤을 쓴다.
 */
import type { ReactNode } from 'react';
import { TEXT_SCALES } from './view';
import { Settings } from 'lucide-react';
import { PET_VOICES, type PetVoice } from '../../../types/schema';
import { PetFace } from './Pet';
import { PETS } from './pets';

/** hasNotes = 이 과목에 펫쌤 설명이 하나라도 있는지. 없으면 켜도 바뀌는 게 없으니 누를 수 없게 막는다 */
export function PetToggle({ showNotes, voice, onShow, hasNotes = true }: { showNotes: boolean; voice: PetVoice; onShow: (on: boolean) => void; hasNotes?: boolean }) {
  const on = hasNotes && showNotes;
  return (
    <span className="pet-menu">
      <button className={`magic-btn ${on ? 'on' : ''}`} onClick={() => onShow(!showNotes)} aria-pressed={on} disabled={!hasNotes}
        aria-label={hasNotes ? '펫쌤 설명 켜기·끄기' : '펫쌤 설명이 아직 없어요'}
        title={!hasNotes ? '아직 펫쌤 설명이 없어요' : showNotes ? `${PETS[voice].name} 설명 끄기` : `${PETS[voice].name} 설명 켜기`}>
        <PetFace voice={voice} size={26} title="" />
      </button>
    </span>
  );
}

/** ⚙️ 설정 버튼 — 누르면 3열(폰은 아래 시트)에 설정 패널이 열린다 */
export function SettingsButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button className={`magic-btn ${open ? 'on' : ''}`} onClick={onToggle} aria-pressed={open}
      data-tour="settings" aria-label="설정" title="설정: 펫쌤 · 출처 쪽 · 글씨 크기 · 계정">
      <Settings size={18} aria-hidden />
    </button>
  );
}

/** ⚙️ 설정 패널 (3열): 펫쌤 · 출처 쪽 · 글씨 크기 · 사용법 · 계정(앱 셸이 넘김) */
export function SettingsPanel({ voice, voicesHere, onVoice, showSources, onSources, textScale, onTextScale, onHelp, onClose, account }: {
  voice: PetVoice;
  /** 이 과목에 설명이 있는 쌤. 없는 쌤도 고를 수는 있다(설명이 생기면 바로 그 쌤으로) */
  voicesHere: ReadonlySet<PetVoice>; onVoice: (v: PetVoice) => void; showSources: boolean; onSources: (on: boolean) => void;
  /** 글씨 크기 (이 기기) */
  textScale: number; onTextScale: (v: number) => void;
  onHelp: () => void;
  onClose: () => void;
  /** 계정 칸(닉네임 · 관리자 모드 · 로그아웃) — 앱 셸이 넘긴다 */
  account?: ReactNode;
}) {
  return (
    <section className="qp set-panel-wrap" aria-label="설정">
      <header className="qp-head">
        <div className="qp-title"><strong>⚙️ 설정</strong></div>
        <button className="st-close" onClick={onClose} aria-label="설정 닫기">✕</button>
      </header>
      <div className="pet-pop set-panel">
        <p className="set-label">펫쌤</p>
        {PET_VOICES.map((v) => {
          const off = voicesHere.size > 0 && !voicesHere.has(v);
          return (
            <button key={v} role="radio" aria-checked={voice === v} className={`pet-pick ${voice === v ? 'on' : ''}`}
              onClick={() => onVoice(v)}>
              <PetFace voice={v} size={40} title="" />
              <span><strong>{PETS[v].name}</strong><small>{off ? `${PETS[v].tagline} · 이 과목엔 아직 없어요` : PETS[v].tagline}</small></span>
            </button>
          );
        })}
        <hr />
        <button role="switch" aria-checked={showSources} className={`set-switch ${showSources ? 'on' : ''}`} onClick={() => onSources(!showSources)}>
          <span><strong>출처 쪽 보이기</strong><small>항목 끝에 '교재 12쪽'처럼 붙고, 누르면 그 쪽만 열려요</small></span>
          <i className="set-knob" aria-hidden />
        </button>
        <hr />
        <p className="set-label">글씨 크기 <small className="muted">이 기기만 · 본문과 문제</small></p>
        <div className="set-scale" role="radiogroup" aria-label="글씨 크기">
          {TEXT_SCALES.map((s) => (
            <button key={s.value} role="radio" aria-checked={textScale === s.value} className={textScale === s.value ? 'on' : ''}
              style={{ fontSize: `${Math.round(12 * s.value)}px` }} onClick={() => onTextScale(s.value)}>{s.label}</button>
          ))}
        </div>
        <hr />
        <button className="set-help" onClick={onHelp}><span><strong>❔ 사용법 다시 보기</strong></span></button>
        {/* ✨ 새 기능: 안 본 소식이 있을 때만 여기에 뜬다(WhatsNew가 그림), 다 보면 사라짐 */}
        <span className="news-slot" />
        {account && <><hr /><p className="set-label">계정</p>{account}</>}
      </div>
    </section>
  );
}
