/**
 * 과목 화면 — 렌즈 스위치 [📖 학습 모드] ↔ [🛠️ 자료 준비 모드].
 * 학습: 1열 목차(숙련도 링) · 2열 브릿지↔개념 흐름 · 3열 포스트잇 스택(→ 문제 도전 패널로 전환).
 * 준비: 1열 목차 + 원본 자료 추가 · 2열 수업 기록/문제 보드 · 3열 자료·반영 기록.
 */
import { useCallback, useMemo, useState } from 'react';
import { ArrowLeft, PenLine } from 'lucide-react';
import type { Lens, QuizFilter, SubjectScreenProps } from '../../app/contracts';
import { ancestorsOf, buildTree, computeMastery, currentExam, findNode, quizUnits, unitsInScope } from '../../core';
import { useAssetUrls, useSubjectSnapshot } from '../../data/DataProvider';
import type { Id } from '../../types/schema';
import { Button } from '../../ui';
import { Postits } from './Postits';
import { PrepBoard, PrepSide } from './Prep';
import { QuizPanel } from './QuizPanel';
import { unitsWithContent } from './content';
import { Reading } from './Reading';
import { Toc } from './Toc';
import './study.css';

/** 문제 범위: 과목 전체(홈 단축키) · 목차에서 고른 범위 · 개념 Box 하나 */
type QuizOpen = { filter: QuizFilter; scope: 'all' | 'selected' | Id; visit: number };
const EXAM_LABEL = { 'open-book': '오픈북', 'closed-book': '클로즈북', undecided: '방식 미정' } as const;

