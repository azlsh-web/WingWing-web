import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { accessRequestAPI } from '../services/api';
import type { AccessRequest } from '../types/auth';
import { Button } from '../ui';
import { navigate } from '../utils/hashRoute';
import '../components/auth.css';

const STATUS: Record<AccessRequest['status'], string> = { pending: '승인 대기 중', approved: '승인됨', rejected: '거절됨' };

/** 열람 권한이 없을 때: 열람 신청(실습의 제보) → 관리자 승인 → 과목 열람 */
export default function AccessRequestPage() {
  const { user, logout, checkAuthStatus } = useAuth();
  const client = useQueryClient();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mine = useQuery({ queryKey: ['access-requests', 'mine'], queryFn: () => accessRequestAPI.listMine() });
  const latest = mine.data?.[0];
  const waiting = latest?.status === 'pending';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const made = await accessRequestAPI.createAccessRequest(message.trim());
      setMessage('');
      // 관리자가 미리 정한 친구는 바로 승인된다 → 곧장 과목으로
      if (made.status === 'approved') {
        const me = await checkAuthStatus();
        if (me.canView) return navigate('/', { replace: true });
      }
      await client.invalidateQueries({ queryKey: ['access-requests', 'mine'] });
    } catch (err) {
      setError((err as { userMessage?: string }).userMessage ?? '신청하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }
  async function recheck() {
    setBusy(true);
    try {
      const me = await checkAuthStatus();
      await client.invalidateQueries({ queryKey: ['access-requests', 'mine'] });
      if (me.canView) navigate('/', { replace: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">{waiting ? '승인을 기다리고 있어요' : '열람 신청'}</h1>
        <p>
          <strong>{user?.name}</strong> <span className="muted">({user?.email})</span>
        </p>
        {latest && (
          <p className="auth-status" role="status">
            최근 신청: {STATUS[latest.status]} · {new Date(latest.createdAt).toLocaleString('ko-KR')}
          </p>
        )}
        {!/@ajou\.ac\.kr$/i.test(user?.email ?? '') ? (
          <p className="auth-notice">{user?.email ? <>아주대 계정이 아니에요({user.email}).</> : <>이메일이 없는 <b>옛 익명 계정</b>으로 들어와 있어요.</>} 아래 <b>로그아웃</b>을 누르고 <b>아주대 구글 계정(@ajou.ac.kr)</b>으로 다시 로그인해 주세요.</p>
        ) : waiting ? (
          <p className="muted">관리자가 승인하면 과목을 볼 수 있어요. 승인된 뒤 아래 버튼을 누르세요.</p>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <label className="auth-field">
              <span>관리자에게 한마디 (선택)</span>
              <textarea className="auth-textarea" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} placeholder="예: 같은 수업 듣는 OOO입니다" />
            </label>
            <Button type="submit" variant="primary" className="auth-wide" disabled={busy}>
              {latest?.status === 'rejected' ? '다시 신청하기' : '열람 신청하기'}
            </Button>
          </form>
        )}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <div className="auth-row">
          <Button disabled={busy} onClick={() => void recheck()}>승인됐는지 확인</Button>
          <Button onClick={() => void logout().then(() => navigate('/login'))}>로그아웃</Button>
        </div>
      </div>
    </div>
  );
}
