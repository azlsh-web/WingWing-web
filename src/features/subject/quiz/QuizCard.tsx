import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Search, Star } from 'lucide-react';
import { useData, usePatchSnapshot } from '../../../data/DataProvider';
import type { Id, Quiz, QuizAttempt, SolveResult, SubjectSnapshot } from '../../../types/schema';
import { Button, Markdown, useToast } from '../../../ui';
import { MediaList } from '../images';
import { submitOnShortcut } from '../submitShortcut';
import { ReportIcon } from './SolveIcons';
import { quizMarkKey } from '../notes/pen';
import './QuizPanel.css';

/** 🔍 (선지 칸 오른쪽·OX와 전체 해설은 해설 끝): 이 선지(문제)가 나온 개념으로 가서 비춘다. 해설은 정답이 공개된 뒤에만 보이니 미리 알려 주지 않는다.
 *  PC는 마우스를 올리면, 폰(hover 없음)은 늘 보인다 (QuizPanel.css) */
function LookButton({ blockId, onLook }: { blockId: Id | undefined; onLook?: (blockId: Id) => void }) {
  if (!blockId || !onLook) return null;
  return <button type="button" className="solve-look" aria-label="관련 개념 보기" title="관련 개념 보기" onClick={() => onLook(blockId)}><Search size={16} aria-hidden /></button>;
}

const symbols = { o: 'O', peek: '△', x: 'X' } as const;
/** 모든 유형 같은 규칙: 무엇을 고르든 고르는 순간 정답 칸이 배경색으로 꽉 차며 톡(is-hit).
 *  틀리게 고른 칸은 흔들리기만 한다(is-miss) — OX는 흔들린 뒤 작아지며 사라진다. 한 번 고르면 끝 */
