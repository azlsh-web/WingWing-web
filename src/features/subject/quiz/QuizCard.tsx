import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronRight, RotateCcw, Star, X } from 'lucide-react';
import { useData, usePatchSnapshot } from '../../../data/DataProvider';
import type { Id, Quiz, QuizAttempt, QuizMemo, SolveResult, SubjectSnapshot } from '../../../types/schema';
import { Button, Markdown, Modal, useToast } from '../../../ui';
import { MediaList } from '../images';
import { submitOnShortcut } from '../submitShortcut';
import { ReportIcon } from './SolveIcons';
import { AskAi } from './AskAi';
import { quizMarkKey } from '../notes/pen';
import './QuizPanel.css';

/** 터치 화면(마우스 올리기가 없음) — 단축키 안내를 빼고 보인다 */
const touchScreen = () => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;

/** 📖 개념 보기 (선지 칸 오른쪽·OX와 전체 해설은 해설 끝): 이 선지(문제)가 나온 개념으로 가서 비춘다. 해설은 정답이 공개된 뒤에만 보이니 미리 알려 주지 않는다.
 *  PC는 마우스를 올리면, 폰(hover 없음)은 늘 보인다 (QuizPanel.css) */
function LookButton({ blockId, onLook }: { blockId: Id | undefined; onLook?: (blockId: Id) => void }) {
  if (!blockId || !onLook) return null;
  return <button type="button" className="solve-look" aria-label="관련 개념 보기" title="관련 개념 보기" onClick={() => onLook(blockId)}><BookOpen size={16} aria-hidden /></button>;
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
export function QuizCard({ quiz, snap, urls, rows, result, showAll, asked, onLook, answer, revealed, onAnswer, onReveal, choose, questionRef, header, round = 0 }: {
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
  /** 다시 답한 횟수 */
  round?: number;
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
      return <li key={i}><div className={`solve-choice ${look ? 'has-look' : ''}`}><button className={mark(answered, mine, right)} disabled={answered} aria-pressed={picked.has(i)} onClick={() => void choose(i, i === quiz.answerIndex)}><span className="solve-choice-no">{i + 1}</span><span data-mark-block={quizMarkKey(quiz.id, `c${i}`)}><Markdown inline markdown={c.text} /></span></button><LookButton blockId={look} onLook={onLook} /></div>{(showAll || wrong) && c.explanation && <div className="solve-explanation" data-mark-block={quizMarkKey(quiz.id, `x${i}`)}><Markdown markdown={c.explanation} resolveAsset={(k) => urls.get(k)} /></div>}</li>;
    })}</ol>}
    {/* 전체 해설이 정답 선지 해설과 같으면 두 번 보이지 않게 */}
    {showAll && quiz.explanation && quiz.explanation.trim() !== (quiz.answerIndex == null ? undefined : quiz.choices[quiz.answerIndex]?.explanation?.trim()) && <div className="solve-overall"><span className={result ?? ''}>{result ? symbols[result] : ''}</span><div data-mark-block={quizMarkKey(quiz.id, 'e')}><Markdown markdown={quiz.explanation} resolveAsset={(k) => urls.get(k)} /></div><LookButton blockId={asked} onLook={onLook} /></div>}
    {/* 답을 확인한 뒤에만: 해설을 읽고도 남는 궁금증을 그 자리에서 묻는다 (서버도 풀이 기록이 있어야 받는다) */}
    {rows.length > 0 && <AskAi key={`ask-${quiz.id}-${round}`} quiz={quiz} onLook={onLook} />}
    {/* 풀기 전에도 계산을 적을 수 있게 모든 문제에 늘 있다. 다시 답하면(round) 새 종이 */}
    <Memo key={`memo-${quiz.id}-${round}`} quiz={quiz} snap={snap} solved={showAll} />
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

/** 카드 위 줄: [📖 개념 보기][↺ 다시 답하기][🚩 신고][★] — 넷은 늘 같은 자리에 있다(문제마다 줄이 흔들리지 않게).
 *  못 누를 때(답하기 전의 ↺, 이어진 개념이 없는 📖)는 흐리게만 (사용자 2026-12-14) */
export function CardTools({ quiz, snap, look, onLook, onRetry }: { quiz: Quiz; snap: SubjectSnapshot; look?: Id; onLook?: (blockId: Id) => void; onRetry?: () => void }) {
  const port = useData(); const patchSnap = usePatchSnapshot(); const toast = useToast();
  const [busy, setBusy] = useState(false);
  const starred = snap.quizStates.find((s) => s.quizId === quiz.id)?.bookmarked ?? false;
  async function star() {
    // 누르는 순간 별을 바꾸고 저장은 뒤에서 — 못 하면 되돌린다 (저장 중에는 한 번 더 못 누르게 해 순서가 꼬이지 않게)
    const prev = snap.quizStates.find((s) => s.quizId === quiz.id);
    patchSnap.setQuizState(quiz.subjectId, { userId: prev?.userId ?? '', quizId: quiz.id, bookmarked: !starred, updatedAt: new Date().toISOString() });
    setBusy(true);
    try { patchSnap.setQuizState(quiz.subjectId, await port.saveQuizUserState({ quizId: quiz.id, bookmarked: !starred })); }
    catch { patchSnap.restoreQuizState(quiz.subjectId, quiz.id, prev); toast('별표를 저장하지 못했어요.', 'error'); } finally { setBusy(false); }
  }
  return <span className="qc-card-meta">
    <button type="button" className="qc-tool" aria-label="관련 개념 보기" title="관련 개념 보기" disabled={!look || !onLook} onClick={() => look && onLook?.(look)}><BookOpen size={18} aria-hidden /></button>
    <button type="button" className="qc-tool" aria-label="다시 답하기" title={onRetry ? '다시 답하기' : '답한 뒤에 다시 답할 수 있어요'} disabled={!onRetry} onClick={onRetry}><RotateCcw size={18} aria-hidden /></button>
    <ReportButton quizId={quiz.id} /><button type="button" className={`qc-tool qc-star ${starred ? 'on' : ''}`} aria-label="별표" aria-pressed={starred} disabled={busy} onClick={() => void star()}><Star size={18} aria-hidden /></button></span>;
}

