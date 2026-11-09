import { useRef, useState } from 'react';
import type { QuizWorkspaceProps } from '../../app/contracts';
import { buildTree, latestResults, unitsInScope } from '../../core';
import { useAssetUrls, useData, useRefreshSubject, useSubjectSnapshot } from '../../data/DataProvider';
import type { PromptInput, Quiz, QuizFormat, QuizUserState, SubjectSnapshot } from '../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../types/schema';
import { Button, Markdown, Modal, useToast } from '../../ui';
import { AIRoundTrip } from '../ai-roundtrip';
import { EXAM_TYPE_LABEL, currentExam } from './exam';
import './quiz.css';

function QuizCard({ quiz, lastResult, userState }: {
  quiz: Quiz; lastResult: boolean | undefined; userState?: QuizUserState;
}) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const assets = useAssetUrls(quiz.subjectId);
  const [picked, setPicked] = useState<number | null>(null);
  const [answer, setAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [grade, setGrade] = useState<boolean | null>(null);
  const [memo, setMemo] = useState(userState?.feedbackMemo ?? '');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const lock = useRef(false);
  const showFeedback = revealed || grade !== null;
  const resolveAsset = (key: string) => assets.get(key);

  async function mutate(action: () => Promise<unknown>, success: () => void = () => {}) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await action();
      success();
      await refresh(quiz.subjectId);
    } catch {
      toast('저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.', 'error');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function submit(isCorrect: boolean) {
    if (grade !== null) return;
    void mutate(() => port.addAttempt({ quizId: quiz.id, selectedChoice: picked, isCorrect, contentHash: quiz.contentHash }), () => setGrade(isCorrect));
  }

  return (
    <article className="quiz-card" aria-label={`${QUIZ_FORMAT_LABEL[quiz.format]} 문제`} aria-busy={busy}>
      <header className="quiz-meta">
        <span>{QUIZ_FORMAT_LABEL[quiz.format]} · {quiz.source === 'ai' ? 'AI' : `기출 ${quiz.pastExamLabel ?? ''}`}</span>
        <span className={`quiz-result ${lastResult === undefined ? '' : lastResult ? 'correct' : 'wrong'}`}>
          {lastResult === undefined ? '미풀이' : lastResult ? '최근 정답' : '최근 오답'}
        </span>
        <Button size="small" aria-pressed={userState?.bookmarked ?? false} aria-label="별표" disabled={busy}
          onClick={() => void mutate(() => port.saveQuizUserState({ quizId: quiz.id, bookmarked: !userState?.bookmarked }))}>
          {userState?.bookmarked ? '★' : '☆'}
        </Button>
      </header>
      {quiz.assetKey && <Markdown markdown={`![문제 그림](fig:${quiz.assetKey})`} resolveAsset={resolveAsset} />}
      <Markdown markdown={quiz.question} resolveAsset={resolveAsset} />
      {quiz.format === 'short' ? (
        <div className="quiz-stack">
          <label>내 답안<input value={answer} disabled={showFeedback || busy} onChange={(e) => setAnswer(e.target.value)} /></label>
          {!showFeedback && <Button onClick={() => setRevealed(true)}>정답 보기</Button>}
          {showFeedback && <>
            <p>정답 예시: {quiz.acceptedAnswers?.join(', ') || '아래 해설을 확인해 주세요.'}</p>
            {grade === null && <div className="quiz-actions" role="group" aria-label="자기 채점">
              <Button disabled={busy} onClick={() => submit(true)}>맞았어요</Button>
              <Button disabled={busy} onClick={() => submit(false)}>틀렸어요</Button>
            </div>}
          </>}
        </div>
      ) : (
        <>
          <ol className="quiz-choices" aria-label="선지">
            {quiz.choices.map((choice, i) => (
              <li key={i}>
                <button type="button" aria-pressed={picked === i} disabled={showFeedback || busy}
                  className={showFeedback ? i === quiz.answerIndex ? 'correct' : i === picked ? 'wrong' : '' : picked === i ? 'picked' : ''}
                  onClick={() => setPicked(i)}>
                  <span>{i + 1}. {choice.text}</span>
                  {showFeedback && i === quiz.answerIndex && <strong>정답</strong>}
                  {showFeedback && i === picked && <span>내 선택</span>}
                </button>
                {showFeedback && choice.explanation && <div className="quiz-expl"><Markdown markdown={choice.explanation} resolveAsset={resolveAsset} /></div>}
              </li>
            ))}
          </ol>
          {!showFeedback && <Button variant="primary" disabled={picked === null || busy} onClick={() => submit(picked === quiz.answerIndex)}>제출하고 채점</Button>}
        </>
      )}
      {showFeedback && <section className="quiz-feedback" aria-label="해설과 내 메모">
        <p role="status">{grade === null ? '정답과 비교한 뒤 자기 채점을 해 주세요.' : grade ? '정답입니다. 시도를 저장했습니다.' : '오답입니다. 해설을 확인해 보세요.'}</p>
        {quiz.explanation && <Markdown markdown={quiz.explanation} resolveAsset={resolveAsset} />}
        <label>내 오답 메모<textarea rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} /></label>
        <Button size="small" disabled={busy || memo === (userState?.feedbackMemo ?? '')}
          onClick={() => void mutate(() => port.saveQuizUserState({ quizId: quiz.id, feedbackMemo: memo }), () => toast('메모를 저장했습니다.'))}>메모 저장</Button>
        {grade !== null && <Button disabled={busy} onClick={() => { setPicked(null); setAnswer(''); setRevealed(false); setGrade(null); }}>다시 풀기</Button>}
      </section>}
      <footer className="quiz-actions">
        {!deleting ? <Button size="small" variant="ghost" onClick={() => setDeleting(true)}>문제 삭제</Button> : <>
          <span>문제를 숨깁니다. 풀이 기록은 보존됩니다.</span>
          <Button size="small" variant="danger" disabled={busy} onClick={() => void mutate(() => port.retireQuiz(quiz.id))}>삭제 확인</Button>
          <Button size="small" disabled={busy} onClick={() => setDeleting(false)}>취소</Button>
        </>}
      </footer>
    </article>
  );
}

