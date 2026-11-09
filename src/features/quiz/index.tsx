/**
 * 문제 탭.
 * [L0 임시 구현] 풀고 기록하는 최소 흐름만. C4가 생성 모달·레이아웃 전환·해설·필터·메모를 완성한다.
 */
import { useMemo, useState } from 'react';
import type { QuizWorkspaceProps } from '../../app/contracts';
import { buildTree, latestResults, unitsInScope } from '../../core';
import { useData, useRefreshSubject, useSubjectSnapshot } from '../../data/DataProvider';
import type { Quiz } from '../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../types/schema';
import { Button, Markdown } from '../../ui';
import { AIRoundTrip } from '../ai-roundtrip';
import './quiz.css';

function QuizCard({ quiz, lastResult }: { quiz: Quiz; lastResult: boolean | undefined }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const [picked, setPicked] = useState<number | null>(null);
  const [selfGrade, setSelfGrade] = useState(false);
  const graded = picked !== null || selfGrade;

  async function submit(choice: number | null, isCorrect: boolean) {
    await port.addAttempt({ quizId: quiz.id, selectedChoice: choice, isCorrect, contentHash: quiz.contentHash });
    await refresh(quiz.subjectId);
  }

  return (
    <article className="quiz-card">
      <header className="quiz-meta">
        <span>{QUIZ_FORMAT_LABEL[quiz.format]}</span>
        {quiz.pastExamLabel && <span>기출 · {quiz.pastExamLabel}</span>}
        {lastResult !== undefined && <span>{lastResult ? '지난번 정답' : '지난번 오답'}</span>}
      </header>
      <Markdown markdown={quiz.question} />
      {quiz.format === 'short' ? (
        !selfGrade ? (
          <Button onClick={() => setSelfGrade(true)}>정답 보기</Button>
        ) : (
          <div>
            <p>정답: {quiz.acceptedAnswers?.join(', ')}</p>
            <Button onClick={() => submit(null, true)}>맞았어요</Button> <Button onClick={() => submit(null, false)}>틀렸어요</Button>
          </div>
        )
      ) : (
        <ol className="quiz-choices">
          {quiz.choices.map((c, i) => (
            <li key={i}>
              <button
                className={graded ? (i === quiz.answerIndex ? 'correct' : i === picked ? 'wrong' : '') : ''}
                disabled={graded}
                onClick={() => {
                  setPicked(i);
                  void submit(i, i === quiz.answerIndex);
                }}
              >
                {c.text}
              </button>
              {graded && c.explanation && <p className="quiz-expl">{c.explanation}</p>}
            </li>
          ))}
        </ol>
      )}
      {graded && quiz.explanation && <p className="quiz-expl">{quiz.explanation}</p>}
    </article>
  );
}

export function QuizWorkspace({ subjectId, selectedNodeId, conceptSlot }: QuizWorkspaceProps) {
  const { data: snap } = useSubjectSnapshot(subjectId);
  const tree = useMemo(() => buildTree(snap?.nodes ?? []), [snap]);
  if (!snap) return null;

  const scope = selectedNodeId ? [selectedNodeId] : undefined;
  const unitIds = new Set(unitsInScope(tree, scope).map((u) => u.id));
  const quizzes = snap.quizzes.filter((q) => !q.retired && (unitIds.has(q.nodeId) || q.coveredNodeIds.some((id) => unitIds.has(id))));
  const results = latestResults(snap.attempts);
  const openBook = snap.exams[0]?.examType === 'open-book';

  const list = (
    <div className="quiz-list">
      <div className="quiz-toolbar">
        <AIRoundTrip input={{ subjectId, action: 'APPEND_QUIZZES', scopeNodeIds: scope, quizFormat: 'mc5', quizMode: 'all' }} label="5지선다 만들기" />
        <AIRoundTrip input={{ subjectId, action: 'APPEND_QUIZZES', scopeNodeIds: scope, quizFormat: 'ox', quizMode: 'all' }} label="OX 만들기" />
      </div>
      {quizzes.length === 0 && <p className="muted">이 범위에 문제가 없습니다.</p>}
      {quizzes.map((q) => (
        <QuizCard key={q.id} quiz={q} lastResult={results.get(q.id)} />
      ))}
    </div>
  );

  return openBook ? (
    <div className="quiz-openbook">
      <div className="col-main">{conceptSlot}</div>
      <aside className="col-side">{list}</aside>
    </div>
  ) : (
    <div className="col-main">{list}</div>
  );
}
