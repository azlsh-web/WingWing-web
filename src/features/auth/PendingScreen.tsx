/** 승인 대기 · 거절 화면 */
import { useState } from 'react';
import { useAuth } from '../../data/DataProvider';
import type { Profile } from '../../types/auth';
import { Button } from '../../ui';

export function PendingScreen({ profile, onRefresh }: { profile: Profile; onRefresh: () => Promise<void> }) {
  const auth = useAuth()!;
  const [busy, setBusy] = useState(false);
  const rejected = profile.status === 'rejected';
  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">{rejected ? '가입이 거절됐어요' : '승인을 기다리고 있어요'}</h1>
        <p>
          <strong>{profile.displayName || profile.email}</strong>
          {profile.email && profile.displayName ? <span className="muted"> ({profile.email})</span> : null}
        </p>
        <p className="muted">
          {rejected
            ? '관리자가 이 계정을 거절했어요. 잘못된 것 같으면 관리자에게 직접 알려 주세요.'
            : '관리자가 승인하면 과목을 볼 수 있어요. 승인된 뒤 아래 버튼을 누르세요.'}
        </p>
        <div className="auth-row">
          {!rejected && (
            <Button variant="primary" disabled={busy} onClick={() => { setBusy(true); void onRefresh().finally(() => setBusy(false)); }}>
              승인됐는지 확인
            </Button>
          )}
          <Button onClick={() => void auth.signOut().then(onRefresh)}>로그아웃</Button>
        </div>
      </div>
    </div>
  );
}
