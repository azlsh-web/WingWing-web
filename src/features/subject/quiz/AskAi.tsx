import { useEffect, useRef, useState } from 'react';
import { ChevronUp, Search, Sparkles } from 'lucide-react';
import { track } from '../../../analytics';
import { useBilling, useData, usePatchAiUse } from '../../../data/DataProvider';
import type { AskDone } from '../../../data/port';
import type { Id, Quiz } from '../../../types/schema';
import { Button, Loading, Markdown, SkelLines } from '../../../ui';
import { navigate } from '../../../utils/hashRoute';
import { submitOnShortcut } from '../submitShortcut';
import { cleanAnswer } from './askText';
import './AskAi.css';

/** 서버와 같은 길이 제한 (server/src/services/ask.service.ts의 MAX_QUESTION) — 서버가 다시 검사한다 */
const MAX_QUESTION = 300;
const FAILED = '지금은 답을 받지 못했어요. 잠시 뒤 다시 물어봐 주세요.';

type Phase = 'idle' | 'waiting' | 'flowing';

/** 한 번 물은 것 — 받은 답(도중에 끊겼으면 받은 데까지)과 끝난 모양. 화면에만 있고 저장하지 않는다 */
export type AskEntry = { question: string; answer: string; done?: AskDone; error?: string };

/**
 * AI에게 물어보기 — 답을 확인한 문제에서, 해설을 읽고도 남는 궁금증을 그 자리에서 묻는다.
 * 화면은 문제 id와 질문만 보낸다. 문제 · 내가 고른 답 · 근거가 되는 수업 글은 서버가 찾아 AI에 보낸다(키도 서버에만 있다).
 * 다시 물어도 앞의 물음과 답은 지우지 않고 위에 쌓는다. [접기]로 칸을 닫을 수 있다 (사용자 2026-12-13).
 * 물은 것은 문제집이 들고 있어(asks · onAsks) 필터를 바꿨다 돌아와도 남는다.
 * 실패해도 위의 해설은 그대로 있다 — 여기에는 안내와 [다시 묻기]만 보인다.
 */
