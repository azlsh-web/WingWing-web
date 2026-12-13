/**
 * 모의고사 창 — 시험 범위에서 뽑은 OX 문제를 힌트 · 해설 없이 끝까지 풀고, 낸 뒤에 한꺼번에 채점한다.
 * 시작 → 풀기 → 결과 순서다 (뽑기 · 채점 규칙은 mockExam.ts).
 * 푸는 동안에는 개념 이름과 해설을 보여 주지 않는다. 결과만 부르는 쪽에 넘기고, 저장도 부르는 쪽이 한다.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { BookOpen, X } from 'lucide-react';
import { Button, Markdown, Modal } from '../../../../ui';
import {
  MOCK_SECONDS_PER_QUESTION, clock, defaultMockScope, gradeMockExam, mockPool, mockSeconds, mockSizeOptions, pickMockExam,
  type MockAnswer, type MockConcept, type MockItem, type MockQuestion, type MockResult, type MockScope,
} from './mockExam';
import type { MockRecord } from './mockExamLog';
import './MockExam.css';

type Step = 'start' | 'exam' | 'result';
/** 푸는 중에 한 번 더 묻는 일: 안 푼 문제를 두고 제출 · 풀다가 닫기 */
export type MockConfirm = 'submit' | 'close' | null;

/** 시작할 때 정해 두는 이번 시험 */
interface Exam {
  questions: readonly MockQuestion[];
  scope: MockScope;
  /** 시작할 때의 지난 기록 · 어림 점수 — 제출 뒤 부르는 쪽이 값을 바꿔도 결과의 견줌이 달라지지 않게 */
  previous?: MockRecord;
  estimate?: number;
}

/** 처음 골라 두는 문제 수 */
const DEFAULT_SIZE = 20;
/** 남은 시간이 이 아래면 눈에 띄게 한다 (초) */
const LOW_SECONDS = 60;
/** 어림과 실제가 이만큼 안에서 다르면 비슷하다고 한다 (%p) */
const CLOSE_POINTS = 5;
const NO_ANSWER: MockAnswer = { choice: null, unsure: false };

const percent = (ratio: number) => Math.round(ratio * 100);
const mark = (choice: boolean) => (choice ? 'O' : 'X');

/** 어림 점수와 실제 점수(둘 다 %)를 견준 말 */
function compared(actual: number, estimated: number): string {
  const gap = actual - estimated;
  if (Math.abs(gap) <= CLOSE_POINTS) return '실제와 비슷해요.';
  return gap > 0 ? '실제가 더 높아요.' : '실제가 더 낮아요.';
}

