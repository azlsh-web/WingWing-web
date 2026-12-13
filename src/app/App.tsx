/**
 * 앱 셸: 로그인 관문 → 홈과 과목 화면을 오간다. 소유: Lead (로그인 부분: D1, 8주차 client의 App 구성).
 * - /auth/callback → AuthCallbackHandler (AuthProvider 밖, 실습과 같음)
 * - #/login → 구글(아주대) 로그인 (#/register도 여기로)
 * - #/admin → AdminRoute(관리자) → 관리자 화면 (공개 신청 · 공개 과목 · 신고 · 사람). 🪄는 과목 주인 판에서만 (2026-12-08)
 * - #/?subject=<과목>&node=<노드> → 과목 화면을 그 노드로 (🪄 반영 뒤 바로 가기)
 * - #/make?subject=<과목> → 🪄 마술봉 v2 (과목 주인만 — 서버가 주인을 확인한다)
 * - #/plans → 요금제 화면 · /pay/success · /pay/fail → 결제창에서 돌아온 화면 (토스가 돌려보내는 주소라 해시가 아니라 경로다 — /auth/callback과 같다).
 *   결과 화면을 떠나면 경로를 '/'로 되돌린다. 로그인 전이면 결과는 남겨 두고 샘플 홈 + 로그인 팝업, 로그인하면 결과를 보여 준다 (payPath.ts)
 * - 없는 주소 · 볼 수 없는 화면 → 홈으로 가며 알림 한 번 (routes.ts)
 * - 나머지 → 로그인했으면 아주대 계정(또는 관리자)일 때 홈 · 과목, 아니면 다시 로그인 안내.
 *   로그인 안 했으면 로그인 화면으로 보내지 않고 샘플 과목이 든 홈(GuestRoutes) — 실제 과목으로 가려 할 때만 로그인을 받는다 (2026-12-11)
 * mock 모드(VITE_DATA_SOURCE=mock, 보드 ?db=memory)는 로그인 없이 바로 과목 화면.
 * 어느 화면이든 왼쪽 줄(1열, 폰은 아래 막대)이 있다 (사용자 2026-12-12): 과목 화면은 자기 줄, 홈 · 🪄 · 요금제 · 결제 결과 · 관리자는 AppFrame(🏠 · ⚙).
 *   로그인 · 계정 안내는 갈 곳이 없어 줄 없이.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AdminRoute from '../components/AdminRoute';
import AuthCallbackHandler from '../components/AuthCallbackHandler';
import { GuestAccount, GuestNotice, LoginAsk } from '../components/GuestLogin';
import { AccountItems, type AdminControls } from '../components/AccountMenu';
import NicknameDialog from '../components/NicknameDialog';
import WhatsNew from '../components/WhatsNew';
import ProtectedRoute from '../components/ProtectedRoute';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { storedObject } from '../core';
import { navigate, PageTitle, parseHash, useHashRoute } from '../utils/hashRoute';
import { DataProvider, dataSource, useData, useSubjectSnapshot } from '../data/DataProvider';
import { viewAsPort } from '../data/http/viewAs';
import { createMockPort, memoryStore } from '../data/mock/mockPort';
import { SEED_SUBJECT_ID } from '../data/mock/seed';
import { HomeScreen, SubjectManage } from '../features/home';
import { SubjectSkeleton } from '../features/subject/SubjectSkeleton';
import AccessRequestPage from '../pages/AccessRequestPage';
import { ADMIN_PARTS } from '../pages/adminParts';
// 개발자 화면 · 🪄 만들기는 여는 사람만 받는다 — 공부하는 친구의 첫 화면 번들에서 뺀다 (2026-12-01, 첫 로딩이 느렸다)
const AdminPage = lazy(() => import('../pages/AdminPage'));
const MakePage = lazy(() => import('../features/subject/make/MakePage').then((m) => ({ default: m.MakePage })));
// 요금제 · 결제 결과 화면도 여는 사람만 받는다
const PlansPage = lazy(() => import('../features/plans').then((m) => ({ default: m.PlansPage })));
const PaySuccessPage = lazy(() => import('../features/plans').then((m) => ({ default: m.PaySuccessPage })));
const PayFailPage = lazy(() => import('../features/plans').then((m) => ({ default: m.PayFailPage })));
// 과목 화면도 홈 첨 화면 번들에서 뺀다 — 마크다운·수식(KaTeX)까지 있어 홈이 받는 JS의 절반이었다 (2026-12-10, LCP).
// 글 그리기 본체도 같이 받아, 화면이 뜨면 단원마다 기다리지 않고 바로 그린다. 홈이 뜨고 한가할 때 미리 받아 둔다(Screens)
const loadSubject = () => Promise.all([import('../features/subject'), preloadMarkdown()]).then(([m]) => ({ default: m.SubjectScreen }));
const SubjectScreen = lazy(loadSubject);
import LoginPage from '../pages/LoginPage';

import { authAPIService } from '../services/authApi';
import { isThemeId, Loading, preloadMarkdown, setTheme, useToast } from '../ui';
import { SampleMode } from '../ui/sample';

const Lazy = ({ children }: { children: ReactNode }) => <Suspense fallback={<Loading what="화면" />}>{children}</Suspense>;
import type { Id } from '../types/schema';
import type { LoginReason, SubjectTarget, ViewPrefs } from './contracts';
import { AppFrame } from './AppFrame';
import { entryFor } from './entry';
import { deferPay, leavePay, usePayRoute, type PayKind } from './payPath';
import { isKnownPath, NO_ENTRY, NO_SCREEN } from './routes';
import { FEATURES } from './features';

type Route = { screen: 'home' } | { screen: 'subject'; target: SubjectTarget; visit: number };

/** 과목 화면이 남긴 브라우저 기록이면 그 목표 */
const subjectState = (s: unknown): SubjectTarget | null =>
  typeof s === 'object' && s !== null && (s as { ww?: unknown }).ww === 'subject' ? (s as { target: SubjectTarget }).target : null;

