/**
 * 앱 셸: feature 화면을 조립한다. 소유: Lead.
 * 기억하는 값은 최소로 — subjectId, selectedNodeId, tab. 나머지는 데이터에서 계산한다.
 */
import { Home } from 'lucide-react';
import { useState } from 'react';
import { useSubjectSnapshot } from '../data/DataProvider';
import { HomePage } from '../features/home';
import { LearnColumn, TocPanel } from '../features/learn';
import { QuizWorkspace } from '../features/quiz';
import { SkeletonAction } from './SkeletonAction';
import type { RenderSkeletonAction } from './contracts';
import type { Id } from '../types/schema';
import './App.css';

type Tab = 'learn' | 'quiz' | 'stats';
const TABS: { id: Tab; label: string }[] = [
  { id: 'learn', label: '학습' },
  { id: 'quiz', label: '문제' },
  { id: 'stats', label: '통계' },
];

function SubjectScreen({ subjectId, onHome }: { subjectId: Id; onHome: () => void }) {
  const { data: snap } = useSubjectSnapshot(subjectId);
  const [selectedNodeId, setSelectedNodeId] = useState<Id | null>(null);
  const [tab, setTab] = useState<Tab>('learn');
  const renderSkeletonAction: RenderSkeletonAction = ({ label, variant }) => (
    <SkeletonAction subjectId={subjectId} label={label} variant={variant} />
  );
  const view = { subjectId, selectedNodeId, onSelectNode: setSelectedNodeId, renderSkeletonAction };

  return (
    <div className="app-subject">
      <header className="app-header">
        <button className="app-home" onClick={onHome} aria-label="과목 선택으로 돌아가기">
          <Home size={20} aria-hidden="true" />
        </button>
        <button className="app-title" onClick={() => setSelectedNodeId(null)} title="과목 전체 선택">
          {snap?.subject.name ?? ''}
        </button>
        <nav className="app-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <div className="app-columns">
        <aside className="col-1">
          <TocPanel {...view} />
        </aside>
        {tab === 'learn' && (
          <>
            <main className="col-2">
              <LearnColumn {...view} />
            </main>
            <aside className="col-3" aria-label="포스트잇">
              {/* Wave 2 (C6): 포스트잇 */}
            </aside>
          </>
        )}
        {tab === 'quiz' && (
          <main className="col-23">
            <QuizWorkspace {...view} conceptSlot={<LearnColumn {...view} />} />
          </main>
        )}
        {tab === 'stats' && (
          <main className="col-23">
            <p className="muted">통계 탭은 Wave 2 (C7)에서 만든다.</p>
          </main>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [subjectId, setSubjectId] = useState<Id | null>(null);
  if (!subjectId) return <HomePage onOpenSubject={setSubjectId} />;
  return <SubjectScreen key={subjectId} subjectId={subjectId} onHome={() => setSubjectId(null)} />;
}