/** 풀기 화면의 내용 — 지금 문제, 답 고르기, 문제 번호, 제출. 상태와 글쇠는 MockExam이 맡는다 */
export function MockExamPaper({ questions, index, answers, left, confirm, confirmRef, onChoose, onToggleUnsure, onGo, onAskSubmit, onSubmit, onKeepGoing, onClose }: {
  questions: readonly MockQuestion[];
  index: number;
  answers: ReadonlyMap<string, MockAnswer>;
  /** 남은 시간 (초) */
  left: number;
  confirm: MockConfirm;
  confirmRef?: RefObject<HTMLDivElement | null>;
  onChoose: (choice: boolean) => void;
  onToggleUnsure: () => void;
  onGo: (index: number) => void;
  /** 제출 누르기 (안 푼 문제가 있으면 부르는 쪽이 한 번 더 묻는다) */
  onAskSubmit: () => void;
  onSubmit: () => void;
  onKeepGoing: () => void;
  onClose: () => void;
}) {
  const confirmTextId = useId();
  const current = questions[index];
  if (!current) return null;
  const mine = answers.get(current.id) ?? NO_ANSWER;
  const answered = questions.filter((question) => (answers.get(question.id)?.choice ?? null) !== null).length;
  const unanswered = questions.length - answered;
  const low = left <= LOW_SECONDS;

  return <>
    <div className="mm-mock-bar">
      <p className="mm-mock-progress">
        <span aria-hidden>{index + 1}/{questions.length}</span>
        <span className="sr-only">{questions.length}문제 중 {index + 1}번째</span>
      </p>
      <p className={low ? 'mm-mock-timer is-low' : 'mm-mock-timer'}>
        <span className="mm-mock-timer-label" aria-hidden>남은 시간</span>
        <span role="timer" aria-label="남은 시간">{clock(left)}</span>
      </p>
    </div>
    <p className="sr-only" aria-live="polite">{low ? '남은 시간이 1분 아래로 내려갔어요.' : ''}</p>
    {/* 개념 이름은 답을 알려 줄 수 있어 문제만 보여 준다 */}
    <p className="mm-mock-prompt" aria-live="polite" aria-atomic="true"><Markdown inline markdown={current.prompt} /></p>
    <div className="mm-mock-choices" role="group" aria-label="답 고르기">
      <button type="button" className="mm-mock-choice" aria-pressed={mine.choice === true} onClick={() => onChoose(true)}>O</button>
      <button type="button" className="mm-mock-choice" aria-pressed={mine.choice === false} onClick={() => onChoose(false)}>X</button>
    </div>
    {/* 처음 · 끝 문제에서도 버튼을 끄지 않는다 (누르던 버튼이 꺼지면 글쇠 자리를 잃는다) */}
    <div className="mm-mock-nav">
      <Button aria-disabled={index <= 0} onClick={() => onGo(index - 1)}>이전</Button>
      <button type="button" className="mm-mock-unsure" aria-pressed={mine.unsure} onClick={onToggleUnsure}>자신 없어요</button>
      <Button aria-disabled={index >= questions.length - 1} onClick={() => onGo(index + 1)}>다음</Button>
    </div>
    <nav className="mm-mock-palette" aria-label="문제 번호">
      <ol>{questions.map((question, at) => {
        const answer = answers.get(question.id) ?? NO_ANSWER;
        const done = answer.choice !== null;
        return <li key={question.id}>
          <button type="button" className={`mm-mock-dot${done ? ' is-done' : ''}${done && answer.unsure ? ' is-unsure' : ''}`}
            aria-label={`${at + 1}번 문제, ${done ? '답함' : '안 품'}`} aria-current={at === index ? 'true' : undefined} onClick={() => onGo(at)}>{at + 1}</button>
        </li>;
      })}</ol>
    </nav>
    {confirm ? <div ref={confirmRef} tabIndex={-1} className="mm-mock-confirm" role="group" aria-labelledby={confirmTextId}>
      <p id={confirmTextId}>{confirm === 'close' ? '지금 닫으면 이번 모의고사는 기록되지 않아요.'
        : unanswered > 0 ? `안 푼 문제가 ${unanswered}개 있어요. 그래도 제출할까요?`
        : '문제를 모두 풀었어요. 제출할까요?'}</p>
      <div className="mm-mock-confirm-actions">
        <Button onClick={onKeepGoing}>계속 풀기</Button>
        {confirm === 'close' ? <Button variant="danger" onClick={onClose}>닫기</Button> : <Button variant="primary" onClick={onSubmit}>제출</Button>}
      </div>
    </div> : <div className="mm-mock-actions">
      <p className="mm-mock-count">
        <span aria-hidden>답한 문제 {answered}/{questions.length}</span>
        <span className="sr-only">{questions.length}문제 중 {answered}문제에 답했어요</span>
      </p>
      <Button variant="primary" onClick={onAskSubmit}>제출</Button>
    </div>}
  </>;
}

/** 결과에서 틀리거나 안 푼 문제 하나 */
function MissedItem({ item, number, onOpenBoard }: { item: MockItem; number: number; onOpenBoard?: (nodeId: string) => void }) {
  const { question, choice, unsure } = item;
  return <li className="mm-mock-item">
    <p className="mm-mock-item-prompt"><span className="mm-mock-item-no">{number}번</span><Markdown inline markdown={question.prompt} /></p>
    <p className="mm-mock-item-answers">
      <span className="mm-mock-item-mine">내 답 {choice === null ? '안 품' : mark(choice)}</span>
      {choice !== null && <span className={unsure ? 'mm-mock-item-tag' : 'mm-mock-item-tag is-sure'}>{unsure ? '자신 없음' : '확신'}</span>}
      <span className="mm-mock-item-key">정답 {mark(question.answer)}</span>
    </p>
    <p className="mm-mock-item-why"><Markdown inline markdown={question.explanation} /></p>
    <div className="mm-mock-item-foot">
      <span className="mm-mock-item-concept"><span className="mm-mock-chapter">{question.chapterNumber}장</span>{question.conceptTitle}</span>
      {onOpenBoard && <Button className="mm-mock-board" aria-label={`${question.conceptTitle} 게시판 열기`} onClick={() => onOpenBoard(question.nodeId)}>
        <BookOpen size={15} aria-hidden />게시판 열기
      </Button>}
    </div>
  </li>;
}

