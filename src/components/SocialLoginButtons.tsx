import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { authConfigured } from '../config/supabase';
import { authAPIService } from '../services/authApi';
import { Button, Loading, Skel } from '../ui';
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

  if (isPending) return <Loading what="로그인 방법"><Skel w="100%" h={44} /></Loading>;
  if (!authConfigured) return <p className="auth-error" role="alert">로그인 설정이 없어요. 관리자에게 알려 주세요.</p>;
  // 구글이 유일한 로그인이라, 상태 확인(API 서버)이 실패해도 구글 버튼은 보인다 — 서버가 잠든 동안 로그인 길이 막히지 않게
  const shown = isError ? PROVIDERS.filter(({ key }) => key === 'google') : PROVIDERS.filter(({ key }) => providers?.[key]?.enabled === true);
  if (!shown.length) return <p className="auth-error" role="alert">지금은 로그인할 수 없어요. 관리자에게 알려 주세요.</p>;
  return (
    <div className="auth-form">
      {shown.map(({ key, label, mark }) => {
        const provider = (providers?.[key]?.provider ?? key) as 'google' | 'custom:naver';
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
