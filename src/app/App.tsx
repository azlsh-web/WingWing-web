/**
 * 앱 셸: 로그인 관문 → 홈과 과목 화면을 오간다. 소유: Lead (로그인 부분: D1, 8주차 client의 App 구성).
 * - /auth/callback → AuthCallbackHandler (AuthProvider 밖, 실습과 같음)
 * - #/login → 구글(아주대) 로그인 (#/register도 여기로)
 * - #/admin → AdminRoute(관리자) → 관리 화면 (🪄 마술봉도 여기, #/admin?magic=<과목>이면 그 과목 🪄를 연다)
 * - #/?subject=<과목>&node=<노드> → 과목 화면을 그 노드로 (🪄 반영 뒤 바로 가기)
 * - #/make?subject=<과목> → 🪄 마술봉 v2 (과목 주인만 — 서버가 주인을 확인한다)
 * - 나머지 → ProtectedRoute(로그인) → 열람 권한이 있으면 과목, 없으면 열람 신청
 * mock 모드(VITE_DATA_SOURCE=mock, 보드 ?db=memory)는 로그인 없이 바로 과목 화면.
 */
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import AdminRoute from '../components/AdminRoute';
import AuthCallbackHandler from '../components/AuthCallbackHandler';
import { AccountItems, type AdminControls } from '../components/AccountMenu';
import NicknameDialog from '../components/NicknameDialog';
import WhatsNew from '../components/WhatsNew';
import ProtectedRoute from '../components/ProtectedRoute';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { navigate, parseHash, useHashRoute } from '../utils/hashRoute';
import { DataProvider, dataSource, useData } from '../data/DataProvider';
import { viewAsPort } from '../data/http/viewAs';
import { HomeScreen } from '../features/home';
import { SubjectMagic, SubjectScreen } from '../features/subject';
import AccessRequestPage from '../pages/AccessRequestPage';
import type { RenderMagic } from '../pages/MagicAdmin';
// 개발자 화면 · 🪄 만들기는 여는 사람만 받는다 — 공부하는 친구의 첫 화면 번들에서 뺀다 (2026-12-01, 첫 로딩이 느렸다)
const AdminPage = lazy(() => import('../pages/AdminPage'));
const MagicAdminPage = lazy(() => import('../pages/MagicAdmin').then((m) => ({ default: m.MagicAdminPage })));
const MakePage = lazy(() => import('../features/subject/make/MakePage').then((m) => ({ default: m.MakePage })));
import LoginPage from '../pages/LoginPage';

import { authAPIService } from '../services/authApi';
import { isThemeId, Loading, setTheme, useToast } from '../ui';

const Lazy = ({ children }: { children: ReactNode }) => <Suspense fallback={<Loading what="화면" />}>{children}</Suspense>;
import type { Id } from '../types/schema';
import type { SubjectTarget, ViewPrefs } from './contracts';

type Route = { screen: 'home' } | { screen: 'subject'; target: SubjectTarget; visit: number };

/** 과목 화면이 남긴 브라우저 기록이면 그 목표 */
const subjectState = (s: unknown): SubjectTarget | null =>
  typeof s === 'object' && s !== null && (s as { ww?: unknown }).ww === 'subject' ? (s as { target: SubjectTarget }).target : null;

const noLogin = () => dataSource() === 'mock' || new URLSearchParams(location.search).get('db') === 'memory';

/** 관리 화면의 🪄 패널 (pages는 feature를 import하지 않아 앱 셸이 넘긴다) */
const renderMagic: RenderMagic = (subjectId, onClose, onGo) => <SubjectMagic subjectId={subjectId} onClose={onClose} onGo={onGo} />;
/** 🪄는 v2 만들기 화면으로 (옛 관리 화면 🪄 왕복은 시험 뒤 걷어낸다 — DECISIONS 2026-11-15) */
const openMagic = (subjectId: Id) => navigate(`/make?subject=${encodeURIComponent(subjectId)}`);

/** #/make?subject=… — 돌아가기는 뒤로(없으면 홈), 공부 화면 보기는 그 과목 */
function MakeRoute() {
  const { params } = useHashRoute();
  const subjectId = params.get('subject');
  if (!subjectId) return <p className="muted">과목을 골라 주세요.</p>;
  return <Lazy><MakePage subjectId={subjectId} onBack={() => (history.length > 1 ? history.back() : navigate('/'))} onOpenSubject={(nodeId) => navigate(`/?subject=${encodeURIComponent(subjectId)}${nodeId ? `&node=${encodeURIComponent(nodeId)}` : ''}`)} /></Lazy>;
}