/** 결과 화면의 내용 — 점수, 어림 · 지난번과 견줌, 장별 점수, 틀리거나 안 푼 문제 */
export function MockExamResult({ result, estimate, previous, timedOut = false, onOpenBoard, readableNodeIds, onClose }: {
  result: MockResult;
  /** 시작할 때의 어림 점수 0~1 */
  estimate?: number;
  /** 이번 시험 바로 앞의 기록 */
  previous?: MockRecord;
  /** 시간이 다 돼서 제출됐다 */
  timedOut?: boolean;
  onOpenBoard?: (nodeId: string) => void;
  readableNodeIds?: ReadonlySet<string>;
  onClose: () => void;
}) {
  const scorePercent = percent(result.score);
  const missed = result.items.map((item, at) => ({ item, number: at + 1 })).filter(({ item }) => !item.correct);
  return <>
    {timedOut && <p className="mm-mock-note">시간이 다 돼서 자동으로 제출했어요.</p>}
    <p className="mm-mock-score">
      <span aria-hidden><strong>{result.right}/{result.total}</strong> · {scorePercent}%</span>
      <span className="sr-only">{result.total}문제 중 {result.right}문제 정답, {scorePercent}퍼센트</span>
    </p>
    <p className="mm-mock-tally">맞음 {result.right} · 틀림 {result.wrong} · 안 품 {result.skipped}</p>
    {estimate !== undefined && Number.isFinite(estimate) && <p className="mm-mock-line">
      시험 준비도 어림은 {percent(estimate)}%였어요. {compared(scorePercent, percent(estimate))}
    </p>}
    {previous && previous.total > 0 && <p className="mm-mock-line">
      지난번 {percent(previous.right / previous.total)}% → 이번 {scorePercent}%
    </p>}
    <ul className="mm-mock-chapters">{result.byChapter.map((chapter) => {
      const value = chapter.total > 0 ? percent(chapter.right / chapter.total) : 0;
      return <li key={chapter.chapterNumber} className="mm-mock-chapter-row">
        <span className="mm-mock-chapter-name">{chapter.chapterNumber}장</span>
        <span className="mm-mock-chapter-value">{chapter.right}/{chapter.total}</span>
        <div className="mm-mock-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}
          aria-valuetext={`${chapter.total}문제 중 ${chapter.right}문제 정답`} aria-label={`${chapter.chapterNumber}장 정답률`}>
          <span className="mm-mock-meter-fill" style={{ width: `${value}%` }} />
        </div>
      </li>;
    })}</ul>
    {result.sure > 0 && result.unsure > 0 && <p className="mm-mock-line">
      확신한 답 {result.sure}개 중 {result.sureRight}개 정답 · 자신 없던 답 {result.unsure}개 중 {result.unsureRight}개 정답
    </p>}
    {missed.length > 0 ? <>
      <h3 className="mm-mock-heading">틀리거나 안 푼 문제</h3>
      <ol className="mm-mock-review">{missed.map(({ item, number }) => <MissedItem key={item.question.id} item={item} number={number}
        onOpenBoard={readableNodeIds?.has(item.question.nodeId) ? onOpenBoard : undefined} />)}</ol>
    </> : <p className="mm-mock-line">{result.total > 0 ? '모든 문제를 맞혔어요.' : '채점할 문제가 없어요.'}</p>}
    <div className="mm-mock-actions">
      <Button variant="primary" onClick={onClose}>닫기</Button>
    </div>
  </>;
}

