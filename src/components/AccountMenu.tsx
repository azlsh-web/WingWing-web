/**
 * ⚙️ 설정 안의 계정 칸: 내 이름 · 닉네임 바꾸기 · 로그아웃.
 * 화면 모서리에 계정 패널을 띄우지 않는다 — 관리자도 친구들과 같은 화면을 보게(관리 모드 전환만 오른쪽 아래에 따로).
 * AccountItems는 학습 화면 ⚙️ 메뉴 안에, AccountMenu는 ⚙️ 버튼째로 홈 머리줄에 들어간다(앱 셸이 넘긴다).
 */
import { Settings } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import NicknameDialog from './NicknameDialog';
import { useAuth } from '../contexts/AuthContext';
import { navigate } from '../utils/hashRoute';
import './auth.css';

export function AccountItems() {
  const { user, logout } = useAuth();
  const [nicking, setNicking] = useState(false);
  if (!user) return null;
  return (
    <div className="acct-items">
      <p className="acct-who"><strong>{user.nickname || user.name || '내 계정'}</strong><small>{user.email}</small></p>
      <button type="button" role="menuitem" className="acct-btn" onClick={() => setNicking(true)}>
        <span><strong>✍️ 닉네임 바꾸기</strong><small>내가 만든 문제에 붙는 이름</small></span>
      </button>
      <button type="button" role="menuitem" className="acct-btn" onClick={() => void logout().then(() => navigate('/login'))}>
        <span><strong>로그아웃</strong></span>
      </button>
      {nicking && <NicknameDialog open required={false} onClose={() => setNicking(false)} />}
    </div>
  );
}

/** 홈 머리줄용: ⚙️ 버튼 + 계정 칸 */
export function AccountMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  // 바깥을 누르거나 Esc면 닫는다 (닉네임 창은 body에 떠서 바깥 클릭으로 치지 않는다)
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!box.current?.contains(t) && !t.closest?.('[role="dialog"]')) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span className="acct-menu" ref={box}>
      <button type="button" className={`acct-gear ${open ? 'on' : ''}`} data-tour="settings" onClick={() => setOpen(!open)}
        aria-haspopup="menu" aria-expanded={open} aria-label="설정" title="설정: 닉네임 · 로그아웃">
        <Settings size={18} aria-hidden />
      </button>
      {open && <div className="acct-pop" role="menu" aria-label="설정"><AccountItems /></div>}
    </span>
  );
}