function GenerationDialog({ snap, selectedNodeId, onClose }: { snap: SubjectSnapshot; selectedNodeId: string | null; onClose: () => void }) {
  const [scopeId, setScopeId] = useState(selectedNodeId ?? '');
  const [format, setFormat] = useState<QuizFormat>('mc5');
  const [confirm, setConfirm] = useState(false);
  const units = unitsInScope(buildTree(snap.nodes), scopeId ? [scopeId] : undefined);
  const ids = new Set(units.map((u) => u.id));
  const existing = snap.quizzes.filter((q) => !q.retired && (ids.has(q.nodeId) || q.coveredNodeIds.some((id) => ids.has(id))));
  const emptyIds = units.filter((u) => !existing.some((q) => q.nodeId === u.id || q.coveredNodeIds.includes(u.id))).map((u) => u.id);
  const input: PromptInput = { subjectId: snap.subject.id, action: 'APPEND_QUIZZES', scopeNodeIds: units.map((u) => u.id), quizFormat: format, quizMode: 'all' };
  return <Modal open title="문제 생성" onClose={onClose} actions={<Button onClick={onClose}>닫기</Button>}>
    {!confirm ? <div className="quiz-stack">
      <label>1. 생성 범위<select value={scopeId} onChange={(e) => setScopeId(e.target.value)}>
        <option value="">과목 전체</option>
        {snap.nodes.map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}
      </select></label>
      <label>2. 문제 형식<select value={format} onChange={(e) => setFormat(e.target.value as QuizFormat)}>
        {(Object.keys(QUIZ_FORMAT_LABEL) as QuizFormat[]).map((key) => <option key={key} value={key}>{QUIZ_FORMAT_LABEL[key]}</option>)}
      </select></label>
      <p>{units.length}개 항목을 선택했습니다.</p>
      {!units.length && <p>먼저 학습 탭에서 목차와 개념을 만들어 주세요.</p>}
      <Button variant="primary" disabled={!units.length} onClick={() => setConfirm(true)}>다음</Button>
    </div> : <div className="quiz-stack">
      <p>{scopeId ? snap.nodes.find((n) => n.id === scopeId)?.label : '과목 전체'} · {QUIZ_FORMAT_LABEL[format]} · {units.length}개 항목</p>
      <p>{existing.length ? `이 범위에 문제가 ${existing.length}개 있습니다. 생성할 범위를 골라 주세요.` : '프롬프트를 복사해 내 AI에 붙여넣으세요.'}</p>
      <AIRoundTrip input={input} label={existing.length ? '전체 범위 추가 생성(중복 제외)' : '프롬프트 복사'} variant="primary" />
      {existing.length > 0 && <>
        <AIRoundTrip input={{ ...input, scopeNodeIds: emptyIds, quizMode: 'empty-only' }} label="비어있는 항목만 생성" disabled={!emptyIds.length} />
        <p>비어있는 항목 {emptyIds.length}개</p>
      </>}
    </div>}
  </Modal>;
}

