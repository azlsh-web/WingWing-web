/**
 * ⚙️ 설정 버튼과 3열 설정 패널: ⓪ 테마 2행 4열·배경 움직임(2026-11-26) ① 펫쌤(켜면 어느 쌤) ② 소리 ③ 출처 쪽 ④ 글씨 크기 ⑤ 계정 ⑥ 사용법 (사용자 2026-11-25).
 * 홈과 학습 화면이 같은 패널을 쓴다 — 홈은 HomeSettings(설정 값을 스스로 읽고 저장)로 감싸서.
 * [OFF | ON] 줄은 켜면 바로 아래에 상세 설정이 펼쳐진다.
 * 펫쌤을 켜면 본문에 펫쌤 설명이 보이고 🎧 듣기 버튼이 생긴다 — 끄면 둘 다 사라진다(필기만).
 * 머리줄의 펫쌤 얼굴 버튼은 없앴다: 켜고 끄는 곳이 둘이면 헷갈려서 설정 한 곳에서만.
 */
import { useState, type ReactNode } from 'react';
import type { ViewPrefs } from '../../../app/contracts';
import { TEXT_SCALES, loadShowNotes, loadShowSources, loadTextScale, loadVoice, saveShowNotes, saveShowSources, saveTextScale, saveVoice } from './view';
import { Settings } from 'lucide-react';
import { PET_VOICES, isPetVoice, type PetVoice } from '../../../types/schema';
import { PetFace } from './Pet';
import { PETS } from './pets';
import { SoundSettings } from '../sound/SoundSettings';
import { OnOff, ThemePicker, type ThemeId } from '../../../ui';
import { SOUND_ENABLED } from '../sound/prefs';
import '../settings.css';

/** ⚙️ 설정 버튼 — 누르면 3열(폰은 아래 시트)에 설정 패널이 열린다 */
export function SettingsButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button className={`magic-btn ${open ? 'on' : ''}`} onClick={onToggle} aria-pressed={open}
      data-tour="settings" aria-label="설정" title="설정: 펫쌤 · 소리 · 출처 쪽 · 글씨 크기 · 계정">
      <Settings size={18} aria-hidden />
    </button>
  );
}

/** ⚙️ 설정 패널 (3열): 펫쌤 · 소리 · 출처 쪽 · 글씨 크기 · 계정(앱 셸이 넘김) · 사용법 */
export function SettingsPanel({ onTheme, petOn, onPetOn, voice, voicesHere, onVoice, showSources, onSources, textScale, onTextScale, onHelp, onClose, account }: {
  /** 테마를 고르면 계정에 저장 */
  onTheme?: (id: ThemeId) => void;
  /** 펫쌤 켜짐 = 설명 보이기 + 🎧 듣기 */
  petOn: boolean; onPetOn: (on: boolean) => void;
  voice: PetVoice;
  /** 이 과목에 설명이 있는 쌤. 없는 쌤도 고를 수는 있다(설명이 생기면 바로 그 쌤으로). 비면(홈) 표시 없이 모두 */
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
        <ThemePicker onPick={onTheme} />
        <hr />
        <div className="set-onoff">
          <span><strong>펫쌤</strong><small>켜면 펫쌤 설명이 보이고 🎧로 읽어 줘요</small></span>
          <OnOff label="펫쌤" on={petOn} onChange={onPetOn} />
        </div>
        {petOn && PET_VOICES.map((v) => {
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
        {/* 소리는 다시 기획하는 동안 숨긴다 (구분선도 같이) */}
        {SOUND_ENABLED && <><SoundSettings /><hr /></>}
        <div className="set-onoff">
          <span><strong>출처 쪽 보이기</strong><small>항목 끝에 '교재 12쪽'처럼 붙고, 누르면 그 쪽만 열려요</small></span>
          <OnOff label="출처 쪽 보이기" on={showSources} onChange={onSources} />
        </div>
        <hr />
        <p className="set-label">글씨 크기 <small className="muted">이 기기만 · 본문과 문제</small></p>
        <div className="set-scale" role="radiogroup" aria-label="글씨 크기">
          {TEXT_SCALES.map((s) => (
            <button key={s.value} role="radio" aria-checked={textScale === s.value} className={textScale === s.value ? 'on' : ''}
              style={{ fontSize: `${Math.round(12 * s.value)}px` }} onClick={() => onTextScale(s.value)}>{s.label}</button>
          ))}
        </div>
        {account && <><hr /><p className="set-label">계정</p>{account}</>}
        <hr />
        <button className="set-help" onClick={onHelp}><span><strong>❔ 사용법 다시 보기</strong></span></button>
        {/* ✨ 새 기능: 안 본 소식이 있을 때만 여기에 뜬다(WhatsNew가 그림), 다 보면 사라짐 */}
        <span className="news-slot" />
      </div>
    </section>
  );
}

/** 홈의 ⚙️ — 학습 화면과 같은 패널. 과목이 없으니 설정 값을 스스로 읽고(계정 값 → 이 브라우저) 저장한다 */
export function HomeSettings({ prefs, onPrefs, onHelp, onClose, account }: {
  prefs?: ViewPrefs; onPrefs?: (patch: ViewPrefs) => void; onHelp: () => void; onClose: () => void; account?: ReactNode;
}) {
  const [petOn, setPetOn] = useState(() => prefs?.showNotes ?? loadShowNotes());
  const [voice, setVoice] = useState<PetVoice>(() => (isPetVoice(prefs?.voice) ? prefs.voice : loadVoice()));
  const [showSources, setShowSources] = useState(() => prefs?.showSources ?? loadShowSources());
  const [textScale, setTextScale] = useState(loadTextScale);
  return (
    <SettingsPanel
      onTheme={(t) => onPrefs?.({ theme: t })}
      petOn={petOn} onPetOn={(on) => { saveShowNotes(on); setPetOn(on); onPrefs?.({ showNotes: on }); }}
      voice={voice} voicesHere={new Set()} onVoice={(v) => { saveVoice(v); setVoice(v); onPrefs?.({ voice: v }); }}
      showSources={showSources} onSources={(on) => { saveShowSources(on); setShowSources(on); onPrefs?.({ showSources: on }); }}
      textScale={textScale} onTextScale={(v) => { saveTextScale(v); setTextScale(v); }}
      onHelp={onHelp} onClose={onClose} account={account} />
  );
}
