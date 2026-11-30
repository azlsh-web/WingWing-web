import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { accessRequestAPI } from '../services/api';
import type { AccessRequest } from '../types/auth';
import { Button, Loading, Skel, SkelLines } from '../ui';
import { navigate } from '../utils/hashRoute';
import '../components/auth.css';

const STATUS: Record<AccessRequest['status'], string> = { pending: '승인 대기 중', approved: '승인됨', rejected: '거절됨' };

/**
 * 🪄 만들기 신청(실습의 제보) → 관리자 승인 → 과목 추가·🪄 (2026-11-23: 열람은 아주대 계정이면 승인 없이).
 * 아주대 계정이 아니면 신청 대신 다시 로그인하라는 안내만 — 열람도 안 된다
 */
export default function AccessRequestPage() {
  const { user, logout, checkAuthStatus } = useAuth();
  const client = useQueryClient();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mine = useQuery({ queryKey: ['access-requests', 'mine'], queryFn: () => accessRequestAPI.listMine(), enabled: Boolean(user?.canView) });
  const latest = mine.data?.[0];
  const waiting = latest?.status === 'pending';
  const ajou = Boolean(user?.canView);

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
        if (me.canMake) return navigate('/', { replace: true });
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
      if (me.canMake) navigate('/', { replace: true });
    } finally {
      setBusy(false);
    }
  }

  // 신청 기록을 받기 전엔 카드 모양만 — 신청 양식이 먼저 보였다가 "승인을 기다리고 있어요"로 바뀌지 않게
  if (ajou && mine.isPending) return (
    <div className="auth-page">
      <Loading what="만들기 신청" className="auth-card ui-skel-stack">
        <Skel h={26} w="60%" />
        <SkelLines n={2} />
        <Skel h={40} w="100%" />
      </Loading>
    </div>
  );

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">{!ajou ? '아주대 계정으로 들어와 주세요' : waiting ? '승인을 기다리고 있어요' : '🪄 만들기 신청'}</h1>
        <p>
          <strong>{user?.name}</strong> <span className="muted">({user?.email})</span>
        </p>
        {ajou && latest && (
          <p className="auth-status" role="status">
            최근 신청: {STATUS[latest.status]} · {new Date(latest.createdAt).toLocaleString('ko-KR')}
          </p>
        )}
        {!ajou ? (
          <p className="auth-notice">{user?.email ? <>아주대 계정이 아니에요({user.email}).</> : <>이메일이 없는 <b>옛 익명 계정</b>으로 들어와 있어요.</>} 아래 <b>로그아웃</b>을 누르고 <b>아주대 구글 계정(@ajou.ac.kr)</b>으로 다시 로그인해 주세요.</p>
        ) : waiting ? (
          <p className="muted">관리자가 승인하면 과목 추가·🪄 마술봉이 열려요. 그동안 공개 과목은 그대로 볼 수 있어요.</p>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <p className="muted">공개 과목 공부·풀이·펜·포스트잇은 지금도 돼요. 내 과목을 만들어 자료로 채우려면 신청해 주세요.</p>
            <label className="auth-field">
              <span>관리자에게 한마디 (선택)</span>
              <textarea className="auth-textarea" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} placeholder="예: 같은 수업 듣는 OOO입니다" />
            </label>
            <Button type="submit" variant="primary" className="auth-wide" disabled={busy}>
              {latest?.status === 'rejected' ? '다시 신청하기' : '🪄 만들기 신청하기'}
            </Button>
          </form>
        )}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <div className="auth-row">
          {ajou ? <>
            {waiting && <Button disabled={busy} onClick={() => void recheck()}>승인됐는지 확인</Button>}
            <Button onClick={() => navigate('/', { replace: true })}>공부하러 가기</Button>
          </> : <Button onClick={() => void logout().then(() => navigate('/login'))}>로그아웃</Button>}
        </div>
      </div>
    </div>
  );
}