/** 연습장: 풀 때마다 새 종이. 예전 종이는 답을 고르기 전엔 접혀 있고(답이 보이지 않게) 고르면 펼쳐진다 */
function Memo({ quiz, snap, solved }: { quiz: Quiz; snap: SubjectSnapshot; solved: boolean }) {
  const port = useData(); const patchSnap = usePatchSnapshot(); const toast = useToast();
  const [id] = useState(() => crypto.randomUUID() as Id);
  const [memo, setMemo] = useState('');
  const [opened, setOpened] = useState<boolean | null>(null);
  const [deleting, setDeleting] = useState<QuizMemo | null>(null);
  const latest = useRef('');
  const last = useRef('');
  const line = useRef<Promise<void>>(Promise.resolve());
  const past = (snap.quizMemos ?? []).filter((m) => m.quizId === quiz.id && m.id !== id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const shown = opened ?? solved;
  // 저장 버튼 없음: 잠깐 멈추거나 밖을 누르면 저절로 저장한다. 앞 저장이 끝난 뒤 보내 순서가 뒤바뀌지 않게
  function save() {
    line.current = line.current.then(async () => {
      const text = latest.current.trim() ? latest.current : '';
      if (text === last.current) return;
      try {
        if (text) patchSnap.setQuizMemo(quiz.subjectId, await port.saveQuizMemo({ id, quizId: quiz.id, text }));
        else { await port.deleteQuizMemo(id); patchSnap.removeQuizMemo(quiz.subjectId, id); }
        last.current = text;
      } catch { toast('메모를 저장하지 못했어요.', 'error'); }
    });
  }
  async function remove(target: QuizMemo) {
    setDeleting(null);
    patchSnap.removeQuizMemo(quiz.subjectId, target.id);
    try { await port.deleteQuizMemo(target.id); }
    catch { patchSnap.setQuizMemo(quiz.subjectId, target); toast('메모를 지우지 못했어요.', 'error'); }
  }
  useEffect(() => {
    const t = window.setTimeout(save, 1200);
    return () => window.clearTimeout(t);
  }, [memo]); // eslint-disable-line react-hooks/exhaustive-deps
  // [다시 답하기] · 필터로 카드가 사라질 때 아직 안 보낸 글을 마저 보낸다
  useEffect(() => () => save(), []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="solve-memo">
    <textarea className="solve-note" rows={3} maxLength={20000} aria-label="내 메모" placeholder="메모 · 계산 · 왜 헷갈렸는지 (Ctrl+Enter로 저장)" value={memo} onChange={(e) => { latest.current = e.target.value; setMemo(e.target.value); }} onBlur={save} onKeyDown={(e) => submitOnShortcut(e, save)} />
    {past.length > 0 && <button type="button" className="solve-past-toggle" aria-expanded={shown} onClick={() => setOpened(!shown)}>
      <ChevronRight size={15} aria-hidden /> 예전 메모 {past.length}
    </button>}
    {shown && past.length > 0 && <ul className="solve-past">{past.map((m) => <li key={m.id} className="solve-note">
      <time dateTime={m.createdAt}>{new Date(m.createdAt).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</time>
      <button type="button" aria-label="이 메모 지우기" title="지우기" onClick={() => setDeleting(m)}><X size={15} aria-hidden /></button>
      <p>{m.text}</p>
    </li>)}</ul>}
    {deleting && createPortal(<Modal open title="메모를 지울까요?" onClose={() => setDeleting(null)}
      actions={<>
        <Button variant="ghost" onClick={() => setDeleting(null)}>취소</Button>
        <Button variant="danger" onClick={() => void remove(deleting)}>지우기</Button>
      </>}>
      <p>되돌릴 수 없어요.</p>
    </Modal>, document.body)}
  </div>;
}
/** 🚩 이상해요: 무엇이 이상한지 적어 관리자에게 보낸다 (누구나, 어느 문제든). 공용 팝업이라 Esc · 바깥 누르기로 닫히고 폰에서도 문제를 가리지 않는다 */
function ReportButton({ quizId }: { quizId: Id }) {
  const port = useData();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [touch] = useState(touchScreen);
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
      <button type="button" className="qc-tool" aria-label="문제 신고" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} title="문제가 이상하면 알려 주세요"><ReportIcon size={18} /></button>
      {open && createPortal(<Modal open title="문제가 이상한가요?" onClose={() => setOpen(false)}
        actions={<>
          <Button variant="ghost" onClick={() => setOpen(false)}>취소</Button>
          <Button variant="primary" disabled={busy || !text.trim()} onClick={() => void send()}>신고 보내기</Button>
        </>}>
        <textarea className="ui-input qc-report-text" rows={4} autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label="신고 내용"
          placeholder={touch ? '무엇이 이상한가요?' : '무엇이 이상한가요? (Ctrl+Enter로 보내기)'}
          onKeyDown={(e) => submitOnShortcut(e, () => void send())} />
      </Modal>, document.body)}
    </span>
  );
}