export function SubjectScreen({ target, onHome, renderSkeletonAction }: SubjectScreenProps) {
  const { data: snap, isError, refetch } = useSubjectSnapshot(target.subjectId);
  const assets = useAssetUrls(target.subjectId);
  const [lens, setLens] = useState<Lens>(target.lens ?? 'study');
  const [selectedId, setSelectedId] = useState<Id | null>(target.nodeId ?? null);
  const [focusUnitId, setFocusUnitId] = useState<Id | null>(target.nodeId ?? null);
  const [activeUnitId, setActiveUnitId] = useState<Id | null>(target.nodeId ?? null);
  const [quiz, setQuiz] = useState<QuizOpen | null>(target.quiz ? { filter: target.quiz, scope: 'all', visit: 0 } : null);
  const [layout, setLayout] = useState<'open' | 'closed' | null>(null);

  const tree = useMemo(() => (snap ? buildTree(snap.nodes) : []), [snap]);
  const mastery = useMemo(() => (snap ? computeMastery(tree, snap.quizzes, snap.attempts) : new Map()), [snap, tree]);
  const quizCount = useMemo(() => {
    const m = new Map<Id, number>();
    snap?.quizzes.filter((q) => !q.retired).forEach((q) => quizUnits(q).forEach((id) => m.set(id, (m.get(id) ?? 0) + 1)));
    return m;
  }, [snap]);
  const onActiveUnit = useCallback((id: Id) => setActiveUnitId(id), []);

  if (isError) return <div className="subject-msg">과목을 불러오지 못했어요. <Button size="small" onClick={() => void refetch()}>다시 시도</Button></div>;
  if (!snap) return <div className="subject-msg muted" role="status">불러오는 중…</div>;

  const selected = selectedId ? findNode(tree, selectedId) : null;
  // 단원을 고르면 그 단원이 속한 절을 펼쳐 읽고, 그 단원으로 스크롤한다
  const readScope = selected?.kind === 'unit' && selected.parentId ? findNode(tree, selected.parentId) : selected;
  const readUnits = unitsWithContent(unitsInScope(tree, readScope ? [readScope.id] : undefined), snap.blocks, snap.revisions);
  const openIds = new Set(selectedId ? [...ancestorsOf(snap.nodes, selectedId).map((n) => n.id), selectedId] : []);
  const scopeTitle = selected?.label ?? '과목 전체';
  const postitCount = new Map<Id, number>();
  snap.blocks.filter((b) => b.kind === 'postit').forEach((b) => postitCount.set(b.nodeId, (postitCount.get(b.nodeId) ?? 0) + 1));
  const activeUnit = (activeUnitId && findNode(tree, activeUnitId)) || readUnits[0]?.node || null;

  const exam = currentExam(snap.exams);
  const openBook = layout ? layout === 'open' : exam?.examType === 'open-book';
  const layoutNote = layout ? '직접 바꿈' : exam ? `${exam.name}(${EXAM_LABEL[exam.examType]}) 기준` : '시험 정보 없음 · 시험지';

  const quizScope = !quiz || quiz.scope === 'all' ? null : quiz.scope === 'selected' ? selected : findNode(tree, quiz.scope);
  const quizUnitIds = quizScope ? new Set(unitsInScope(tree, [quizScope.id]).map((u) => u.id)) : undefined;

  function select(id: Id | null) {
    setSelectedId(id);
    setFocusUnitId(id);
    if (id) { const n = findNode(tree, id); if (n?.kind === 'unit') setActiveUnitId(id); }
    if (quiz) setQuiz({ filter: 'auto', scope: 'selected', visit: Date.now() }); // 범위를 바꾸면 문제도 그 범위로
  }
  const openQuiz = (unitId?: Id) => { setLens('study'); setQuiz({ filter: 'auto', scope: unitId ?? 'selected', visit: Date.now() }); };

  const quizPanel = quiz && (
    <QuizPanel
      key={quiz.visit + (quizScope?.id ?? 'all')}
      snap={snap}
      unitIds={quizUnitIds}
      scopeTitle={quizScope?.label ?? '과목 전체'}
      initialFilter={quiz.filter}
      openBook={openBook}
      layoutNote={layoutNote}
      onToggleLayout={() => setLayout(openBook ? 'closed' : 'open')}
      onClose={() => setQuiz(null)}
      onMake={() => { setQuiz(null); setLens('prep'); if (quizScope) setSelectedId(quizScope.id); }}
      assets={assets}
    />
  );

  const mode = lens === 'prep' ? 'prep' : quiz ? (openBook ? 'quiz-open' : 'quiz-closed') : 'read';

  return (
    <div className={`subject lens-${lens}`}>
      <header className="subject-top">
        <button className="subject-back" onClick={onHome} aria-label="홈으로"><ArrowLeft size={18} aria-hidden /></button>
        <h1 className="subject-name">{snap.subject.name}</h1>
        <div className="lens" role="tablist" aria-label="화면 렌즈">
          <button role="tab" aria-selected={lens === 'study'} onClick={() => setLens('study')}>📖 학습 모드</button>
          <button role="tab" aria-selected={lens === 'prep'} onClick={() => { setLens('prep'); setQuiz(null); }}>🛠️ 자료 준비 모드</button>
        </div>
      </header>

      <div className={`subject-grid mode-${mode}`}>
        <aside className="col col-1 col-scroll">
          <Toc
            tree={tree}
            lens={lens}
            mastery={mastery}
            quizCount={quizCount}
            selectedId={selectedId}
            openIds={openIds}
            onSelect={select}
            footer={lens === 'prep' && renderSkeletonAction({ label: '📄 + 원본 자료(강의노트) 추가', variant: tree.length ? 'default' : 'primary' })}
          />
        </aside>

        {lens === 'prep' ? (
          <>
            <main className="col col-2 col-scroll">
              <PrepBoard snap={snap} tree={tree} scopeId={selectedId} scopeTitle={scopeTitle} lectureDate={target.lectureDate}
                skeleton={renderSkeletonAction({ label: '📄 강의노트 PDF 고르기', variant: 'primary', hint: '원본 PDF는 서버에 올리지 않아요' })} />
            </main>
            <aside className="col col-3 col-scroll"><PrepSide snap={snap} /></aside>
          </>
        ) : (
          <>
            {/* 문제 패널은 오픈북·시험지 전환 때 다시 만들어지지 않게 늘 같은 자리(aside)에 두고, 시험지면 2열을 숨긴다 */}
            <main className="col col-2 col-scroll" hidden={mode === 'quiz-closed'}>
              {tree.length === 0 ? (
                <div className="read-empty">
                  <h2>아직 공부할 내용이 없어요</h2>
                  <p className="muted">자료 준비 모드에서 강의노트로 뼈대를 만들면 여기에 설명과 개념 Box가 생겨요.</p>
                  <Button variant="primary" onClick={() => setLens('prep')}>🛠️ 자료 준비 모드로</Button>
                </div>
              ) : (
                <Reading subjectId={snap.subject.id} units={readUnits} title={readScope?.label ?? snap.subject.name} mastery={mastery} assets={assets}
                  activeUnitId={activeUnit?.id ?? null} focusUnitId={focusUnitId} postitCount={postitCount}
                  onActiveUnit={onActiveUnit} onQuizUnit={(id) => openQuiz(id)} />
              )}
            </main>
            <aside className={`col col-scroll ${mode === 'quiz-closed' ? 'col-23' : 'col-3'}`}>
              {quiz ? quizPanel : (
                <>
                  <div className="col3-top">
                    <span className="col3-title">🟨 포스트잇</span>
                    {tree.length > 0 && <Button size="small" variant="primary" onClick={() => openQuiz()}><PenLine size={14} aria-hidden />문제 도전</Button>}
                  </div>
                  <Postits key={activeUnit?.id ?? 'none'} snap={snap} unit={activeUnit} assets={assets} />
                </>
              )}
            </aside>
          </>
        )}
      </div>
    </div>
  );
}
