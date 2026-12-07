/**
 * ⚙️ 설정 안의 계정 칸: [내 이름(누르면 닉네임 바꾸기) | 로그아웃] · (관리자) [🛠 관리자 화면] 하나.
 * 🪄 만들기 신청은 없앴다 — 아주대 계정이면 누구나 만든다(2026-12-08). 관리자 버튼 옆 숫자 = 기다리는 공개 신청.
 * 🛠 개발자 모드 스위치와 칸 버튼 다섯 개는 없앴다 — 관리자 일은 관리자 화면에만, 친구 화면은 👁로 (2026-12-08).
 * 화면 모서리에는 아무것도 띄우지 않는다 — 관리자도 친구들과 같은 화면을 보고, 관리 일은 ⚙️ 안에서만.
 * ⚙️ 설정 패널은 홈·학습 화면이 같은 것(SettingsPanel)을 쓰고, 이 계정 칸은 앱 셸이 넘긴다.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import NicknameDialog from './NicknameDialog';
import { useAuth } from '../contexts/AuthContext';
import { adminAPI } from '../services/api';
import { navigate } from '../utils/hashRoute';
import './auth.css';

/** 관리자 — 앱 셸이 채운다 */
export type AdminControls = {
  viewAs?: { name: string } | null; // 👁 그 사람 화면 보는 중
  onLeaveViewAs?: () => void;
};

function AdminItems({ admin }: { admin: AdminControls }) {
  // 관리자 화면 '공개 신청' 칸과 같은 키 — 한 번만 불러온다
  const pending = useQuery({
    queryKey: ['publish-requests'],
    queryFn: () => adminAPI.listPublishRequests(),
    refetchInterval: 60_000,
  });
  const waiting = pending.data?.length ?? 0;
  if (admin.viewAs && admin.onLeaveViewAs) {
    return (
      <button type="button" role="menuitem" className="acct-btn" onClick={admin.onLeaveViewAs}>
        <span><strong>👁 {admin.viewAs.name} 화면 보는 중</strong><small>눌러서 나가기 · 관리자 화면으로</small></span>
      </button>
    );
  }
  // 기다리는 공개 신청 수는 버튼 이름 옆에
  return (
    <button type="button" role="menuitem" className="acct-btn" onClick={() => navigate('/admin')}>
      <span><strong>🛠 관리자 화면{waiting > 0 && <span className="header-badge" aria-label={`공개 신청 대기 ${waiting}건`}>{waiting}</span>}</strong><small>공개 신청 · 공개 과목 · 신고 · 사람</small></span>
    </button>
  );
}

export function AccountItems({ admin }: { admin?: AdminControls }) {
  const { user, logout, isAdmin } = useAuth();
  const [nicking, setNicking] = useState(false);
  if (!user) return null;
  return (
    <div className="acct-items">
      {/* 이름을 누르면 닉네임 바꾸기, 바로 오른쪽은 로그아웃 */}
      <div className="acct-row">
        <button type="button" role="menuitem" className="acct-btn acct-who" onClick={() => setNicking(true)} title="닉네임 바꾸기 — 내가 만든 문제에 붙는 이름">
          <strong>{user.nickname || user.name || '내 계정'}</strong><small>{user.email}</small>
        </button>
        <button type="button" role="menuitem" className="acct-btn acct-out" onClick={() => void logout().then(() => navigate('/login'))}>
          <strong>로그아웃</strong>
        </button>
      </div>
      {admin && isAdmin() && <AdminItems admin={admin} />}
      {nicking && <NicknameDialog open required={false} onClose={() => setNicking(false)} />}
    </div>
  );
}
