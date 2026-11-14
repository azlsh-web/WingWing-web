import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { accessRequestAPI } from '../services/api';
import { navigate, useHashRoute } from '../utils/hashRoute';
import './auth.css';

/**
 * 오른쪽 맨 아래 관리자 전용 전환: 📖 공부 / 🛠 관리 모드 / 📋 관리 화면 (친구 화면 보는 중이면 나가기).
 * 열람자에게는 아무것도 그리지 않는다 — 모서리에 뜨는 게 없어 모두 같은 화면. 계정(닉네임·로그아웃)은 ⚙️ 설정 안.
 */
export default function Header({ asViewer = false, onAsViewer, viewAs, onLeaveViewAs }: { asViewer?: boolean; onAsViewer?: (on: boolean) => void; viewAs?: { name: string } | null; onLeaveViewAs?: () => void }) {
  const { user, isAdmin } = useAuth();
  const { path } = useHashRoute();
  const admin = isAdmin();
  const pending = useQuery({
    queryKey: ['access-requests', 'pending'],
    queryFn: () => accessRequestAPI.listAccessRequests('pending'),
    enabled: admin,
    refetchInterval: 60_000,
  });
  if (!user || !admin) return null;
  const waiting = pending.data?.length ?? 0;
  const where = path === '/admin' ? 'admin' : asViewer ? 'study' : 'manage';
  const go = (to: 'study' | 'manage' | 'admin') => {
    if (to === 'admin') { navigate('/admin'); return; }
    onAsViewer?.(to === 'study');
    if (path === '/admin') navigate('/');
  };
  return (
    <div className="mode-switch" aria-label="관리자 화면 전환">
      {viewAs && onLeaveViewAs ? (
        <button type="button" className="header-btn on" onClick={onLeaveViewAs} title="관리 화면으로 돌아가기">👁 {viewAs.name} 화면 보는 중 · 나가기</button>
      ) : onAsViewer && (
        <span className="header-seg" role="radiogroup" aria-label="화면">
          <button type="button" role="radio" aria-checked={where === 'study'} onClick={() => go('study')}
            title="공부 모드: 친구들과 똑같은 화면으로 공부해요. 풀이·펜·포스트잇 기록은 그대로 내 것">📖 공부</button>
          <button type="button" role="radio" aria-checked={where === 'manage'} onClick={() => go('manage')}
            title="관리 모드: 🪄·✏️·달력 같은 만들기·관리 버튼이 보여요">🛠 관리</button>
          <button type="button" role="radio" aria-checked={where === 'admin'} onClick={() => go('admin')}
            title="관리 화면: 열람 신청 · 사람 · 문제 신고">
            📋{waiting > 0 && <span className="header-badge" aria-label={`열람 신청 대기 ${waiting}건`}>{waiting}</span>}
          </button>
        </span>
      )}
    </div>
  );
}
