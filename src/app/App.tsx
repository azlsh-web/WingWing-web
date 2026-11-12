/**
 * 앱 셸: 로그인 관문 → 홈과 과목 화면을 오간다. 소유: Lead (로그인 관문 부분: D1).
 * 기억하는 값은 최소로 — 어느 화면인지와 과목 화면으로 들어갈 때의 목표(SubjectTarget)뿐.
 */
import { useState } from 'react';
import { useViewer } from '../data/DataProvider';
import { AccountBar, AuthGate } from '../features/auth';
import { HomeScreen } from '../features/home';
import { SubjectMagic, SubjectScreen } from '../features/study';
import type { SubjectTarget } from './contracts';

type Route = { screen: 'home' } | { screen: 'subject'; target: SubjectTarget; visit: number };

export default function App() {
  return (
    <AuthGate>
      <Screens />
      <AccountBar />
    </AuthGate>
  );
}

function Screens() {
  const [route, setRoute] = useState<Route>({ screen: 'home' });
  const { canEdit } = useViewer();
  const open = (target: SubjectTarget) => setRoute({ screen: 'subject', target, visit: Date.now() });

  if (route.screen === 'home') {
    return (
      <HomeScreen
        onOpen={open}
        renderMagic={(subjectId, onClose, onGo) =>
          // 열람 계정은 🪄(자료 넣기·반영)을 쓸 수 없다 — 서버도 403
          canEdit ? <SubjectMagic subjectId={subjectId} onClose={onClose} onGo={onGo} /> : <p className="muted">🪄는 관리자만 쓸 수 있어요.</p>
        }
      />
    );
  }
  return (
    <SubjectScreen
      key={route.visit} // 홈에서 다른 단축 버튼으로 들어오면 그 목표로 새로 연다
      target={route.target}
      onHome={() => setRoute({ screen: 'home' })}
    />
  );
}
