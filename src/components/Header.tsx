import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { accessRequestAPI } from '../services/api';
import { navigate } from '../utils/hashRoute';
import './auth.css';

/** 화면 구석의 작은 계정 표시: 이름 · 관리(대기 수) · 로그아웃. 8주차 client의 Header 역할 */
export default function Header({ asViewer = false, onAsViewer, viewAs, onLeaveViewAs }: { asViewer?: boolean; onAsViewer?: (on: boolean) => void; viewAs?: { name: string } | null; onLeaveViewAs?: () => void }) {
  const { user, logout, isAdmin } = useAuth();
  const admin = isAdmin();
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
      <span className="header-name" title={user.email}>
        {user.name || user.email}
        <span className="muted"> · {admin ? '관리자' : '열람'}</span>
      </span>
      {viewAs && onLeaveViewAs && (
        <button type="button" className="header-btn on" onClick={onLeaveViewAs} title="관리 화면으로 돌아가기">👁 {viewAs.name} 화면 보는 중 · 나가기</button>
      )}
      {admin && onAsViewer && !viewAs && (
        <button type="button" className={`header-btn ${asViewer ? 'on' : ''}`} aria-pressed={asViewer} onClick={() => onAsViewer(!asViewer)}
          title={asViewer ? '관리자 화면으로 돌아가기' : '친구(열람자)가 보는 화면으로 보기 — 🪄·✏️·관리 버튼이 사라져요'}>
          {asViewer ? '👀 친구 화면 중 · 돌아가기' : '👀 친구 화면'}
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
