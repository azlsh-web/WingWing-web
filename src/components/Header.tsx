import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import NicknameDialog from './NicknameDialog';
import { useAuth } from '../contexts/AuthContext';
import { accessRequestAPI } from '../services/api';
import { navigate, useHashRoute } from '../utils/hashRoute';
import './auth.css';

/**
 * 왼쪽 아래 계정 패널: 이름 · (관리자) 📖 공부 / 🛠 관리 모드 / 📋 관리 화면 전환 · 로그아웃.
 * 지금 어디인지는 눌린 칸으로만 보인다(이름 옆에 모드를 또 적지 않는다). 관리 화면에서 과목으로 돌아가는 것도 여기서.
 */
export default function Header({ asViewer = false, onAsViewer, viewAs, onLeaveViewAs }: { asViewer?: boolean; onAsViewer?: (on: boolean) => void; viewAs?: { name: string } | null; onLeaveViewAs?: () => void }) {
  const { user, logout, isAdmin } = useAuth();
  const { path } = useHashRoute();
  const admin = isAdmin();
  const [nicking, setNicking] = useState(false);
  const pending = useQuery({
    queryKey: ['access-requests', 'pending'],
    queryFn: () => accessRequestAPI.listAccessRequests('pending'),
    enabled: admin,
    refetchInterval: 60_000,
  });
  if (!user) return null;
  const waiting = pending.data?.length ?? 0;
  const where = path === '/admin' ? 'admin' : asViewer ? 'study' : 'manage';
  const go = (to: 'study' | 'manage' | 'admin') => {
    if (to === 'admin') { navigate('/admin'); return; }
    onAsViewer?.(to === 'study');
    if (path === '/admin') navigate('/');
  };
  return (
    <div className="app-header" aria-label="계정">
      <button type="button" className="header-name" title={`${user.email} · 눌러서 닉네임 바꾸기`} onClick={() => setNicking(true)}>
        {user.nickname || user.name || user.email}
      </button>
      {nicking && <NicknameDialog open required={false} onClose={() => setNicking(false)} />}
      {viewAs && onLeaveViewAs ? (
        <button type="button" className="header-btn on" onClick={onLeaveViewAs} title="관리 화면으로 돌아가기">👁 {viewAs.name} 화면 보는 중 · 나가기</button>
      ) : admin && onAsViewer && (
        <span className="header-seg" role="radiogroup" aria-label="화면">
          <button type="button" role="radio" aria-checked={where === 'study'} onClick={() => go('study')}
            title="공부 모드: 친구들과 똑같은 화면으로 공부해요. 풀이·펜·포스트잇 기록은 그대로 내 것">📖 공부</button>
          <button type="button" role="radio" aria-checked={where === 'manage'} onClick={() => go('manage')}
            title="관리 모드: 🪄·✏️·달력 같은 만들기·관리 버튼이 보여요">🛠 관리 모드</button>
          <button type="button" role="radio" aria-checked={where === 'admin'} onClick={() => go('admin')}
            title="관리 화면: 열람 신청 · 사람 · 문제 신고">
            📋 관리 화면{waiting > 0 && <span className="header-badge" aria-label={`열람 신청 대기 ${waiting}건`}>{waiting}</span>}
          </button>
        </span>
      )}
      <button type="button" className="header-btn" onClick={() => void logout().then(() => navigate('/login'))}>로그아웃</button>
    </div>
  );
}
