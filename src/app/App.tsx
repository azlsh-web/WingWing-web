/**
 * 앱 셸: 홈과 과목 화면을 오간다. 소유: Lead.
 * 기억하는 값은 최소로 — 어느 화면인지와 과목 화면으로 들어갈 때의 목표(SubjectTarget)뿐.
 */
import { useState } from 'react';
import { HomeScreen } from '../features/home';
import { SubjectScreen } from '../features/study';
import { SkeletonAction } from './SkeletonAction';
import type { HomeView, RenderSkeletonAction, SubjectTarget } from './contracts';

type Route = { screen: 'home'; view: HomeView } | { screen: 'subject'; target: SubjectTarget; visit: number };

export default function App() {
  const [route, setRoute] = useState<Route>({ screen: 'home', view: 'queue' });

  if (route.screen === 'home') {
    return (
      <HomeScreen
        view={route.view}
        onView={(view) => setRoute({ screen: 'home', view })}
        onOpen={(target) => setRoute({ screen: 'subject', target, visit: Date.now() })}
      />
    );
  }

  const { subjectId } = route.target;
  const renderSkeletonAction: RenderSkeletonAction = ({ label, variant, hint }) => (
    <SkeletonAction subjectId={subjectId} label={label} variant={variant} hint={hint} />
  );
  return (
    <SubjectScreen
      key={route.visit} // 홈에서 다른 단축 버튼으로 들어오면 그 목표로 새로 연다
      target={route.target}
      onHome={() => setRoute({ screen: 'home', view: 'queue' })}
      renderSkeletonAction={renderSkeletonAction}
    />
  );
}
