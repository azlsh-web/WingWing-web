import { useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../ui';
import { navigate } from '../utils/hashRoute';
import '../components/auth.css';

/**
 * 아주대 계정이 아닐 때 보이는 안내: 로그아웃하고 아주대 구글 계정으로 다시 들어오라고만 한다 — 열람도 안 된다.
 * 예전 '🪄 만들기 신청' 양식은 없앴다: 2026-12-08부터 아주대 계정이면 누구나 과목을 만든다(만들기 신청 · 승인 없음).
 * 이름은 옛 라우트와 맞추려고 그대로 둔다.
 */
export default function AccessRequestPage() {
  const { user, logout } = useAuth();
  // 아주대 계정이 이 화면에 들어오면(옛 #/make-request 주소) 홈으로
  const ajou = Boolean(user?.canView);
  useEffect(() => { if (ajou) navigate('/', { replace: true }); }, [ajou]);
  if (ajou) return null;
  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">아주대 계정으로 들어와 주세요</h1>
        <p>
          <strong>{user?.name}</strong> <span className="muted">({user?.email})</span>
        </p>
        <p className="auth-notice">{user?.email ? <>아주대 계정이 아니에요({user.email}).</> : <>이메일이 없는 <b>옛 익명 계정</b>으로 들어와 있어요.</>} 아래 <b>로그아웃</b>을 누르고 <b>아주대 구글 계정(@ajou.ac.kr)</b>으로 다시 로그인해 주세요.</p>
        <div className="auth-row">
          <Button onClick={() => void logout().then(() => navigate('/login'))}>로그아웃</Button>
        </div>
      </div>
    </main>
  );
}
