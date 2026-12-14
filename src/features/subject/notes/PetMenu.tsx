/**
 * ⚙️ 설정 패널(버튼은 ShellRail.tsx의 SettingsButton): ⓪ 테마 2행 4열·배경 움직임(2026-11-26) ① 펫쌤(켜면 어느 쌤 · 🎧 목소리, 2026-12-12) ② 소리 ③ 출처 쪽 ④ 글씨 크기 ⑤ 계정 ⑥ 사용법 (사용자 2026-11-25).
 * [OFF | ON] 줄은 켜면 바로 아래에 상세 설정이 펼쳐진다.
 * 펫쌤을 켜면 본문에 펫쌤 설명이 보이고 🎧 듣기 버튼이 생긴다 — 끄면 둘 다 사라진다(필기만).
 * 머리줄의 펫쌤 얼굴 버튼은 없앴다: 켜고 끄는 곳이 둘이면 헷갈려서 설정 한 곳에서만.
 * 과목 밖 화면(홈 · 🪄 · 요금제 · 관리자)의 ⚙도 같은 판이다 — AppSettings.tsx가 감싼다 (2026-12-12)
 */
import type { ReactNode } from 'react';
import { FEATURES } from '../../../app/features';
import { QUIZ_VIEWS, TEXT_SCALES, type QuizView } from './view';
import { PET_VOICES, type PetVoice } from '../../../types/schema';
import { PetFace } from './Pet';
import { PETS } from './pets';
import { TtsVoicePick } from './TtsVoicePick';
import { SoundSettings } from '../sound/SoundSettings';
import { OnOff, ThemePicker, type ThemeId } from '../../../ui';
import { SOUND_ENABLED } from '../sound/prefs';
import '../settings.css';
import { navigate } from '../../../utils/hashRoute';

/** 기말 발표판 (claude.ai 공개 페이지) */
const TALK_URL = 'https://claude.ai/artifact/Rmpywj5nTUatyDPdwdcmuY';

/** 폰에서 아직 브라우저로 보고 있으면 "홈 화면에 추가" 한 줄 — 주소창이 없어져 읽는 칸이 넓어진다. 이미 앱으로 열었거나 PC면 안 보인다 */
function installTip(): string | null {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return null;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return null;
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return '아이폰: 사파리 공유 → 홈 화면에 추가로 열면 주소창 없이 넓게 보여요';
  if (/Android/.test(ua)) return '안드로이드: 크롬 ⋮ → 홈 화면에 추가로 열면 주소창 없이 넓게 보여요';
  return null;
}

/** ⚙️ 설정 패널 (3열): 펫쌤 · 소리 · 출처 쪽 · 글씨 크기 · 계정(앱 셸이 넘김) · 사용법 */
export function SettingsPanel({ onTheme, petOn, onPetOn, voice, voicesHere, onVoice, showSources, onSources, textScale, onTextScale, quizView, onQuizView, onHelp, onManage, account }: {
  /** 테마를 고르면 계정에 저장 */
  onTheme?: (id: ThemeId) => void;
  /** 펫쌤 켜짐 = 설명 보이기 + 🎧 듣기 */
  petOn: boolean; onPetOn: (on: boolean) => void;
  voice: PetVoice;
  /** 이 과목에 설명이 있는 쌤. 없는 쌤도 고를 수는 있다(설명이 생기면 바로 그 쌤으로). 비면(홈) 표시 없이 모두 */
  voicesHere: ReadonlySet<PetVoice>; onVoice: (v: PetVoice) => void; showSources: boolean; onSources: (on: boolean) => void;
  /** 글씨 크기 (이 기기) */
  textScale: number; onTextScale: (v: number) => void;
  /** 문제 풀기 모양 (이 기기) — 문제집이 있는 과목 화면만 넘긴다. 없으면 그 줄을 그리지 않는다 */
  quizView?: QuizView; onQuizView?: (v: QuizView) => void;
  /** ❔ 사용법 다시 보기 — 사용법 안내가 있는 화면(과목 · 홈)만 넘긴다. 없으면 그 줄을 그리지 않는다 */
  onHelp?: () => void;
  /** 닫기는 ⚙️를 다시 누르거나 바깥을 누른다 — 패널 안에 ✕·제목 줄은 두지 않는다 (사용자 2026-11-26) */
  onClose?: () => void;
  /** 내 과목이면 '과목 관리' — 홈 ✎와 같은 주인 판을 연다 (2026-12-08) */
  onManage?: () => void;
  /** 계정 칸(닉네임 · 로그아웃 · 관리자면 관리자 화면) — 앱 셸이 넘긴다 */
  account?: ReactNode;
}) {
  const tip = installTip();
  return (
    <section className="qp set-panel-wrap" aria-label="설정">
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
        {petOn && <TtsVoicePick voice={voice} />}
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
        {quizView && onQuizView && <>
          <p className="set-label">문제 풀기 <small className="muted">이 기기만 · 한 문제씩은 펫쌤과 진행도를 보며 넘겨요</small></p>
          <div className="set-scale" role="radiogroup" aria-label="문제 풀기">
            {QUIZ_VIEWS.map((v) => (
              <button key={v.value} role="radio" aria-checked={quizView === v.value} className={quizView === v.value ? 'on' : ''}
                onClick={() => onQuizView(v.value)}>{v.label}</button>
            ))}
          </div>
        </>}
        {onManage && <><hr /><button className="set-help" onClick={onManage}><strong>✎ 과목 관리</strong><small>{FEATURES.magic ? '🪄 · ' : ''}공개 · 펜툴 · 신고 · 달력</small></button></>}
        {account && <><hr /><p className="set-label">계정</p>{account}</>}
        <hr />
        <button className="set-help" onClick={() => navigate('/plans')}><strong>요금제</strong><small>AI에게 물어보기 횟수 · 과목 수 · 자료 용량</small></button>
        {onHelp && <><hr /><button className="set-help" onClick={onHelp}><span><strong>❔ 사용법 다시 보기</strong></span></button></>}
        {tip && <p className="set-label">{tip}</p>}
        {/* 기말 발표(2026-12-14): 강의실 컴퓨터에서 사이트만 열면 발표판으로 가게 — Gmail이 발표 파일(zip 안 .js)을 막아서 */}
        <hr />
        <button className="set-help" onClick={() => window.open(TALK_URL, '_blank', 'noopener')}><strong>발표 자료</strong><small>WingWing 기말 발표 (새 탭)</small></button>
        {/* ✨ 새 기능: 안 본 소식이 있을 때만 여기에 뜬다(WhatsNew가 그림), 다 보면 사라짐 */}
        <span className="news-slot" />
      </div>
    </section>
  );
}
