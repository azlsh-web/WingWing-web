import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { authConfigured } from '../config/supabase';
import { authAPIService } from '../services/authApi';
import { Button } from '../ui';
import './auth.css';

// 켜진 공급자만 보인다(GET /api/auth/providers). 네이버는 Supabase에 등록하면 저절로 나타난다
const PROVIDERS = [
  // 들어올 수 있는 계정(아주대)을 버튼이 말한다 — 아래에 안내 줄을 따로 두지 않는다
  { key: 'google', label: '아주대 구글 계정으로 계속하기', mark: 'G' },
  { key: 'naver', label: '네이버로 계속하기', mark: 'N' },
] as const;

/**
 * 구글 G 표시 (구글 로그인 버튼에 쓰는 네 색 글자). 흰 바탕까지 그림 안에 든다 —
 * 버튼 색은 테마마다 달라서(여름은 파랑) 바탕이 없으면 G의 파랑 · 초록이 버튼에 묻힌다
 */
function GoogleMark() {
  return (
    <svg className="auth-gmark" viewBox="0 0 48 48" width="22" height="22" aria-hidden="true" focusable="false">
      <circle cx="24" cy="24" r="24" fill="#fff" />
      <g transform="translate(9.6 9.6) scale(0.6)">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </g>
    </svg>
  );
}

export default function SocialLoginButtons() {
  const [redirecting, setRedirecting] = useState('');
  const [error, setError] = useState('');
  const { data, isPending, isError } = useQuery({
    queryKey: ['auth-providers'],
    queryFn: authAPIService.getProviders,
    staleTime: 60_000,
    retry: 1,
  });
  const providers = data?.data;

  async function login(provider: 'google' | 'custom:naver') {
    setRedirecting(provider);
    setError('');
    try {
      await authAPIService.socialLogin(provider);
    } catch (e) {
      setRedirecting('');
      setError(e instanceof Error ? e.message : '로그인을 시작하지 못했어요.');
    }
  }

  if (!authConfigured) return <p className="auth-error" role="alert">로그인 설정이 없어요. 관리자에게 알려 주세요.</p>;
  // 구글이 유일한 로그인이라, 상태 확인(API 서버)이 실패해도 · 아직 묻는 중이어도 구글 버튼은 보인다 — 서버가 잠든 동안 로그인 길이 막히지 않게.
  // 묻는 동안 회색 빈 상자를 그렸더니 팝업이 열릴 때마다 번쩍였다 (2026-12-13). 다른 공급자(네이버)는 답이 오면 붙는다
  const shown = isError || isPending ? PROVIDERS.filter(({ key }) => key === 'google') : PROVIDERS.filter(({ key }) => providers?.[key]?.enabled === true);
  if (!shown.length) return <p className="auth-error" role="alert">지금은 로그인할 수 없어요. 관리자에게 알려 주세요.</p>;
  return (
    <div className="auth-form">
      {shown.map(({ key, label, mark }) => {
        const provider = (providers?.[key]?.provider ?? key) as 'google' | 'custom:naver';
        return (
          <Button key={key} variant="primary" className="auth-wide" disabled={!!redirecting} aria-busy={redirecting === provider}
            onClick={() => void login(provider)}>
            {key === 'google' ? <GoogleMark /> : <span aria-hidden="true" className="auth-g">{mark}</span>} {redirecting === provider ? '이동 중...' : label}
          </Button>
        );
      })}
      {error && <p className="auth-error" role="alert">{error}</p>}
    </div>
  );
}
