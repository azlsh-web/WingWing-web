/** 로그인 화면: 구글 버튼 + 이메일(로그인 / 가입) */
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../data/DataProvider';
import { Button } from '../../ui';

export function LoginScreen({ notice }: { notice?: string }) {
  const auth = useAuth()!;
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice ?? '');
  const [info, setInfo] = useState('');

  async function run(f: () => Promise<void>) {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await f();
    } catch (e) {
      setError(e instanceof Error ? e.message : '다시 해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      if (mode === 'login') return auth.signInWithEmail(email.trim(), password);
      const { needsConfirm } = await auth.signUpWithEmail(email.trim(), password, name.trim());
      if (needsConfirm) setInfo(`${email.trim()}로 확인 메일을 보냈어요. 메일의 링크를 누르면 가입이 끝나요.`);
    });
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">WingWing</h1>
        <p className="muted">로그인하면 관리자가 승인한 뒤 과목을 볼 수 있어요.</p>

        <Button variant="primary" className="auth-wide" disabled={busy} onClick={() => void run(() => auth.signInWithGoogle())}>
          <span aria-hidden="true" className="auth-g">G</span> 구글로 계속하기
        </Button>

        <div className="auth-or" role="separator"><span>또는 이메일</span></div>

        <form className="auth-form" onSubmit={submit}>
          {mode === 'signup' && (
            <label className="auth-field">
              <span>이름</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="관리자가 알아볼 이름" required />
            </label>
          )}
          <label className="auth-field">
            <span>이메일</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label className="auth-field">
            <span>비밀번호</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
          </label>
          <Button type="submit" className="auth-wide" disabled={busy}>{mode === 'login' ? '이메일로 로그인' : '가입하기'}</Button>
        </form>

        {error && <p className="auth-error" role="alert">{error}</p>}
        {info && <p className="auth-info" role="status">{info}</p>}

        <p className="auth-switch">
          {mode === 'login' ? '처음이세요?' : '이미 가입했나요?'}{' '}
          <button type="button" className="auth-link" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
            {mode === 'login' ? '이메일로 가입' : '로그인'}
          </button>
        </p>
      </div>
    </div>
  );
}
