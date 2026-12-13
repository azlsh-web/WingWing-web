import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Search, Star, X } from 'lucide-react';
import { useData, usePatchSnapshot } from '../../../data/DataProvider';
import type { Id, Quiz, QuizAttempt, QuizMemo, SolveResult, SubjectSnapshot } from '../../../types/schema';
import { Button, Markdown, Modal, useToast } from '../../../ui';
import { MediaList } from '../images';
import { submitOnShortcut } from '../submitShortcut';
import { ReportIcon } from './SolveIcons';
import { AskAi, type AskEntry } from './AskAi';
import { quizMarkKey } from '../notes/pen';
import './QuizPanel.css';

/** 터치 화면(마우스 올리기가 없음) — 단축키 안내 대신 버튼을 보인다 */
const touchScreen = () => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;

/** [🔍 개념 보기] (선지 · OX · 전체 해설 끝): 이 선지(문제)가 나온 개념으로 가서 비춘다. 해설은 정답이 공개된 뒤에만 보이니 미리 알려 주지 않는다.
 *  글자와 함께 늘 보인다 — 아이콘만 있고 마우스를 올려야 보이면 찾지 못한다 (사용자 2026-12-13) */
function LookButton({ blockId, onLook }: { blockId: Id | undefined; onLook?: (blockId: Id) => void }) {
  if (!blockId || !onLook) return null;
  return <button type="button" className="solve-look" aria-label="관련 개념 보기" title="이 문제가 나온 개념으로 가서 보여 줘요" onClick={() => onLook(blockId)}><Search size={15} aria-hidden /> 개념 보기</button>;
}

const symbols = { o: 'O', peek: '△', x: 'X' } as const;
/** 모든 유형 같은 규칙: 무엇을 고르든 고르는 순간 정답 칸이 배경색으로 꽉 차며 톡(is-hit).
 *  틀리게 고른 칸은 흔들린 뒤 틀림 표시로 남는다(is-miss). 한 번 고르면 끝 */
function mark(answered: boolean, mine: boolean, right: boolean) {
  if (!answered) return '';
  return right ? 'is-hit' : mine ? 'is-miss' : '';
}
/** OX·단답 두 칸: 기다릴 땐 O 옅은 초록·X 옅은 빨강, 정답 칸은 제 색으로 꽉 찬다 */
const oxTone = (text: string) => (text.trim().toUpperCase() === 'X' ? 'ox-x' : 'ox-o');
export function QuizCard({ quiz, snap, urls, rows, result, showAll, asked, onLook, answer, revealed, onAnswer, onReveal, choose, questionRef, header, round = 0, asks, onAsks }: {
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
  /** 이번 풀이에서 AI에게 물은 것 — 카드가 다시 그려져도 남게 문제집이 들고 있다 */
  asks?: AskEntry[];
  onAsks?: (asks: AskEntry[]) => void;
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
      // 해설과 [개념 보기]는 정답이 공개된 뒤(또는 틀리게 고른 선지)에만. [개념 보기]는 해설 줄 끝
      const open = showAll || wrong;
      const look = open && onLook ? c.reviewBlockId ?? asked : undefined;
      return <li key={i}><button className={mark(answered, mine, right)} disabled={answered} aria-pressed={picked.has(i)} onClick={() => void choose(i, i === quiz.answerIndex)}><span className="solve-choice-no">{i + 1}</span><span data-mark-block={quizMarkKey(quiz.id, `c${i}`)}><Markdown inline markdown={c.text} /></span></button>
        {open && (c.explanation || look) && <div className="solve-explanation">
          {c.explanation ? <div data-mark-block={quizMarkKey(quiz.id, `x${i}`)}><Markdown markdown={c.explanation} resolveAsset={(k) => urls.get(k)} /></div> : <span />}
          <LookButton blockId={look} onLook={onLook} />
        </div>}</li>;
    })}</ol>}
    {/* 전체 해설이 정답 선지 해설과 같으면 두 번 보이지 않게 */}
    {showAll && quiz.explanation && quiz.explanation.trim() !== (quiz.answerIndex == null ? undefined : quiz.choices[quiz.answerIndex]?.explanation?.trim()) && <div className="solve-overall"><span className={result ?? ''}>{result ? symbols[result] : ''}</span><div data-mark-block={quizMarkKey(quiz.id, 'e')}><Markdown markdown={quiz.explanation} resolveAsset={(k) => urls.get(k)} /></div><LookButton blockId={asked} onLook={onLook} /></div>}
    {/* 답을 확인한 뒤에만: 해설을 읽고도 남는 궁금증을 그 자리에서 묻는다 (서버도 풀이 기록이 있어야 받는다) */}
    {rows.length > 0 && <AskAi key={`ask-${quiz.id}-${round}`} quiz={quiz} onLook={onLook} asks={asks} onAsks={onAsks} />}
    {/* 풀기 전에도 계산을 적을 수 있게 모든 문제에 [📝 메모]가 있다. 다시 답하면(round) 새 종이 */}
    <Memo key={`memo-${quiz.id}-${round}`} quiz={quiz} snap={snap} solved={showAll} />
  </article>;
}

/**
 * OX: 두 칸을 좌우로. 규칙은 oxTone 위 설명. 틀리게 고른 칸은 사라지지 않고 빨간 테두리 + "내 답"으로 남는다 (빈 구멍처럼 보이지 않게, 사용자 2026-12-13).
 * 해설은 두 칸 아래에 한 줄로(칸 밑에 붙이면 좌우 높이가 어긋난다) — 정답 먼저.
 */
