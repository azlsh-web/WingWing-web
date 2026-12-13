/**
 * 과목 밖 화면의 틀: [왼쪽 줄(1열) | 화면]. 어느 화면에서든 과목 화면과 같은 자리에 같은 줄이 있게 (사용자 2026-12-12).
 * - PC: 왼쪽 세로 줄 맨 위 🏠 · 맨 아래 ⚙. ⚙ 설정 판은 줄 바로 옆에 열리고 화면이 그만큼 비켜 준다
 * - 폰: 아래 막대 🏠 · ⚙ 두 칸. ⚙ 설정은 막대 위 화면 전체를 덮는다(×는 막대의 같은 자리)
 * 과목 화면은 자기 줄(features/subject/Rail)을 쓴다 — 줄 모양 · CSS는 같다(ShellRail) — 이 틀은 홈 · 🪄 만들기 · 요금제 · 결제 결과 · 관리자에.
 * 로그인 · 계정 안내 화면은 갈 곳이 없어 틀 없이 그대로.
 * 스크롤은 화면 칸 안에서만 — 줄은 늘 그 자리에 있다(과목 화면과 같다).
 */
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { ShellRail } from '../features/subject/ShellRail';
import { useTypingFlag } from '../features/subject/screenFlags';
import { Loading, SkelLines } from '../ui';
import type { ViewPrefs } from './contracts';
import './AppFrame.css';

// 설정 판은 홈 첫 화면 번들에 넣지 않는다(펫쌤 그림 · 소리 설정까지 커진다). 대신 화면이 뜨고 한가할 때 미리 받아 둔다 —
// ⚙를 누른 뒤에 받기 시작하면 잠깐 회색 뼈대만 번쩍였다 (2026-12-13)
const loadSettings = () => import('../features/subject/notes/AppSettings');
const AppSettings = lazy(loadSettings);

export function AppFrame({ atHome = false, onHome, prefs, onPrefs, account, onHelp, children }: {
  /** 지금 홈인가 — 🏠가 켜진 색, 누르면 맨 위로 */
  atHome?: boolean;
  onHome: () => void;
  prefs?: ViewPrefs;
  onPrefs?: (patch: ViewPrefs) => void;
  /** ⚙ 안 계정 칸 (과목 화면과 같은 것) */
  account?: ReactNode;
  /** ⚙ ❔ 사용법 다시 보기 — 사용법 안내가 있는 화면만 */
  onHelp?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  // 폰: 글 쓰는 칸에 포커스가 있으면(키보드) 아래 막대를 숨긴다 — 과목 화면과 같은 지킴이
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  useTypingFlag(frame);
  // Esc · ✨ 새 기능 안내(WhatsNew가 보내는 신호)로 닫는다 — 과목 화면 ⚙와 같다.
  // 팝업(로그인 안내 · 닉네임 등)이 떠 있으면 Esc는 맨 위 팝업만 닫는다 — 뒤의 설정 판까지 한 번에 닫히지 않게
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setOpen(false); };
    const shut = () => setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('wingwing:close-settings', shut);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('wingwing:close-settings', shut); };
  }, [open]);
  useEffect(() => {
    const warm = () => { void loadSettings().catch(() => {}); };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(warm, 2000);
    return () => window.clearTimeout(id);
  }, []);
  const home = () => {
    close();
    if (atHome) document.querySelector('.app-frame-main')?.scrollTo({ top: 0, behavior: 'smooth' });
    else onHome();
  };
  return (
    <div ref={setFrame} className={`app-frame${open ? ' set-on' : ''}`}>
      <ShellRail atHome={atHome} onHome={home} settingsOpen={open} onSettings={() => setOpen((o) => !o)} />
      {open && (
        <aside className="app-set">
          <Suspense fallback={<Loading what="설정"><SkelLines n={6} /></Loading>}>
            <AppSettings prefs={prefs} onPrefs={onPrefs} account={account} onHelp={onHelp && (() => { close(); onHelp(); })} />
          </Suspense>
        </aside>
      )}
      <div className="app-frame-main">{children}</div>
    </div>
  );
}
