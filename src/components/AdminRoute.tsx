import { useEffect, type ReactNode } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Button, Loading, Skel } from '../ui';
import { navigate } from '../utils/hashRoute';
import './auth.css';

/** 관리자만 (8주차 client와 같은 역할). 화면은 숨기기만 하고, 진짜 검사는 서버의 requireAdmin이 한다 */
export default function AdminRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  useEffect(() => {
    if (!loading && !isAuthenticated) navigate('/login', { replace: true });
  }, [loading, isAuthenticated]);

  if (loading) {
    return (
      <Loading what="접근 권한" className="auth-page">
        <Skel w={168} h={20} />
      </Loading>
    );
  }
  if (!isAuthenticated) return null;
  if (!isAdmin()) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h2 className="auth-title">접근 권한이 없습니다</h2>
          <p>이 페이지는 개발자만 볼 수 있어요.</p>
          <Button variant="primary" onClick={() => navigate('/')}>처음으로</Button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