/** 둘러보기(sampleOnly)에는 샘플 과목밖에 없다 — 주소나 브라우저 기록에 실제 과목이 남아 있어도 열지 않는다(빈 화면이 된다) */
const canOpen = (t: SubjectTarget | null, sampleOnly: boolean): t is SubjectTarget => !!t && (!sampleOnly || t.subjectId === SEED_SUBJECT_ID);

/** 로그인 전 둘러보기에서 누르면 로그인 팝업을 띄우는 주소 (내 계정이 있어야 하는 화면) */
const NEEDS_LOGIN = new Set(['/plans', '/make', '/make-request']);

const noLogin = () => dataSource() === 'mock' || new URLSearchParams(location.search).get('db') === 'memory';

/** 🪄는 만들기 화면 하나 (옛 관리 화면 🪄는 2026-12-08에 지움) */
const openMagic = (subjectId: Id) => navigate(`/make?subject=${encodeURIComponent(subjectId)}`);

/** 과목 이름을 탭 제목으로. 과목 화면 · 🪄와 같은 캐시(같은 키)를 읽어 한 번만 받는다 — 화면 코드를 기다리는 동안 데이터를 먼저 받기 시작하는 덤도 있다 */
function SubjectTitle({ subjectId, prefix = '', fallback }: { subjectId: Id; prefix?: string; fallback?: string }) {
  const name = useSubjectSnapshot(subjectId).data?.subject.name;
  return <PageTitle name={name ? `${prefix}${name}` : fallback} />;
}