export function AskAi({ quiz, onLook, asks, onAsks }: {
  quiz: Quiz;
  onLook?: (blockId: Id) => void;
  asks?: AskEntry[];
  onAsks?: (asks: AskEntry[]) => void;
}) {
  const port = useData();
  const patchUse = usePatchAiUse();
  const [log, setLog] = useState<AskEntry[]>(() => asks ?? []);
  const [open, setOpen] = useState(() => log.length > 0);
  // 칸을 열 때 받는다 — 문제를 풀 때마다 요금제를 묻지 않게
  const billing = useBilling(open);
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const stop = useRef<AbortController | null>(null);
  // 카드가 사라지면(다음 문제 · 다시 답하기) 받던 답을 그만 받는다
  useEffect(() => () => stop.current?.abort(), []);

  if (!open) {
    return <Button variant="ghost" size="small" className="ask-open" aria-expanded={false} onClick={() => setOpen(true)}>
      <Sparkles size={15} aria-hidden /> AI에게 물어보기{log.length > 0 && <span className="ask-open-count"> · 물은 것 {log.length}개</span>}
    </Button>;
  }

  const ai = billing.data?.ai;
  const left = ai ? Math.max(0, ai.limit - ai.usedToday) : null;
  const busy = phase === 'waiting' || phase === 'flowing';

  function keep(next: AskEntry[]) {
    setLog(next);
    onAsks?.(next);
  }

  async function ask(text: string, retry = false) {
    const q = text.trim();
    if (!q || busy) return;
    stop.current?.abort();
    const control = new AbortController();
    stop.current = control;
    // [다시 묻기]는 실패한 마지막 물음을 새로 받은 답으로 바꾼다
    const before = retry && log.at(-1)?.error ? log.slice(0, -1) : log;
    if (before !== log) keep(before);
    setAsked(q); setAnswer(''); setPhase('waiting');
    let got = '';
    try {
      const result = await port.askQuiz(quiz.id, q, (piece) => {
        if (control.signal.aborted) return;
        got += piece;
        setPhase('flowing');
        setAnswer(got);
      }, control.signal);
      if (control.signal.aborted) return;
      keep([...before, { question: q, answer: got, done: result }]);
      setPhase('idle'); setQuestion('');
      patchUse(result);
      // 답을 받은 물음만 센다. 질문 · 답의 글은 보내지 않는다 — 수업 글을 근거로 했는지만
      track('ai_asked', { ok: true, grounded: result.grounded, format: quiz.format });
    } catch (e) {
      if (control.signal.aborted) return;
      // 서버의 안내는 이미 쉬운 말이다(제공사 원문은 서버가 숨긴다). 도중에 끊긴 답은 지우지 않고 안내만 덧붙인다
      keep([...before, { question: q, answer: got, error: e instanceof Error && e.message ? e.message : FAILED }]);
      setPhase('idle');
      track('ai_asked', { ok: false, format: quiz.format });
      void billing.refetch();
    }
  }

  const last = log.length - 1;
  return <section className="ask" aria-label="AI에게 물어보기">
    <header className="ask-head">
      <span className="ask-title"><Sparkles size={15} aria-hidden /> AI에게 물어보기</span>
      {left !== null && ai?.ready && <span className="ask-left">오늘 {left}번 남음</span>}
      <Button variant="ghost" size="small" className="ask-fold" aria-expanded onClick={() => setOpen(false)}><ChevronUp size={15} aria-hidden /> 접기</Button>
    </header>
    {log.map((entry, i) => <div key={i} className="ask-answer">
      <p className="ask-asked">{entry.question}</p>
      {entry.answer && <Markdown markdown={cleanAnswer(entry.answer)} />}
      {entry.error && <div className="ask-failed"><p>{entry.error}</p>{i === last && !busy && <Button size="small" onClick={() => void ask(entry.question, true)}>다시 묻기</Button>}</div>}
      {entry.done && <footer className="ask-foot">
        <span>{entry.done.grounded ? 'AI의 답은 틀릴 수 있어요. 수업 자료와 견줘 보세요.' : '이 문제에 이어진 수업 자료가 없어서 문제와 해설만 보고 답했어요. 틀릴 수 있어요.'}</span>
        {entry.done.sourceBlockIds[0] && onLook && <button type="button" className="ask-look" aria-label="근거가 된 개념 보기" title="근거가 된 개념 보기" onClick={() => onLook(entry.done!.sourceBlockIds[0]!)}><Search size={16} aria-hidden /></button>}
      </footer>}
    </div>)}
    {busy && <div className="ask-answer" aria-live="polite">
      <p className="ask-asked">{asked}</p>
      {phase === 'waiting' && <Loading what="AI의 답"><SkelLines n={3} /></Loading>}
      {answer && <Markdown markdown={cleanAnswer(answer)} />}
    </div>}
    {billing.isPending ? <Loading what="AI에게 물어보기"><SkelLines n={2} /></Loading>
      : !ai ? <p className="ask-note">{FAILED}</p>
      : !ai.ready ? <p className="ask-note">AI에게 물어보기는 준비 중이에요.</p>
      : left === 0 && !busy ? <div className="ask-failed"><p>오늘 물어볼 수 있는 횟수({ai.limit}번)를 다 썼어요. 내일 다시 물어볼 수 있어요.</p><Button size="small" onClick={() => navigate('/plans')}>요금제 보기</Button></div>
      : <form className="ask-form" onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
        <textarea className="ui-input" rows={2} maxLength={MAX_QUESTION} aria-label="AI에게 물어볼 말" placeholder={log.length ? '더 궁금한 것' : '이 문제에서 궁금한 것 (예: 2번은 왜 틀렸나요?)'} value={question} disabled={busy} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => submitOnShortcut(e, () => void ask(question))} />
        <span className="ask-count" aria-hidden>{question.length}/{MAX_QUESTION}</span>
        <Button type="submit" variant="primary" size="small" disabled={busy || !question.trim()}>묻기</Button>
      </form>}
  </section>;
}