function mark(answered: boolean, mine: boolean, right: boolean) {
  if (!answered) return '';
  return right ? 'is-hit' : mine ? 'is-miss' : '';
}
/** OX·단답 두 칸: 기다릴 땐 O 옅은 초록·X 옅은 빨강, 정답 칸은 제 색으로 꽉 찬다 */
const oxTone = (text: string) => (text.trim().toUpperCase() === 'X' ? 'ox-x' : 'ox-o');
export function QuizCard({ quiz, snap, urls, rows, result, showAll, asked, onLook, answer, revealed, onAnswer, onReveal, choose, questionRef, header, showMemo = true }: {
  quiz: Quiz;
  snap: SubjectSnapshot;
  urls: Map<string, string>;
  rows: QuizAttempt[];
  result?: SolveResult;
  showAll: boolean;
  asked?: Id;
  onLook?: (blockId: Id) => void;
  answer: string;
  revealed: boolean;
  onAnswer: (answer: string) => void;
  onReveal: () => void;
  choose: (index: number | null, correct: boolean) => void | Promise<void>;
  questionRef?: RefObject<HTMLDivElement | null>;
  header?: ReactNode;
  showMemo?: boolean;
}) {
  const picked = new Set(rows.flatMap((row) => row.selectedChoice === null ? [] : [row.selectedChoice]));
  const answered = rows.length > 0 && quiz.format !== 'short';
  return <article className="solve-card" key={quiz.id}>
    {header}
    {quiz.assetKey && <MediaList keys={[quiz.assetKey]} assets={snap.assets} urls={urls} />}
    <div className="solve-question" ref={questionRef} tabIndex={-1} data-mark-block={quizMarkKey(quiz.id, 'q')}><Markdown markdown={quiz.question} resolveAsset={(k) => urls.get(k)} /></div>
    {quiz.format === 'short' ? <div className={`solve-short ${rows.length ? (rows[0]!.isCorrect ? 'is-hit' : 'is-miss') : ''}`}>
      <input className="ui-input" aria-label="내 답" value={answer} disabled={rows.length > 0 || revealed} onChange={(e) => onAnswer(e.target.value)} />
      {!revealed && !rows.length && <Button onClick={onReveal}>답 비교하기</Button>}
      {(revealed || rows.length > 0) && <><p className="solve-short-answer">{quiz.acceptedAnswers?.join(', ') || '해설 참고'}</p>
        {/* 스스로 채점도 OX 문제와 같은 두 칸 — O를 누르면 맞힘(초록), X를 누르면 틀림(빨강) */}
        <ol className="solve-choices is-ox" aria-label="내 답이 맞았나요?">{[true, false].map((ok) => {
          const mine = rows.length > 0 && rows[0]!.isCorrect === ok;
          return <li key={String(ok)}><button className={`${ok ? 'ox-o' : 'ox-x'} ${mine ? 'is-hit' : ''}`} disabled={rows.length > 0} aria-pressed={mine} aria-label={ok ? '맞았어요' : '틀렸어요'} onClick={() => void choose(null, ok)}>{ok ? 'O' : 'X'}</button></li>;
        })}</ol></>}
    </div> : quiz.format === 'ox' ? <OxChoices quiz={quiz} picked={rows[0]?.selectedChoice ?? null} answered={rows.length > 0} onPick={(i) => void choose(i, i === quiz.answerIndex)} explain={(m, i) => <div data-mark-block={quizMarkKey(quiz.id, `x${i}`)}><Markdown markdown={m} resolveAsset={(k) => urls.get(k)} /></div>} review={(id) => <LookButton blockId={id ?? asked} onLook={onLook} />} />
    : <ol className="solve-choices">{quiz.choices.map((c, i) => {
      const right = i === quiz.answerIndex;
      const mine = picked.has(i);
      const wrong = mine && !right;
      // 🔍는 선지 칸 안 맨 오른쪽 (버튼 안에 버튼을 넣을 수 없어 칸 위에 겹쳐 올린다). 정답이 공개된 뒤에만
      const look = (showAll || wrong) && onLook ? c.reviewBlockId ?? asked : undefined;
      return <li key={i}><div className={`solve-choice ${look ? 'has-look' : ''}`}><button className={mark(answered, mine, right)} disabled={answered} aria-pressed={picked.has(i)} onClick={() => void choose(i, i === quiz.answerIndex)}><span className="solve-choice-no">{i + 1}</span><span data-mark-block={quizMarkKey(quiz.id, `c${i}`)}>{c.text}</span></button><LookButton blockId={look} onLook={onLook} /></div>{(showAll || wrong) && c.explanation && <div className="solve-explanation" data-mark-block={quizMarkKey(quiz.id, `x${i}`)}><Markdown markdown={c.explanation} resolveAsset={(k) => urls.get(k)} /></div>}</li>;
    })}</ol>}
    {/* 전체 해설이 정답 선지 해설과 같으면 두 번 보이지 않게 */}
    {showAll && quiz.explanation && quiz.explanation.trim() !== (quiz.answerIndex == null ? undefined : quiz.choices[quiz.answerIndex]?.explanation?.trim()) && <div className="solve-overall"><span className={result ?? ''}>{result ? symbols[result] : ''}</span><div data-mark-block={quizMarkKey(quiz.id, 'e')}><Markdown markdown={quiz.explanation} resolveAsset={(k) => urls.get(k)} /></div><LookButton blockId={asked} onLook={onLook} /></div>}
    {showMemo && <Memo key={`memo-${quiz.id}`} quiz={quiz} snap={snap} />}
  </article>;
}

/**
 * OX: 두 칸을 좌우로. 규칙은 oxTone 위 설명.
 * 해설은 두 칸 아래에 한 줄로(칸 밑에 붙이면 좌우 높이가 어긋난다) — 정답 먼저.
 */
function OxChoices({ quiz, picked, answered, onPick, explain, review }: { quiz: Quiz; picked: number | null; answered: boolean; onPick: (i: number) => void; explain: (md: string, i: number) => ReactNode; review: (blockId: string | undefined) => ReactNode }) {
  const notes = quiz.choices.map((c, i) => ({ c, i })).filter(({ c, i }) => answered && i === quiz.answerIndex && c.explanation);
  return <>
    <ol className="solve-choices is-ox">{quiz.choices.map((c, i) => {
      const right = i === quiz.answerIndex, mine = i === picked;
      return <li key={i}><button className={`${oxTone(c.text)} ${mark(answered, mine, right)}`} disabled={answered} aria-pressed={i === picked} aria-label={c.text} onClick={() => onPick(i)}>{c.text}</button></li>;
    })}</ol>
    {notes.length > 0 && <div className="solve-ox-notes">{notes.map(({ c, i }) => <div key={i} className={oxTone(c.text)}><b aria-hidden>{c.text}</b><div className="solve-explanation">{explain(c.explanation, i)}{review(c.reviewBlockId)}</div></div>)}</div>}
  </>;
}

