import { useState, type FormEvent } from 'react';
import SocialLoginButtons from '../components/SocialLoginButtons';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../ui';
import { navigate } from '../utils/hashRoute';
import '../components/auth.css';

/** #/register — 이메일 가입 (이름은 profiles.name, 관리자가 알아보는 이름) */
export default function RegisterPage() {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    const result = await register({ name, email, password });
    setBusy(false);
    if (!result.success) return setError(result.message);
    if (result.needsConfirmation) setInfo(`${email.trim()}로 확인 메일을 보냈어요. 메일의 링크를 누르면 가입이 끝나요.`);
    else navigate('/', { replace: true });
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">WingWing 가입</h1>
        <SocialLoginButtons />
        <div className="auth-or" role="separator"><span>또는 이메일</span></div>
        <form className="auth-form" onSubmit={submit}>
          <label className="auth-field">
            <span>이름</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} placeholder="관리자가 알아볼 이름" required />
          </label>
          <label className="auth-field">
            <span>이메일</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label className="auth-field">
            <span>비밀번호</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} autoComplete="new-password" required />
          </label>
          <Button type="submit" className="auth-wide" disabled={busy}>{busy ? '가입 중...' : '가입하기'}</Button>
        </form>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {info && <p className="auth-info" role="status">{info}</p>}
        <p className="auth-switch">
          이미 가입했나요? <button type="button" className="auth-link" onClick={() => navigate('/login')}>로그인</button>
        </p>
      </div>
    </div>
  );
}