/** 과목 밖 화면 틀에 넘길 것 — 설정 저장 · ⚙ 안 계정 칸. 로그인 없는 개발용은 비어 있다 */
type FrameProps = { prefs?: ViewPrefs; onPrefs?: (patch: ViewPrefs) => void; account?: ReactNode };
/** 홈이 아닌 과목 밖 화면(🪄 · 요금제 · 결제 결과 · 관리자): 왼쪽 줄 🏠 = 홈으로 */
const Framed = ({ frame, onHome = () => navigate('/'), children }: { frame?: FrameProps; onHome?: () => void; children: ReactNode }) => (
  <AppFrame onHome={onHome} {...frame}>{children}</AppFrame>
);

/** 갈 수 없는 주소: 홈으로 보내며 한 번 알린다 — 없는 화면도, 볼 수 없는 화면도 같은 방식 */
function GoHome({ why }: { why: string }) {
  const toast = useToast();
  const told = useRef(false); // 개발 모드(StrictMode)는 효과를 두 번 돌린다 — 알림은 한 번만
  useEffect(() => {
    if (told.current) return;
    told.current = true;
    toast(why);
    navigate('/', { replace: true });
  }, [toast, why]);
  return null;
}

/** #/make?subject=… — 돌아가기는 뒤로(없으면 홈), 공부 화면 보기는 그 과목 */
function MakeRoute({ frame }: { frame?: FrameProps }) {
  const { params } = useHashRoute();
  const subjectId = params.get('subject');
  if (!subjectId) return <Framed frame={frame}><PageTitle name="🪄 만들기" /><p className="muted">과목을 골라 주세요.</p></Framed>;
  // 제목은 Suspense 밖에 둔다 — 안에 두면 화면 코드를 받는 동안 제목도 같이 멈춘다
  return <Framed frame={frame}><SubjectTitle subjectId={subjectId} prefix="🪄 " fallback="🪄 만들기" /><Lazy><MakePage subjectId={subjectId} onBack={() => (history.length > 1 ? history.back() : navigate('/'))} onOpenSubject={(nodeId) => navigate(`/?subject=${encodeURIComponent(subjectId)}${nodeId ? `&node=${encodeURIComponent(nodeId)}` : ''}`)} /></Lazy></Framed>;
}