function OxChoices({ quiz, picked, answered, onPick, explain, review }: { quiz: Quiz; picked: number | null; answered: boolean; onPick: (i: number) => void; explain: (md: string, i: number) => ReactNode; review: (blockId: string | undefined) => ReactNode }) {
  const notes = quiz.choices.map((c, i) => ({ c, i })).filter(({ c, i }) => answered && i === quiz.answerIndex && c.explanation);
  return <>
    <ol className="solve-choices is-ox">{quiz.choices.map((c, i) => {
      const right = i === quiz.answerIndex, mine = i === picked;
      return <li key={i}><button className={`${oxTone(c.text)} ${mark(answered, mine, right)}`} disabled={answered} aria-pressed={i === picked} aria-label={c.text} onClick={() => onPick(i)}>
        {c.text}{answered && mine && !right && <small className="solve-ox-mine" aria-hidden>내 답</small>}
      </button></li>;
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
    patchSnap.setQuizState(quiz.subjectId, { userId: prev?.userId ?? '', quizId: quiz.id, bookmarked: !starred, updatedAt: new Date().toISOString() });
    setBusy(true);
    try { patchSnap.setQuizState(quiz.subjectId, await port.saveQuizUserState({ quizId: quiz.id, bookmarked: !starred })); }
    catch { patchSnap.restoreQuizState(quiz.subjectId, quiz.id, prev); toast('별표를 저장하지 못했어요.', 'error'); } finally { setBusy(false); }
  }
  return <span className="qc-card-meta"><ReportButton quizId={quiz.id} /><button className={`qc-star ${starred ? 'on' : ''}`} aria-label="별표" aria-pressed={starred} disabled={busy} onClick={() => void star()}><Star size={20} aria-hidden /></button></span>;
}

/** 연습장: 풀 때마다 새 종이. 예전 종이는 답을 고르기 전엔 접혀 있고(답이 보이지 않게) 고르면 펼쳐진다.
 *  처음엔 [📝 메모] 버튼으로 접혀 있고, 예전 메모가 있으면 펼쳐 둔다 (사용자 2026-12-13) */
function Memo({ quiz, snap, solved }: { quiz: Quiz; snap: SubjectSnapshot; solved: boolean }) {
  const port = useData(); const patchSnap = usePatchSnapshot(); const toast = useToast();
  const [id] = useState(() => crypto.randomUUID() as Id);
  const [memo, setMemo] = useState('');
  const [opened, setOpened] = useState<boolean | null>(null);
  const [deleting, setDeleting] = useState<QuizMemo | null>(null);
  const past = (snap.quizMemos ?? []).filter((m) => m.quizId === quiz.id && m.id !== id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // [📝 메모]를 눌렀거나 예전 메모가 있으면 펼친다
  const [writing, setWriting] = useState(false);
  const [focusPad, setFocusPad] = useState(false);
  const [touch] = useState(touchScreen);
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef(0);
  const latest = useRef('');
  const last = useRef('');
  const line = useRef<Promise<void>>(Promise.resolve());
  const shown = opened ?? solved;
  // 잠깐 멈추거나 밖을 누르면 저절로 저장한다(폰은 [저장] 버튼도). 앞 저장이 끝난 뒤 보내 순서가 뒤바뀌지 않게
  function save() {
    line.current = line.current.then(async () => {
      const text = latest.current.trim() ? latest.current : '';
      if (text === last.current) return;
      try {
        if (text) patchSnap.setQuizMemo(quiz.subjectId, await port.saveQuizMemo({ id, quizId: quiz.id, text }));
        else { await port.deleteQuizMemo(id); patchSnap.removeQuizMemo(quiz.subjectId, id); }
        last.current = text;
        // 저장했다는 표시를 잠깐 (저장 버튼이 없어 저장됐는지 알 수 없었다)
        if (text) {
          setSaved(true);
          window.clearTimeout(savedTimer.current);
          savedTimer.current = window.setTimeout(() => setSaved(false), 2000);
        }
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
  useEffect(() => () => { save(); window.clearTimeout(savedTimer.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!writing && !past.length) {
    return <div className="solve-memo">
      <button type="button" className="solve-memo-open" aria-expanded={false} onClick={() => { setWriting(true); setFocusPad(true); }}>
        <span aria-hidden>📝</span> 메모
      </button>
    </div>;
  }
  return <div className="solve-memo">
    <textarea className="solve-note" rows={3} maxLength={20000} aria-label="내 메모" autoFocus={focusPad}
      placeholder={touch ? '메모 · 계산 · 왜 헷갈렸는지' : '메모 · 계산 · 왜 헷갈렸는지 (Ctrl+Enter로 저장)'}
      value={memo} onChange={(e) => { latest.current = e.target.value; setMemo(e.target.value); }} onBlur={save} onKeyDown={(e) => submitOnShortcut(e, save)} />
    {(touch || saved) && <div className="solve-memo-row">
      {saved && <span className="solve-memo-saved" role="status">저장했어요</span>}
      {touch && <Button size="small" variant="ghost" disabled={!memo.trim()} onClick={save}>저장</Button>}
    </div>}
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
      <button className="qc-report-btn" aria-label="문제 신고" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} title="문제가 이상하면 알려 주세요"><ReportIcon /></button>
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
