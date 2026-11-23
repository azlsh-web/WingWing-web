/**
 * ⚙️ 설정 안의 계정 칸: 내 이름 · 닉네임 바꾸기 · (만들기 권한 없으면) 🪄 만들기 신청 · (관리자) 관리 모드 켜기·끄기 · 📋 관리 화면 · 로그아웃.
 * 화면 모서리에는 아무것도 띄우지 않는다 — 관리자도 친구들과 같은 화면을 보고, 관리 일은 ⚙️ 안에서만.
 * ⚙️ 설정은 3열 패널: 학습 화면은 SettingsPanel 아래에 AccountItems, 홈은 AccountSettings(앱 셸이 넘긴다).
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import NicknameDialog from './NicknameDialog';
import { useAuth } from '../contexts/AuthContext';
import { accessRequestAPI } from '../services/api';
import { navigate } from '../utils/hashRoute';
import './auth.css';

/** 관리자 전환 — 앱 셸이 채운다 */
export type AdminControls = {
  manage: boolean; // 🛠 관리 모드(만들기·고치기 버튼이 보임). 끄면 친구와 같은 화면
  onManage: (on: boolean) => void;
  viewAs?: { name: string } | null; // 👁 그 사람 화면 보는 중
  onLeaveViewAs?: () => void;
};

function AdminItems({ admin }: { admin: AdminControls }) {
  const pending = useQuery({
    queryKey: ['access-requests', 'pending'],
    queryFn: () => accessRequestAPI.listAccessRequests('pending'),
    refetchInterval: 60_000,
  });
  const waiting = pending.data?.length ?? 0;
  if (admin.viewAs && admin.onLeaveViewAs) {
    return (
      <button type="button" role="menuitem" className="acct-btn" onClick={admin.onLeaveViewAs}>
        <span><strong>👁 {admin.viewAs.name} 화면 보는 중</strong><small>눌러서 나가기 · 개발자 화면으로</small></span>
      </button>
    );
  }
  return (
    <>
      <button type="button" role="menuitemcheckbox" aria-checked={admin.manage} className={`acct-btn acct-switch ${admin.manage ? 'on' : ''}`} onClick={() => admin.onManage(!admin.manage)}>
        <span><strong>🛠 만들기 모드</strong><small>{admin.manage ? '✏️·달력 같은 관리 버튼이 보여요' : '꺼짐 — 친구들과 같은 화면'}</small></span>
        <i className="acct-knob" aria-hidden />
      </button>
      <button type="button" role="menuitem" className="acct-btn" onClick={() => navigate('/admin')}>
        <span><strong>📋 개발자 화면{waiting > 0 && <span className="header-badge" aria-label={`만들기 신청 대기 ${waiting}건`}>{waiting}</span>}</strong><small>🪄 마술봉 · 만들기 신청 · 사람 · 문제 신고</small></span>
      </button>
    </>
  );
}

export function AccountItems({ admin }: { admin?: AdminControls }) {
  const { user, logout, isAdmin } = useAuth();
  const [nicking, setNicking] = useState(false);
  if (!user) return null;
  return (
    <div className="acct-items">
      <p className="acct-who"><strong>{user.nickname || user.name || '내 계정'}</strong><small>{user.email}</small></p>
      <button type="button" role="menuitem" className="acct-btn" onClick={() => setNicking(true)}>
        <span><strong>✍️ 닉네임 바꾸기</strong><small>내가 만든 문제에 붙는 이름</small></span>
      </button>
      {/* 열람은 아주대 계정이면 바로, 🪄 만들기는 신청 → 관리자 승인 (2026-11-23) */}
      {!user.canMake && (
        <button type="button" role="menuitem" className="acct-btn" onClick={() => navigate('/make-request')}>
          <span><strong>🪄 만들기 신청</strong><small>내 과목을 만들고 자료로 채우기 — 관리자가 승인하면 열려요</small></span>
        </button>
      )}
      {admin && isAdmin() && <AdminItems admin={admin} />}
      <button type="button" role="menuitem" className="acct-btn" onClick={() => void logout().then(() => navigate('/login'))}>
        <span><strong>로그아웃</strong></span>
      </button>
      {nicking && <NicknameDialog open required={false} onClose={() => setNicking(false)} />}
    </div>
  );
}

/** 홈 ⚙️ 설정 패널(3열) 내용: 사용법 + 계정 칸 */
export function AccountSettings({ admin, onHelp }: { admin?: AdminControls; onHelp: () => void }) {
  return (
    <div className="acct-items">
      <button type="button" className="acct-btn" onClick={onHelp}><span><strong>❔ 사용법 다시 보기</strong></span></button>
      <span className="news-slot" />
      <p className="acct-label">계정</p>
      <AccountItems admin={admin} />
    </div>
  );
}