/** #/plans — 돌아가기는 뒤로(없으면 홈) */
function PlansRoute({ frame }: { frame?: FrameProps }) {
  return <Framed frame={frame}><PageTitle name="요금제" /><Lazy><PlansPage onBack={() => (history.length > 1 ? history.back() : navigate('/'))} /></Lazy></Framed>;
}
/** 결제창에서 돌아온 화면. 값(결제 키 등)은 main.tsx가 이미 꺼내 두고 주소에서 지웠다 (features/plans/payReturn) */
function PayRoute({ kind, frame }: { kind: PayKind; frame?: FrameProps }) {
  // 결과 화면에서 다른 주소로 가면(⚙ 요금제 · 관리자 화면 · 로그아웃) 경로도 '/'로 — 안 그러면 경로가 /pay/…로 남아 결과 화면 그대로다
  useEffect(() => {
    window.addEventListener('hashchange', leavePay);
    return () => window.removeEventListener('hashchange', leavePay);
  }, []);
  // 🏠: 해시가 이미 #/이면 바뀌지 않아 위 신호가 오지 않는다 — 먼저 떠나고 홈으로
  return <Framed frame={frame} onHome={() => { leavePay(); navigate('/'); }}><PageTitle name={kind === 'success' ? '결제 확인' : '결제가 끝나지 않았어요'} /><Lazy>{kind === 'success' ? <PaySuccessPage /> : <PayFailPage />}</Lazy></Framed>;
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

/** 👁 이 사람으로 보기 (관리자만): 이 탭에서만 기억 */
type ViewAs = { id: string; name: string } | null;
const WHO_KEY = 'wingwing:view-as-user';
// id는 서버로 가는 요청에 실린다 — 객체가 아니거나 id가 UUID 모양이 아니면 버린다 (예전엔 확인 없이 as로 믿었다)
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const loadViewAs = (): ViewAs => {
  try {
    const v = storedObject(sessionStorage.getItem(WHO_KEY));
    return v && typeof v.id === 'string' && UUID.test(v.id) && typeof v.name === 'string' ? { id: v.id, name: v.name } : null;
  } catch { return null; }
};
const saveViewAs = (v: ViewAs) => { try { if (v) sessionStorage.setItem(WHO_KEY, JSON.stringify(v)); else sessionStorage.removeItem(WHO_KEY); } catch { /* 막혀도 화면은 바뀐다 */ } };

/** 그 사람의 화면: 관리자 통로를 감싸 그 사람 기록을 읽기만 한다. 캐시가 섞이지 않게 따로 둔다 */
function AsUser({ who, children }: { who: { id: string }; children: ReactNode }) {
  const base = useData();
  const port = useMemo(() => viewAsPort(base, who), [base, who]);
  return <DataProvider key={who.id} port={port}>{children}</DataProvider>;
}

/** 로그인 없는 개발용: ?viewer=1 = 열람자 화면 보기 (장면 판 캡처용). 관리자 화면은 서버가 있어야 해서 없다 */
function NoLoginRoutes() {
  const { path } = useHashRoute();
  const canEdit = !new URLSearchParams(location.search).has('viewer');
  const pay = usePayRoute().path;
  if (pay) return <PayRoute kind={pay} />;
  // 없는 주소는 홈 + 알림. 로그인 · 관리자 주소는 있는 주소지만 이 모드에 없어 예전처럼 말없이 홈
  if (!isKnownPath(path)) return <GoHome why={NO_SCREEN} />;
  // 🪄 만들기를 숨긴 발표판(P1): 주소를 직접 쳐도 홈으로 (FEATURES.magic, 2026-12-13 "마술봉 여전히 찾아지는데?") — 주소 · 화면 코드는 그대로
  if (!FEATURES.magic && path === '/make') return <GoHome why={NO_SCREEN} />;
  if (path === '/plans') return <PlansRoute />;
  if (path === '/make') return canEdit ? <MakeRoute /> : <GoHome why={NO_ENTRY} />;
  return <><Screens canEdit={canEdit} /><WhatsNew /></>;
}

/**
 * 로그인 전 둘러보기: 샘플 과목 하나로 홈 · 과목 화면을 그대로 쓴다. 데이터는 이 탭 메모리에만 있고 서버에는 아무것도 묻지 않는다
 * (실제 과목 · 남의 기록은 서버가 로그인 없이는 주지 않는다 — 여기서 풀린 권한은 없다).
 * 로그인은 실제 과목 · 내 계정으로 가려 할 때만: ＋ 과목 추가, 안내 줄 · ⚙의 로그인, 실제 과목 주소(#/?subject=…) · 요금제 · 🪄 주소
 */
function GuestRoutes({ path, payFirst = false }: { path: string; payFirst?: boolean }) {
  // 샘플 풀이 기록은 오늘 가까이로 옮긴다 — 고정 날짜면 홈 '최근 7일' 막대가 늘 비었다 (2026-12-13)
  const [port] = useState(() => createMockPort({ store: memoryStore(), recentAttempts: true }));
  // 결제 결과 주소로 들어왔다(로그인이 풀린 채): 결과는 남겨 두고 로그인을 받는다 — 로그인하면 결과를 보여 준다 (payPath.ts)
  const [payAsk, setPayAsk] = useState(payFirst);
  // 누가 보내 준 실제 과목 주소로 들어왔으면 바로 로그인을 받는다 (샘플 홈은 뒤에 보인다)
  const [asking, setAsking] = useState(() => {
    const id = parseHash(location.hash.replace(/^#/, '')).params.get('subject');
    return !!id && id !== SEED_SUBJECT_ID;
  });
  // 누른 자리가 준 로그인 까닭(예: ＋ 과목 추가). 없으면 팝업 기본 말
  const [why, setWhy] = useState<LoginReason | undefined>();
  const ask = (reason?: LoginReason) => { setWhy(reason); setAsking(true); };
  // 내 계정이 있어야 하는 주소(⚙ 요금제 · 🪄 만들기)로 가려 하면: 보던 화면은 그대로 두고 로그인을 받는다. 닫으면 주소를 홈으로 되돌린다
  const elsewhere = NEEDS_LOGIN.has(path);
  const close = () => { setAsking(false); setWhy(undefined); setPayAsk(false); if (elsewhere) navigate('/', { replace: true }); };
  const reason = elsewhere || payAsk ? undefined : why;
  return (
    <DataProvider port={port}>
      <SampleMode.Provider value>
        <Screens canEdit={false} guest={{ ask }} />
      </SampleMode.Provider>
      <LoginAsk open={asking || elsewhere || payAsk} onClose={close} account={elsewhere || payAsk} title={reason?.title} text={reason?.text} />
    </DataProvider>
  );
}

function AuthRoutes() {
  const { path, params } = useHashRoute();
  const { user, loading, authError } = useAuth();
  const entry = entryFor({ loading, signedIn: Boolean(user), authError });
  // 로그인 전에 결제 결과 주소로 왔다: 결과 값은 남기고 경로만 '/'로 — 로그인 화면에 갇히지 않고, 로그인하면 결과를 본다
  const pay = usePayRoute();
  const signedOut = entry === 'guest' || entry === 'login';
  useEffect(() => { if (pay.path && signedOut) deferPay(pay.path); }, [pay.path, signedOut]);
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
  // 관리자는 ⚙️ 안 '관리자 화면' 버튼 하나 — 🛠 개발자 모드 스위치는 없앴다(2026-12-08). 친구 화면은 👁로
  const admin: AdminControls | undefined = user?.userType === 'admin' ? {
    viewAs,
    onLeaveViewAs: () => { saveViewAs(null); setViewAs(null); navigate('/admin'); },
  } : undefined;
  // 과목 밖 화면 왼쪽 줄 ⚙ = 과목 화면 ⚙와 같은 설정 · 같은 계정 칸
  const frame: FrameProps = { prefs, onPrefs: savePrefs, account: <AccountItems admin={admin} /> };
  // 화면마다 <PageTitle>로 탭 제목을 바꾼다 (홈 · 과목은 Screens 안에서)
  const denied = <><PageTitle name="아주대 계정 안내" /><AccessRequestPage /></>;
  if (!isKnownPath(path)) return <GoHome why={NO_SCREEN} />;
  // 🪄 만들기를 숨긴 발표판(P1): 주소를 직접 쳐도 홈으로 (FEATURES.magic, 2026-12-13 "마술봉 여전히 찾아지는데?") — 주소 · 화면 코드는 그대로
  if (!FEATURES.magic && path === '/make') return <GoHome why={NO_SCREEN} />;
  if (path === '/login' || path === '/register') return <><PageTitle name="로그인" /><LoginPage /></>; // #/register = 옛 가입 주소 — 가입도 구글 로그인으로
  if (path === '/admin') {
    // 관리자가 아니면(둘러보기 포함) 다른 볼 수 없는 화면처럼 홈으로 + 알림. 로그인 확인이 실패한 사람은 AdminRoute가 로그인 화면으로
    if (entry === 'guest' || (user && user.userType !== 'admin')) return <GoHome why={NO_ENTRY} />;
    const part = ADMIN_PARTS.find((x) => x.key === params.get('part'))?.label;
    return (
      <AdminRoute>
        <PageTitle name={part ? `${part} · 관리자 화면` : '관리자 화면'} />
        <Framed frame={frame}><Lazy><AdminPage onViewAs={(who) => pickViewAs(who)} /></Lazy></Framed>
      </AdminRoute>
    );
  }
  // 🪄 만들기는 아주대 계정이면 누구나(2026-12-08, 만들기 신청 · 승인 없앰). 아니면 다시 로그인 안내.
  // 옛 #/make-request 주소는 안내 화면이 홈으로 돌려보낸다
  // 결제창에서 돌아온 화면 · 요금제: 로그인한 아주대 계정만 (승인 요청에 로그인 증표가 실린다).
  // 경로가 /pay/…이거나, 로그인 전에 받아 둔 결과가 있는데 이제 로그인했으면. 로그인 전이면 아래 둘러보기 · 로그인 화면으로 (위 deferPay)
  const payKind = pay.path ?? (entry === 'app' ? pay.held : null);
  if (payKind && (entry === 'app' || entry === 'wait')) return <ProtectedRoute>{user?.canView ? <PayRoute kind={payKind} frame={frame} /> : denied}</ProtectedRoute>;
  // 로그인 안 한 사람: 로그인 화면으로 보내지 않고 샘플 홈. 로그인 확인이 실패한 사람은 로그인 화면에서 이유를 본다(ProtectedRoute).
  // 요금제 · 🪄 주소도 여기서 받는다 — 보던 화면 위에 로그인 팝업만 띄운다
  if (entry === 'guest') return <GuestRoutes path={path} payFirst={!!pay.path} />;
  if (path === '/plans') return <ProtectedRoute>{user?.canView ? <PlansRoute frame={frame} /> : denied}</ProtectedRoute>;
  if (path === '/make') return <ProtectedRoute>{user?.canMake ? <MakeRoute frame={frame} /> : denied}</ProtectedRoute>;
  if (path === '/make-request') return <ProtectedRoute>{denied}</ProtectedRoute>;
  return (
    <ProtectedRoute>
      {user?.canView ? (
        <>
          {user.userType === 'admin' && viewAs
            ? <AsUser who={viewAs}><Screens key={viewAs.id} canEdit={false} account admin={admin} /></AsUser>
            // canMake = 아주대 계정 누구나(2026-12-08). 그래도 고치는 건 내 과목뿐
            : <Screens canEdit={user.canMake} userId={user.id} prefs={prefs} onPrefs={savePrefs} account admin={admin} />}
          {!user.nickname && <NicknameDialog open required onClose={() => {}} />}
          <WhatsNew />
        </>
      ) : denied}
    </ProtectedRoute>
  );
}

/** canEdit = 만들기 권한(canMake). 그래도 고치는 건 내 과목(userId가 주인)뿐 — 화면이 과목마다 다시 본다 */
/** account = 로그인한 경우만 ⚙️에 계정 칸(닉네임·로그아웃). mock·memory는 로그인이 없어 뺀다 */
/** guest = 로그인 전 둘러보기: 샘플 과목만 열고, ＋ 과목 추가 · 안내 줄 · ⚙ 계정 칸이 로그인을 받는다(ask) */
function Screens({ canEdit, userId, prefs, onPrefs, account = false, admin, guest }: { canEdit: boolean; userId?: string; prefs?: ViewPrefs; onPrefs?: (patch: ViewPrefs) => void; account?: boolean; admin?: AdminControls; guest?: { ask: (why?: LoginReason) => void } }) {
  const sampleOnly = !!guest;
  // #/?subject=…&node=… 로 들어오면(관리 화면 🪄에서 바뀐 단원 누름) 그 과목·단원부터
  const [route, setRoute] = useState<Route>(() => {
    const p = parseHash(location.hash.replace(/^#/, '')).params;
    const subjectId = p.get('subject');
    const linked = subjectId ? { subjectId, nodeId: p.get('node') } : null;
    if (canOpen(linked, sampleOnly)) return { screen: 'subject', target: linked, visit: Date.now() };
    // 관리 화면에 갔다가 뒤로 돌아오면, 보던 과목 그대로
    const s = subjectState(history.state);
    return canOpen(s, sampleOnly) ? { screen: 'subject', target: s, visit: Date.now() } : { screen: 'home' };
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
      setRoute(canOpen(s, sampleOnly) ? { screen: 'subject', target: s, visit: Date.now() } : { screen: 'home' });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [sampleOnly]);
  // 과목을 열 때마다 기록을 하나 남긴다 — 안 남기면 뒤로가기가 앱 밖(그 전 주소, 예: 관리 화면)으로 나간다
  const open = (target: SubjectTarget) => {
    history.pushState({ ww: 'subject', target }, '');
    setRoute({ screen: 'subject', target, visit: Date.now() });
  };
  // 🏠 버튼도 뒤로가기와 같게 — 기록이 쌓이지 않게
  const goHome = () => (subjectState(history.state) ? history.back() : setRoute({ screen: 'home' }));
  // 과목 안 ⚙ 과목 관리에서 이 과목을 지웠다: 바로 홈으로(지운 과목을 다시 불러오다 오류 화면에 갇혔다). "지웠어요" 알림은 관리 판이 띄운다.
  // 앞으로가기로 지운 과목에 돌아오지 않게 이 칸의 과목 기록도 지운다
  const leaveDeleted = () => {
    if (subjectState(history.state)) history.replaceState(null, '');
    setRoute({ screen: 'home' });
  };
  const onMagic = canEdit && FEATURES.magic ? openMagic : () => {};
  // ⚙ 안 계정 칸 — 홈 왼쪽 줄 ⚙와 과목 안 ⚙가 같은 것
  // 로그인 버튼은 까닭 없이 부른다 (누른 이벤트가 까닭으로 넘어가지 않게)
  const askLogin = guest && (() => guest.ask());
  const accountItems = askLogin ? <GuestAccount onLogin={askLogin} /> : account ? <AccountItems admin={admin} /> : undefined;
  // 홈 ⚙ ❔ 사용법 다시 보기 → 홈 사용법 안내
  const [tourAgain, setTourAgain] = useState(0);
  // 홈이 뜨고 한가해지면 과목 화면 코드를 미리 받는다 — 누른 뒤에 받기 시작하면 폰에서 1초 넘게 빈 화면이다
  useEffect(() => {
    const warm = () => { void loadSubject().catch(() => {}); };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(warm, 1500);
    return () => window.clearTimeout(id);
  }, []);

  if (route.screen === 'home') {
    return (
      <AppFrame atHome onHome={goHome} prefs={prefs} onPrefs={onPrefs} account={accountItems} onHelp={() => setTourAgain((n) => n + 1)}>
        <PageTitle />
        <HomeScreen
          onOpen={open}
          canEdit={canEdit}
          userId={userId}
          onMagic={onMagic}
          onAskLogin={guest?.ask}
          notice={askLogin ? <GuestNotice onLogin={askLogin} /> : undefined}
          tourAgain={tourAgain}
        />
      </AppFrame>
    );
  }
  return (
    <>
    {/* Suspense 밖: 과목 화면 코드를 받는 동안에도 제목이 바뀌고 과목 데이터를 먼저 받기 시작한다 */}
    <SubjectTitle subjectId={route.target.subjectId} />
    <Suspense fallback={<SubjectSkeleton />}>
    <SubjectScreen
      key={route.visit} // 홈에서 다른 단축 버튼으로 들어오면 그 목표로 새로 연다
      target={route.target}
      onHome={goHome}
      canEdit={canEdit}
      userId={userId}
      onMagic={canEdit && FEATURES.magic ? openMagic : undefined}
      // 과목 안 ⚙ '과목 관리' = 홈 ✎와 같은 판 (판 하나, 문 둘 — 2026-12-08)
      renderManage={canEdit ? (subjectId, onClose) => <SubjectManage subjectId={subjectId} userId={userId} onClose={onClose} onMagic={openMagic} onDeleted={leaveDeleted} /> : undefined}
      prefs={prefs}
      onPrefs={onPrefs}
      account={accountItems}
    />
    </Suspense>
    </>
  );
}
