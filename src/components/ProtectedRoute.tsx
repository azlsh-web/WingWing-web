import { useEffect, type ReactNode } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Loading, Skel } from '../ui';
import { navigate } from '../utils/hashRoute';
import './auth.css';

/** 로그인이 필요한 화면을 지킨다 (8주차 client와 같은 역할). 로그인 안 했으면 #/login 으로 */
export default function ProtectedRoute({ children, redirectTo = '/login' }: { children: ReactNode; redirectTo?: string }) {
  const { isAuthenticated, loading } = useAuth();
  useEffect(() => {
    if (!loading && !isAuthenticated) navigate(redirectTo, { replace: true });
  }, [loading, isAuthenticated, redirectTo]);

  if (loading) {
    return (
      <Loading what="로그인 상태" className="auth-page">
        <Skel w={168} h={20} />
      </Loading>
    );
  }
  if (!isAuthenticated) return null;
  return <>{children}</>;
}
