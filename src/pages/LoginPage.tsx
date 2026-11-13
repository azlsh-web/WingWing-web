import { useEffect, useState, type FormEvent } from 'react';
import SocialLoginButtons from '../components/SocialLoginButtons';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../ui';
import { navigate, useHashRoute } from '../utils/hashRoute';
import '../components/auth.css';

/** #/login — 구글(켜졌을 때) + 이메일 로그인 */
export default function LoginPage() {
  const { login, isAuthenticated, authError } = useAuth();
  const { params } = useHashRoute();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const callbackError = params.get('error') ?? '';

  useEffect(() => {
    if (isAuthenticated) navigate('/', { replace: true });
  }, [isAuthenticated]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const result = await login({ email, password });
    setBusy(false);
    if (result.success) navigate('/', { replace: true });
    else setError(result.message);
  }

  const message = error || callbackError || authError;
  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">WingWing 로그인</h1>
        <p className="auth-notice"><b>아주대 구글 계정(@ajou.ac.kr)</b>으로 로그인해 주세요. 아주대 계정이 아니면 과목을 볼 수 없어요.</p>
        <p className="muted">초대받은 계정은 바로 과목이 보이고, 아니면 로그인한 뒤 열람 신청을 하면 관리자가 승인해요.</p>
        <SocialLoginButtons />
        <div className="auth-or" role="separator"><span>또는 이메일</span></div>
        <form className="auth-form" onSubmit={submit}>
          <label className="auth-field">
            <span>이메일</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label className="auth-field">
            <span>비밀번호</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          <Button type="submit" className="auth-wide" disabled={busy}>{busy ? '로그인 중...' : '이메일로 로그인'}</Button>
        </form>
        {message && <p className="auth-error" role="alert">{message}</p>}
        <p className="auth-switch">
          처음이세요? <button type="button" className="auth-link" onClick={() => navigate('/register')}>이메일로 가입</button>
        </p>
      </div>
    </div>
  );
}
