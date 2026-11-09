/**
 * 과목 화면 — 학습 뷰 하나로 고정한다(모드 전환 없음).
 * 1열 목차(숙련도 링) + 맨 아래 🪄 마술봉 하나(📦 자료 보관함 · 🦴 뼈대 생성 · 🪄 설명 보충)
 * 2열 브릿지↔개념 Box · 3열 포스트잇 스택 ↔ 문제 도전(어떻게 풀지 고르기 + ⚔️ 새 문제 만들기)
 */
import { useCallback, useMemo, useState } from 'react';
import { ArrowLeft, PenLine } from 'lucide-react';
import type { QuizFilter, SubjectScreenProps } from '../../app/contracts';
import { ancestorsOf, buildTree, computeMastery, currentExam, findNode, unappliedLectures, unitsForTextPrompt, unitsInScope, type QuizGenMode, type TextMode } from '../../core';
import { useAssetUrls, useSubjectSnapshot } from '../../data/DataProvider';
import type { Id } from '../../types/schema';
import { Button } from '../../ui';
import { AiModal } from './AiModal';
import { MagicHub } from './MagicHub';
import { VaultModal } from './VaultModal';
import { Postits } from './Postits';
import { QuizPanel } from './QuizPanel';
import { unitsWithContent } from './content';
import { Reading } from './Reading';
import { Toc } from './Toc';
import './study.css';

/** 문제 범위: 과목 전체(홈 단축키) · 목차에서 고른 범위 · 개념 Box 하나 */
type QuizOpen = { filter: QuizFilter; scope: 'all' | 'selected' | Id; visit: number };
const EXAM_LABEL = { 'open-book': '오픈북', 'closed-book': '클로즈북', undecided: '방식 미정' } as const;

export function SubjectScreen({ target, onHome }: SubjectScreenProps) {
  const { data: snap, isError, refetch } = useSubjectSnapshot(target.subjectId);
  const urls = useAssetUrls(target.subjectId);
  const [selectedId, setSelectedId] = useState<Id | null>(target.nodeId ?? null);
  const [focusUnitId, setFocusUnitId] = useState<Id | null>(target.nodeId ?? null);
  const [activeUnitId, setActiveUnitId] = useState<Id | null>(target.nodeId ?? null);
  const [quiz, setQuiz] = useState<QuizOpen | null>(target.quiz ? { filter: target.quiz, scope: 'all', visit: 0 } : null);
  const [layout, setLayout] = useState<'open' | 'closed' | null>(null);
  const [ai, setAi] = useState<{ task: TextMode; quizMode?: QuizGenMode; scopeId?: Id | null } | null>(target.ai ? { task: target.ai } : null);
  const [hub, setHub] = useState(false);
  const [vault, setVault] = useState<string | true | null>(target.vault ?? null);

  const tree = useMemo(() => (snap ? buildTree(snap.nodes) : []), [snap]);
  const mastery = useMemo(() => (snap ? computeMastery(tree, snap.quizzes, snap.attempts) : new Map()), [snap, tree]);
  const onActiveUnit = useCallback((id: Id) => setActiveUnitId(id), []);

  if (isError) return <div className="subject-msg">과목을 불러오지 못했어요. <Button size="small" onClick={() => void refetch()}>다시 시도</Button></div>;
  if (!snap) return <div className="subject-msg muted" role="status">불러오는 중…</div>;

  const selected = selectedId ? findNode(tree, selectedId) : null;
  // 단원을 고르면 그 단원이 속한 절을 펼쳐 읽고, 그 단원으로 스크롤한다
  const readScope = selected?.kind === 'unit' && selected.parentId ? findNode(tree, selected.parentId) : selected;
  const readUnits = unitsWithContent(unitsInScope(tree, readScope ? [readScope.id] : undefined), snap.blocks, snap.revisions);
  const openIds = new Set(selectedId ? [...ancestorsOf(snap.nodes, selectedId).map((n) => n.id), selectedId] : []);
  const waiting = unappliedLectures(snap.lectures).length;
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
  const openQuiz = (unitId?: Id) => setQuiz({ filter: 'auto', scope: unitId ?? 'selected', visit: Date.now() });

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
      onGenerate={(quizMode) => setAi({ task: 'quiz', quizMode, scopeId: quizScope?.id ?? null })}
      emptyUnits={unitsForTextPrompt(snap, { mode: 'quiz', scopeNodeIds: quizScope ? [quizScope.id] : undefined, quizMode: 'empty' }).length}
      urls={urls}
    />
  );

  const mode = quiz ? (openBook ? 'quiz-open' : 'quiz-closed') : 'read';

  return (
    <div className="subject">
      <header className="subject-top">
        <button className="subject-back" onClick={onHome} aria-label="홈으로"><ArrowLeft size={18} aria-hidden /></button>
        <h1 className="subject-name">{snap.subject.name}</h1>
      </header>

      <div className={`subject-grid mode-${mode}`}>
        <aside className="col col-1 col-scroll">
          <Toc
            tree={tree}
            mastery={mastery}
            selectedId={selectedId}
            openIds={openIds}
            onSelect={select}
            footer={
              <Button variant={waiting || !tree.length ? 'primary' : 'default'} className="toc-magic" onClick={() => setHub(true)}
                title="자료 보관함 · 뼈대 생성 · 설명 보충">
                🪄 마술봉{waiting > 0 && <span className="toc-badge" aria-label={`반영 대기 ${waiting}건`}>{waiting}</span>}
              </Button>
            }
          />
        </aside>

        {/* 문제 패널은 오픈북·시험지 전환 때 다시 만들어지지 않게 늘 같은 자리(aside)에 두고, 시험지면 2열을 숨긴다 */}
        <main className="col col-2 col-scroll" hidden={mode === 'quiz-closed'}>
          {tree.length === 0 ? (
            <div className="read-empty">
              <h2>아직 공부할 내용이 없어요</h2>
              <p className="muted">🪄 마술봉 → 📦 자료 보관함에 강의노트를 넣고 → 🦴 뼈대 생성으로 목차·설명·개념을 한 번에 만들어요.</p>
              <Button variant="primary" onClick={() => setHub(true)}>🪄 마술봉 열기</Button>
            </div>
          ) : (
            <Reading snap={snap} units={readUnits} title={readScope?.label ?? snap.subject.name} mastery={mastery} urls={urls}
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
              <Postits key={activeUnit?.id ?? 'none'} snap={snap} unit={activeUnit} urls={urls} />
            </>
          )}
        </aside>
      </div>

      {ai && (
        <AiModal snap={snap} task={ai.task} initialQuizMode={ai.quizMode}
          scopeId={ai.scopeId !== undefined ? ai.scopeId : selectedId}
          scopeLabel={(ai.scopeId !== undefined ? (ai.scopeId ? findNode(tree, ai.scopeId)?.label : null) : selected?.label) ?? '과목 전체'}
          onClose={() => setAi(null)}
          onOpenVault={(date) => { setAi(null); setVault(date ?? true); }} />
      )}
      {hub && (
        <MagicHub snap={snap} waiting={waiting}
          onPick={(c) => { setHub(false); if (c === 'vault') setVault(true); else setAi({ task: c }); }}
          onClose={() => setHub(false)} />
      )}
      {vault && <VaultModal snap={snap} focusDate={typeof vault === 'string' ? vault : undefined} onClose={() => setVault(null)} />}
    </div>
  );
}