export function QuizWorkspace({ subjectId, selectedNodeId, conceptSlot }: QuizWorkspaceProps) {
  const { data: snap, isError } = useSubjectSnapshot(subjectId);
  const [layout, setLayout] = useState<'open-book' | 'closed-book' | null>(null);
  const [source, setSource] = useState('all');
  const [wrongOnly, setWrongOnly] = useState(false);
  const [starOnly, setStarOnly] = useState(false);
  const [scratchOpen, setScratchOpen] = useState(false);
  const [scratch, setScratch] = useState('');
  const [generation, setGeneration] = useState(false);
  if (!snap) return <p role="status">{isError ? '문제를 불러오지 못했습니다. 새로고침해 주세요.' : '문제를 불러오는 중입니다.'}</p>;
  const unitIds = new Set(unitsInScope(buildTree(snap.nodes), selectedNodeId ? [selectedNodeId] : undefined).map((u) => u.id));
  const scoped = snap.quizzes.filter((q) => !q.retired && (unitIds.has(q.nodeId) || q.coveredNodeIds.some((id) => unitIds.has(id))));
  const results = latestResults(snap.attempts);
  const states = new Map(snap.quizStates.map((state) => [state.quizId, state]));
  const quizzes = scoped.filter((q) => (source === 'all' || q.source === source) && (!wrongOnly || results.get(q.id) === false) && (!starOnly || states.get(q.id)?.bookmarked));
  const exam = currentExam(snap.exams);
  const openBook = (layout ?? exam?.examType) === 'open-book';
  return <div className="quiz-workspace">
    <header className="quiz-toolbar">
      <div><h1>문제 풀기</h1><p>{selectedNodeId ? snap.nodes.find((n) => n.id === selectedNodeId)?.label : '과목 전체'} · {scoped.length}문제 · {exam ? `${exam.name}(${EXAM_TYPE_LABEL[exam.examType]}) 기준` : '등록된 시험 없음 · 시험지 보기'}{layout && ' · 직접 전환함'}</p></div>
      <div className="quiz-actions">
        <Button variant="primary" onClick={() => setGeneration(true)}>문제 생성</Button>
        <Button aria-pressed={openBook} onClick={() => setLayout(openBook ? 'closed-book' : 'open-book')}>{openBook ? '시험지로 전환' : '오픈북으로 전환'}</Button>
        <Button aria-expanded={scratchOpen} onClick={() => setScratchOpen(!scratchOpen)}>계산 연습장</Button>
      </div>
    </header>
    {scratchOpen && <label className="quiz-scratch">계산 연습장 · 저장되지 않아요<textarea rows={5} value={scratch} onChange={(e) => setScratch(e.target.value)} /></label>}
    <div className={openBook ? 'quiz-openbook' : 'quiz-exam'}>
      {openBook && <section className="quiz-concepts" aria-label="참고 개념">{conceptSlot}</section>}
      <section className="quiz-list" aria-label="문제 목록">
        <div className="quiz-filters">
          <label>출처<select value={source} onChange={(e) => setSource(e.target.value)}><option value="all">전체</option><option value="past-exam">기출</option><option value="ai">AI</option></select></label>
          <Button aria-pressed={wrongOnly} onClick={() => setWrongOnly(!wrongOnly)}>오답만</Button>
          <Button aria-pressed={starOnly} onClick={() => setStarOnly(!starOnly)}>별표만</Button>
          <span role="status">{quizzes.length}문제</span>
        </div>
        {quizzes.length === 0 && <p>{scoped.length ? '필터에 맞는 문제가 없습니다.' : '이 범위에 문제가 없습니다. 문제 생성으로 시작해 보세요.'}</p>}
        {quizzes.map((q) => <QuizCard key={`${q.id}:${q.contentHash}`} quiz={q} lastResult={results.get(q.id)} userState={states.get(q.id)} />)}
      </section>
    </div>
    {generation && <GenerationDialog snap={snap} selectedNodeId={selectedNodeId} onClose={() => setGeneration(false)} />}
  </div>;
}