export function CardTools({ quiz, snap }: { quiz: Quiz; snap: SubjectSnapshot }) {
  const port = useData(); const patchSnap = usePatchSnapshot(); const toast = useToast();
  const [busy, setBusy] = useState(false);
  const starred = snap.quizStates.find((s) => s.quizId === quiz.id)?.bookmarked ?? false;
  async function star() {
    // 누르는 순간 별을 바꾸고 저장은 뒤에서 — 못 하면 되돌린다 (저장 중에는 한 번 더 못 누르게 해 순서가 꼬이지 않게)
    const prev = snap.quizStates.find((s) => s.quizId === quiz.id);
    patchSnap.setQuizState(quiz.subjectId, { userId: prev?.userId ?? '', quizId: quiz.id, bookmarked: !starred, feedbackMemo: prev?.feedbackMemo, updatedAt: new Date().toISOString() });
    setBusy(true);
    try { patchSnap.setQuizState(quiz.subjectId, await port.saveQuizUserState({ quizId: quiz.id, bookmarked: !starred })); }
    catch { patchSnap.restoreQuizState(quiz.subjectId, quiz.id, prev); toast('별표를 저장하지 못했어요.', 'error'); } finally { setBusy(false); }
  }
  return <span className="qc-card-meta"><ReportButton quizId={quiz.id} /><button className={`qc-star ${starred ? 'on' : ''}`} aria-label="별표" aria-pressed={starred} disabled={busy} onClick={() => void star()}><Star size={20} aria-hidden /></button></span>;
}

function Memo({ quiz, snap }: { quiz: Quiz; snap: SubjectSnapshot }) {
  const port = useData(); const patchSnap = usePatchSnapshot(); const toast = useToast();
  const saved = snap.quizStates.find((s) => s.quizId === quiz.id)?.feedbackMemo ?? '';
  const [memo, setMemo] = useState(saved);
  const last = useRef(saved);
  // 포스트잇처럼 늘 열려 있고, 손을 떼면(잠깐 멈추거나 밖을 누르면) 저절로 저장한다 — 저장 버튼 없음
  async function save(text: string) {
    if (text === last.current) return;
    last.current = text;
    try { patchSnap.setQuizState(quiz.subjectId, await port.saveQuizUserState({ quizId: quiz.id, feedbackMemo: text })); }
    catch { last.current = ''; toast('메모를 저장하지 못했어요.', 'error'); }
  }
  useEffect(() => {
    const t = window.setTimeout(() => void save(memo), 1200);
    return () => window.clearTimeout(t);
  }, [memo]); // eslint-disable-line react-hooks/exhaustive-deps
  return <textarea className="solve-note" rows={3} aria-label="내 메모" placeholder="메모 · 계산 · 왜 헷갈렸는지 (Ctrl+Enter로 저장)" value={memo} onChange={(e) => setMemo(e.target.value)} onBlur={() => void save(memo)} onKeyDown={(e) => submitOnShortcut(e, () => void save(memo))} />;
}
/** 🚩 이상해요: 무엇이 이상한지 적어 관리자에게 보낸다 (누구나, 어느 문제든) */
function ReportButton({ quizId }: { quizId: Id }) {
  const port = useData();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  async function send() {
    const body = text.trim();
    if (!body || sending.current) return;
    sending.current = true;
    setBusy(true);
    try { await port.reportQuiz(quizId, body); toast('신고를 보냈어요. 관리자가 확인할게요.'); setOpen(false); setText(''); }
    catch (e) { toast(e instanceof Error ? e.message : '보내지 못했어요.', 'error'); }
    finally { sending.current = false; setBusy(false); }
  }
  return (
    <span className="qc-report">
      <button className="qc-report-btn" aria-label="문제 신고" onClick={() => setOpen(!open)} aria-expanded={open} title="문제가 이상하면 알려 주세요"><ReportIcon /></button>
      {open && (
        <span className="qc-report-pop">
          <textarea className="ui-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="무엇이 이상한가요? (Ctrl+Enter로 보내기)" aria-label="신고 내용"
            onKeyDown={(e) => submitOnShortcut(e, () => void send())} />
          <span className="qc-report-row">
            <Button size="small" variant="ghost" onClick={() => setOpen(false)}>취소</Button>
            <Button size="small" variant="primary" disabled={busy || !text.trim()} onClick={() => void send()}>신고 보내기</Button>
          </span>
        </span>
      )}
    </span>
  );
}