export default function App() {
  if (noLogin()) return <NoLoginRoutes />;
  if (window.location.pathname === '/auth/callback') return <AuthCallbackHandler />;
  return (
    <AuthProvider>
      <AuthRoutes />
    </AuthProvider>
  );
}

/** 📖 공부 모드 (관리자만): 친구들과 똑같은 화면으로 공부. 이 브라우저에 기억 */
const VIEW_KEY = 'wingwing:as-viewer';
const loadAsViewer = () => { try { return localStorage.getItem(VIEW_KEY) === '1'; } catch { return false; } };
const saveAsViewer = (on: boolean) => { try { localStorage.setItem(VIEW_KEY, on ? '1' : '0'); } catch { /* 저장이 막혀도 화면은 바뀐다 */ } };

/** 👁 이 사람으로 보기 (관리자만): 이 탭에서만 기억 */
type ViewAs = { id: string; name: string } | null;
const WHO_KEY = 'wingwing:view-as-user';
const loadViewAs = (): ViewAs => { try { const v = sessionStorage.getItem(WHO_KEY); return v ? (JSON.parse(v) as ViewAs) : null; } catch { return null; } };
const saveViewAs = (v: ViewAs) => { try { if (v) sessionStorage.setItem(WHO_KEY, JSON.stringify(v)); else sessionStorage.removeItem(WHO_KEY); } catch { /* 막혀도 화면은 바뀐다 */ } };

/** 그 사람의 화면: 관리자 통로를 감싸 그 사람 기록을 읽기만 한다. 캐시가 섞이지 않게 따로 둔다 */
function AsUser({ who, children }: { who: { id: string }; children: ReactNode }) {
  const base = useData();
  const port = useMemo(() => viewAsPort(base, who), [base, who]);
  return <DataProvider key={who.id} port={port}>{children}</DataProvider>;
}

/** 로그인 없는 개발용: #/admin은 🪄만 있는 관리 화면. ?viewer=1 = 열람자 화면 보기 (장면 판 캡처용) */
function NoLoginRoutes() {
  const { path } = useHashRoute();
  const canEdit = !new URLSearchParams(location.search).has('viewer');
  if (path === '/admin' && canEdit) return <Lazy><MagicAdminPage renderMagic={renderMagic} /></Lazy>;
  if (path === '/make' && canEdit) return <MakeRoute />;
  return <><Screens canEdit={canEdit} /><WhatsNew /></>;
}

function AuthRoutes() {
  const { path } = useHashRoute();
  const { user } = useAuth();
  const [asViewer, setAsViewer] = useState(loadAsViewer);
  const [viewAs, setViewAs] = useState<ViewAs>(() => (loadViewAs()));
  const pickViewAs = (v: ViewAs) => { saveViewAs(v); setViewAs(v); navigate('/'); };
  // 보기 설정: 계정 값 위에 이번에 바꾼 것을 얹는다(다시 불러오지 않아도 화면을 오갈 때 그대로)
  const [prefPatch, setPrefPatch] = useState<ViewPrefs>({});
  const toast = useToast();
  const prefs: ViewPrefs = { ...user?.prefs, ...prefPatch };
  // 테마: 계정에 저장된 것을 따른다(다른 기기에서 고른 것도). 이 기기 기억은 번쩍임 방지용
  const accountTheme = user?.prefs?.theme;
  useEffect(() => { if (isThemeId(accountTheme)) setTheme(accountTheme); }, [accountTheme]);
  const savePrefs = (patch: ViewPrefs) => {
    setPrefPatch((p) => ({ ...p, ...patch }));
    authAPIService.updateProfile({ prefs: patch }).catch(() => toast('설정을 계정에 저장하지 못했어요. 이 기기에서만 기억해요.', 'error'));
  };
  // 관리자 전환은 ⚙️ 설정 안에서만 (모서리에 띄우지 않는다)
  const admin: AdminControls | undefined = user?.userType === 'admin' ? {
    manage: !asViewer,
    onManage: (on) => { setAsViewer(!on); saveAsViewer(!on); },
    viewAs,
    onLeaveViewAs: () => { saveViewAs(null); setViewAs(null); navigate('/admin'); },
  } : undefined;
  if (path === '/login') return <LoginPage />;
  if (path === '/register') return <LoginPage />; // 옛 가입 주소 — 가입도 구글 로그인으로
  if (path === '/admin') {
    return (
      <AdminRoute>
        <Lazy><AdminPage onViewAs={(who) => pickViewAs(who)} renderMagic={renderMagic} /></Lazy>
      </AdminRoute>
    );
  }
  // 🪄 만들기는 승인된 사람만(2026-11-23). 열람만 되는 친구는 ⚙️ → 🪄 만들기 신청
  if (path === '/make') return <ProtectedRoute>{user?.canMake ? <MakeRoute /> : <AccessRequestPage />}</ProtectedRoute>;
  if (path === '/make-request') return <ProtectedRoute><AccessRequestPage /></ProtectedRoute>;
  return (
    <ProtectedRoute>
      {user?.canView ? (
        <>
          {user.userType === 'admin' && viewAs
            ? <AsUser who={viewAs}><Screens key={viewAs.id} canEdit={false} account admin={admin} /></AsUser>
            : <Screens canEdit={user.userType === 'admin' ? !asViewer : user.canMake} userId={user.id} prefs={prefs} onPrefs={savePrefs} account admin={admin} />}
          {!user.nickname && <NicknameDialog open required onClose={() => {}} />}
          <WhatsNew />
        </>
      ) : (
        <AccessRequestPage />
      )}
    </ProtectedRoute>
  );
}

