import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { authConfigured } from '../config/supabase';
import { authAPIService } from '../services/authApi';
import { Button } from '../ui';
import './auth.css';

// 켜진 공급자만 보인다(GET /api/auth/providers). 네이버는 Supabase에 등록하면 저절로 나타난다
const PROVIDERS = [
  { key: 'google', label: '구글로 계속하기', mark: 'G' },
  { key: 'naver', label: '네이버로 계속하기', mark: 'N' },
] as const;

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
      setError(e instanceof Error ? e.message : '소셜 로그인을 시작하지 못했습니다.');
    }
  }

  if (isPending) return <p className="muted" role="status">로그인 방법 확인 중...</p>;
  if (isError) return <p className="auth-error" role="alert">로그인 서비스 상태를 확인하지 못했습니다. 이메일로 로그인하세요.</p>;
  const shown = PROVIDERS.filter(({ key }) => authConfigured && providers?.[key]?.enabled === true);
  if (!shown.length) return null;
  return (
    <div className="auth-form">
      {shown.map(({ key, label, mark }) => {
        const provider = providers![key].provider as 'google' | 'custom:naver';
        return (
          <Button key={key} variant="primary" className="auth-wide" disabled={!!redirecting} aria-busy={redirecting === provider}
            onClick={() => void login(provider)}>
            <span aria-hidden="true" className="auth-g">{mark}</span> {redirecting === provider ? '이동 중...' : label}
          </Button>
        );
      })}
      {error && <p className="auth-error" role="alert">{error}</p>}
    </div>
  );
}