export function MockExam({ concepts, estimate, history, onFinish, onOpenBoard, readableNodeIds, onClose, random }: {
  concepts: readonly MockConcept[];
  /** 범위별 어림 점수 0~1 (결과에서 실제 점수와 나란히 보여 준다. 고른 범위의 값이 없으면 숨긴다) */
  estimate?: Partial<Record<MockScope, number>>;
  /** 지난 모의고사 기록 (오래된 것부터). 시작 화면과 결과에서 지난번과 견준다 */
  history?: readonly MockRecord[];
  /** 제출했을 때 한 번 부른다. 저장은 부르는 쪽 몫 */
  onFinish: (result: MockResult, scope: MockScope) => void;
  /** 결과 화면에서 틀린 개념의 게시판 열기 (readableNodeIds에 든 개념에만 버튼을 둔다) */
  onOpenBoard?: (nodeId: string) => void;
  readableNodeIds?: ReadonlySet<string>;
  onClose: () => void;
  /** 테스트용: 정해진 순서로 뽑기 (없으면 Math.random) */
  random?: () => number;
}) {
  const [step, setStep] = useState<Step>('start');
  const [sizeChoice, setSizeChoice] = useState(DEFAULT_SIZE);
  const [scopeChoice, setScopeChoice] = useState<MockScope>(() => defaultMockScope(concepts));
  const [exam, setExam] = useState<Exam | null>(null);
  const [answers, setAnswers] = useState<ReadonlyMap<string, MockAnswer>>(() => new Map());
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(0);
  const [confirm, setConfirm] = useState<MockConfirm>(null);
  const [result, setResult] = useState<MockResult | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const stepRef = useRef<HTMLElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  // 시간이 다 되는 순간과 제출 누르기가 겹쳐도 한 번만 낸다
  const finished = useRef(false);
  const sizeLabelId = useId();
  const scopeLabelId = useId();
  const sizeName = useId();
  const scopeName = useId();

  // 시작 화면: 범위마다 낼 수 있는 개념 수와 그에 맞는 문제 수 선택지
  const metCount = mockPool(concepts, 'met').length;
  const allCount = mockPool(concepts, 'all').length;
  const scope: MockScope = scopeChoice === 'met' && metCount === 0 ? 'all' : scopeChoice;
  const options = mockSizeOptions(scope === 'met' ? metCount : allCount);
  const usable = options.filter((option) => !option.disabled);
  // 고른 크기를 이 범위에서 못 내면 낼 수 있는 가장 큰 크기로 내린다
  const option = usable.find((other) => other.size === sizeChoice) ?? usable.at(-1);
  const last = history?.at(-1);

  const questions = exam?.questions ?? [];
  const current = questions[index];

  // 단계가 바뀌면 그 단계 맨 위로 간다
  useEffect(() => { stepRef.current?.focus(); }, [step]);
  // 되묻는 줄이 뜨면 그리로 간다. Esc로 떴을 때는 창이 다시 열린 다음이어야 해서 한 박자 늦춘다
  useEffect(() => {
    if (!confirm) return;
    const timer = window.setTimeout(() => confirmRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [confirm]);

  const start = () => {
    if (!option) return;
    const picked = pickMockExam(concepts, option.count, scope, random ?? Math.random);
    if (!picked.length) return;
    finished.current = false;
    setExam({ questions: picked, scope, previous: last, estimate: estimate?.[scope] });
    setAnswers(new Map());
    setIndex(0);
    setLeft(mockSeconds(picked.length));
    setConfirm(null);
    setStep('exam');
  };

  const submit = (auto: boolean) => {
    if (!exam || finished.current) return;
    finished.current = true;
    const graded = gradeMockExam(exam.questions, answers);
    onFinish(graded, exam.scope);
    setResult(graded);
    setTimedOut(auto);
    setConfirm(null);
    setStep('result');
  };
  // 시계는 가장 최근의 답으로 제출해야 한다
  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; });

  // 남은 시간은 끝나는 시각에서 거꾸로 센다 (화면을 꺼 뒀다 돌아와도 시험 시간은 그대로 흐른다)
  const seconds = mockSeconds(questions.length);
  useEffect(() => {
    if (step !== 'exam') return;
    const endAt = Date.now() + seconds * 1000;
    const timer = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setLeft(next);
      if (next <= 0) submitRef.current(true);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, seconds]);

  const choose = (choice: boolean) => {
    if (!current) return;
    setAnswers((prev) => new Map(prev).set(current.id, { choice, unsure: prev.get(current.id)?.unsure ?? false }));
  };
  const toggleUnsure = () => {
    if (!current) return;
    setAnswers((prev) => {
      const before = prev.get(current.id) ?? NO_ANSWER;
      return new Map(prev).set(current.id, { choice: before.choice, unsure: !before.unsure });
    });
  };
  const go = (to: number) => setIndex(Math.max(0, Math.min(questions.length - 1, to)));
  const askSubmit = () => {
    if (questions.some((question) => (answers.get(question.id)?.choice ?? null) === null)) setConfirm('submit');
    else submit(false);
  };
  const keepGoing = () => {
    setConfirm(null);
    stepRef.current?.focus();
  };
  // 푸는 중에는 바로 닫지 않고 한 번 묻는다 (닫기 버튼 · Esc · 창 바깥 누르기 모두)
  const requestClose = () => {
    if (step === 'exam') setConfirm('close');
    else onClose();
  };

  const onExamKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') {
      // 창이 닫혔다 다시 열리지 않게 여기서 먼저 받는다
      event.preventDefault();
      setConfirm('close');
      return;
    }
    // 되묻는 줄에서는 답 고르는 글쇠를 받지 않는다 (X를 눌러 답이 바뀌지 않게)
    if (event.target instanceof Node && confirmRef.current?.contains(event.target)) return;
    // 한글 자판이 켜져 있어도 O · X 자리 글쇠로 고를 수 있게 한다
    const letter = /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() : event.code === 'KeyO' ? 'o' : event.code === 'KeyX' ? 'x' : '';
    if (letter === 'o') choose(true);
    else if (letter === 'x') choose(false);
    else if (event.key === 'ArrowLeft') go(index - 1);
    else if (event.key === 'ArrowRight') go(index + 1);
    else return;
    event.preventDefault();
  };

  return <Modal open title="모의고사" onClose={requestClose} aside={
    <button type="button" className="mm-mock-close" aria-label="모의고사 닫기" title="닫기" onClick={requestClose}><X size={18} aria-hidden /></button>
  }>
    <div className="mm-mock">
      {step === 'start' && <section ref={stepRef} tabIndex={-1} className="mm-mock-step" aria-label="시작">
        {option ? <>
          <p className="mm-mock-rules">힌트와 해설 없이 끝까지 풀고, 다 풀면 한꺼번에 채점해요. 만난 개념에서 고른 답은 기억 단계와 오답 노트에 남아요.</p>
          <p className="mm-mock-rules">자신 없는 답에는 ‘자신 없어요’를 눌러 두세요. 확신하고 틀린 답은 착각으로 표시돼요.</p>
          <div className="mm-mock-group" role="radiogroup" aria-labelledby={sizeLabelId}>
            <p id={sizeLabelId} className="mm-mock-group-label">문제 수</p>
            <div className="mm-mock-options">{options.map((other) => <label key={other.size} className="mm-mock-option">
              <input type="radio" name={sizeName} value={other.size} checked={other.size === option.size} disabled={other.disabled} onChange={() => setSizeChoice(other.size)} />
              <span>{other.whole ? `${other.count}문제 (전부)` : `${other.count}문제`}</span>
            </label>)}</div>
          </div>
          <div className="mm-mock-group" role="radiogroup" aria-labelledby={scopeLabelId}>
            <p id={scopeLabelId} className="mm-mock-group-label">범위</p>
            <div className="mm-mock-options">
              <label className="mm-mock-option">
                <input type="radio" name={scopeName} value="met" checked={scope === 'met'} disabled={metCount === 0} onChange={() => setScopeChoice('met')} />
                <span>만난 개념만 ({metCount}개)</span>
              </label>
              <label className="mm-mock-option">
                <input type="radio" name={scopeName} value="all" checked={scope === 'all'} onChange={() => setScopeChoice('all')} />
                <span>시험 범위 전체 ({allCount}개)</span>
              </label>
            </div>
          </div>
          <p className="mm-mock-limit">제한 시간 {clock(mockSeconds(option.count))} · 문제당 {MOCK_SECONDS_PER_QUESTION}초</p>
          {last && last.total > 0 && <p className="mm-mock-last">지난번 {last.right}/{last.total} · {percent(last.right / last.total)}%</p>}
          <div className="mm-mock-actions">
            <Button variant="primary" onClick={start}>시작</Button>
          </div>
        </> : <>
          <p className="mm-mock-rules">낼 수 있는 문제가 아직 없어요.</p>
          <div className="mm-mock-actions">
            <Button variant="primary" onClick={onClose}>닫기</Button>
          </div>
        </>}
      </section>}

      {step === 'exam' && <section ref={stepRef} tabIndex={-1} className="mm-mock-step" aria-label="풀기" onKeyDown={onExamKey}>
        <MockExamPaper questions={questions} index={index} answers={answers} left={left} confirm={confirm} confirmRef={confirmRef}
          onChoose={choose} onToggleUnsure={toggleUnsure} onGo={go} onAskSubmit={askSubmit} onSubmit={() => submit(false)} onKeepGoing={keepGoing} onClose={onClose} />
      </section>}

      {step === 'result' && result && <section ref={stepRef} tabIndex={-1} className="mm-mock-step" aria-label="결과">
        <MockExamResult result={result} estimate={exam?.estimate} previous={exam?.previous} timedOut={timedOut}
          onOpenBoard={onOpenBoard} readableNodeIds={readableNodeIds} onClose={onClose} />
      </section>}
    </div>
  </Modal>;
}