/** canEdit = 개발자 모드(관리자는 🛠 스위치, 친구는 만들기 승인 canMake). 그래도 고치는 건 내 과목(userId가 주인)뿐 — 화면이 과목마다 다시 본다 */
/** account = 로그인한 경우만 ⚙️에 계정 칸(닉네임·로그아웃). mock·memory는 로그인이 없어 뺀다 */
function Screens({ canEdit, userId, prefs, onPrefs, account = false, admin }: { canEdit: boolean; userId?: string; prefs?: ViewPrefs; onPrefs?: (patch: ViewPrefs) => void; account?: boolean; admin?: AdminControls }) {
  // #/?subject=…&node=… 로 들어오면(관리 화면 🪄에서 바뀐 단원 누름) 그 과목·단원부터
  const [route, setRoute] = useState<Route>(() => {
    const p = parseHash(location.hash.replace(/^#/, '')).params;
    const subjectId = p.get('subject');
    if (subjectId) return { screen: 'subject', target: { subjectId, nodeId: p.get('node') }, visit: Date.now() };
    // 관리 화면에 갔다가 뒤로 돌아오면, 보던 과목 그대로
    const s = subjectState(history.state);
    return s ? { screen: 'subject', target: s, visit: Date.now() } : { screen: 'home' };
  });
  // 주소는 다시 #/로 — 새로 고칠 때 또 그 단원으로 끌려가지 않게. 그 위에 과목 기록을 얹어 뒤로가기 = 홈
  useEffect(() => {
    if (!location.hash.includes('subject=')) return;
    navigate('/', { replace: true });
    if (route.screen === 'subject') history.pushState({ ww: 'subject', target: route.target }, '');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- 처음 들어올 때 한 번만
  // 폰·브라우저 뒤로가기: 과목 → 홈 (앞으로가기는 다시 그 과목)
  useEffect(() => {
    const onPop = () => {
      const s = subjectState(history.state);
      setRoute(s ? { screen: 'subject', target: s, visit: Date.now() } : { screen: 'home' });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // 과목을 열 때마다 기록을 하나 남긴다 — 안 남기면 뒤로가기가 앱 밖(그 전 주소, 예: 관리 화면)으로 나간다
  const open = (target: SubjectTarget) => {
    history.pushState({ ww: 'subject', target }, '');
    setRoute({ screen: 'subject', target, visit: Date.now() });
  };
  // 🏠 버튼도 뒤로가기와 같게 — 기록이 쌓이지 않게
  const goHome = () => (subjectState(history.state) ? history.back() : setRoute({ screen: 'home' }));
  const onMagic = canEdit ? openMagic : () => {};

  if (route.screen === 'home') {
    return (
      <HomeScreen
        onOpen={open}
        canEdit={canEdit}
        userId={userId}
        onMagic={onMagic}
      />
    );
  }
  return (
    <SubjectScreen
      key={route.visit} // 홈에서 다른 단축 버튼으로 들어오면 그 목표로 새로 연다
      target={route.target}
      onHome={goHome}
      canEdit={canEdit}
      userId={userId}
      onMagic={canEdit ? openMagic : undefined}
      prefs={prefs}
      onPrefs={onPrefs}
      account={account ? <AccountItems admin={admin} /> : undefined}
    />
  );
}
