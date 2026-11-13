import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import NicknameDialog from './NicknameDialog';
import { useAuth } from '../contexts/AuthContext';
import { accessRequestAPI } from '../services/api';
import { navigate } from '../utils/hashRoute';
import './auth.css';

/** 화면 구석의 작은 계정 표시: 이름 · 관리(대기 수) · 로그아웃. 8주차 client의 Header 역할 */
export default function Header({ asViewer = false, onAsViewer, viewAs, onLeaveViewAs }: { asViewer?: boolean; onAsViewer?: (on: boolean) => void; viewAs?: { name: string } | null; onLeaveViewAs?: () => void }) {
  const { user, logout, isAdmin } = useAuth();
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
  return (
    <div className="app-header" aria-label="계정">
      <button type="button" className="header-name" title={`${user.email} · 눌러서 닉네임 바꾸기`} onClick={() => setNicking(true)}>
        {user.nickname || user.name || user.email}
        <span className="muted"> · {admin ? (asViewer ? '공부 모드' : '관리 모드') : '열람'}</span>
      </button>
      {nicking && <NicknameDialog open required={false} onClose={() => setNicking(false)} />}
      {viewAs && onLeaveViewAs && (
        <button type="button" className="header-btn on" onClick={onLeaveViewAs} title="관리 화면으로 돌아가기">👁 {viewAs.name} 화면 보는 중 · 나가기</button>
      )}
      {admin && onAsViewer && !viewAs && (
        <button type="button" className={`header-btn ${asViewer ? 'on' : ''}`} aria-pressed={asViewer} onClick={() => onAsViewer(!asViewer)}
          title={asViewer ? '관리 모드로: 🪄·✏️·관리 버튼이 다시 보여요' : '공부 모드로: 친구들과 똑같은 화면으로 공부해요. 풀이·펜·포스트잇 기록은 그대로 내 것'}>
          {asViewer ? '🛠 관리 모드로' : '📖 공부 모드로'}
        </button>
      )}
      {admin && !asViewer && (
        <button type="button" className="header-btn" onClick={() => navigate('/admin')}>
          관리{waiting > 0 && <span className="header-badge" aria-label={`열람 신청 대기 ${waiting}건`}>{waiting}</span>}
        </button>
      )}
      <button type="button" className="header-btn" onClick={() => void logout().then(() => navigate('/login'))}>로그아웃</button>
    </div>
  );
}
