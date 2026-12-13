/**
 * 과목 밖 화면의 왼쪽 줄(ShellRail)과 ⚙ 버튼 — 과목 화면 줄(Rail.tsx)과 같은 모양 · 같은 CSS(Rail.css).
 * 따로 둔 까닭: 앱 셸이 홈 첫 화면에 그리는데, 과목 줄 코드(🎮 · ☰ 아이콘 등)까지 홈 번들에 딸려 오지 않게 (2026-12-12)
 */
import { Home, Settings, X } from 'lucide-react';
import { PresenceButton } from '../../components/Presence';
import './Rail.css';

/** ⚙️ 설정 버튼 — 누르면 설정 판이 뜬다 (PC는 왼쪽 줄 맨 아래, 폰 과목 화면은 ☰ 목차 판 맨 위 줄 오른쪽 · 과목 밖은 아래 막대 오른쪽) */
export function SettingsButton({ open, onToggle, className = 'magic-btn' }: { open: boolean; onToggle: () => void; className?: string }) {
  return (
    <button type="button" className={`${className} ${open ? 'on' : ''}`} onClick={onToggle} aria-expanded={open}
      data-tour="settings" aria-label="설정" data-tip={open ? '설정 닫기' : '설정: 펫쌤 · 소리 · 출처 쪽 · 글씨 크기 · 계정'}>
      {/* 열려 있으면 ×: ☰ 목차 · 필터와 같은 모양 (사용자 2026-12-01) */}
      {open ? <X size={20} aria-hidden /> : <Settings size={20} aria-hidden />}
    </button>
  );
}

/**
 * 과목 밖 화면(홈 · 🪄 만들기 · 요금제 · 결제 결과 · 관리자)의 왼쪽 줄 — 어느 화면이든 1열이 있게 (사용자 2026-12-12).
 * 과목 화면 줄(Rail)과 같은 틀 · 같은 버튼 자리: PC = 맨 위 🏠 … 맨 아래 ⚙, 폰 = 아래 막대 🏠 · ⚙ 두 칸.
 * 과목 전용 버튼(개념 · 문제집 · 🎮 · ☰)은 과목 안에서만. atHome = 지금 홈(🏠가 켜진 색)
 */
export function ShellRail({ atHome, onHome, settingsOpen, onSettings, presence = false }: {
  atHome: boolean;
  onHome: () => void;
  settingsOpen: boolean;
  onSettings: () => void;
  /** ⚙ 위 접속 현황 [👥 N] (2026-12-13) */
  presence?: boolean;
}) {
  return (
    <nav className="subject-rail shell-rail" aria-label="화면 이동">
      <button type="button" className={`rail-btn rail-home${atHome ? ' on' : ''}`} onClick={onHome} aria-current={atHome ? 'page' : undefined}
        aria-label="홈으로" data-tip={atHome ? '홈' : '홈으로'}>
        <Home size={20} aria-hidden />
      </button>
      {presence && <PresenceButton />}
      <SettingsButton className="rail-btn rail-panel-btn" open={settingsOpen} onToggle={onSettings} />
    </nav>
  );
}
