/** 화면 구석의 작은 계정 표시: 이름 · (관리자) 가입 승인 · 로그아웃. mock 모드에서는 그리지 않는다 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth, useViewer } from '../../data/DataProvider';
import { AdminScreen } from './AdminScreen';

export function AccountBar() {
  const auth = useAuth();
  const { profile } = useViewer();
  const [adminOpen, setAdminOpen] = useState(false);
  const isAdmin = profile?.role === 'admin';
  // 대기 수 배지 (관리자 + API 모드에서만)
  const pending = useQuery({
    queryKey: ['access-requests', 'pending'],
    queryFn: () => auth!.api!.listAccessRequests('pending'),
    enabled: !!auth?.api && isAdmin,
    refetchInterval: 60_000,
  });
  if (!auth || !profile) return null;
  const waiting = pending.data?.length ?? 0;

  return (
    <div className="account-bar" aria-label="계정">
      <span className="account-name" title={profile.email}>
        {profile.displayName || profile.email}
        <span className="muted"> · {isAdmin ? '관리자' : '열람'}</span>
      </span>
      {isAdmin && auth.hasApi && (
        <button type="button" className="account-btn" onClick={() => setAdminOpen(true)}>
          가입 승인{waiting > 0 && <span className="account-badge" aria-label={`대기 ${waiting}명`}>{waiting}</span>}
        </button>
      )}
      <button type="button" className="account-btn" onClick={() => void auth.signOut()}>로그아웃</button>
      {isAdmin && auth.hasApi && <AdminScreen open={adminOpen} onClose={() => setAdminOpen(false)} />}
    </div>
  );
}
