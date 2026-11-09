/**
 * 복붙 매핑 엔진 — 모든 AI 작업(뼈대·수업 반영·문제)의 공통 마이크로 인터랙션.
 * 버튼 → 프롬프트 클립보드 복사 + 외부 AI 바로가기 + 작은 입력창 → 붙여넣는 순간 검증 → 입력창이 파란 [✨ 구조에 맞춰 따다닥 생성하기]로 바뀜 → 반영 → 되돌리기.
 */
import { useEffect, useId, useRef, useState, type ClipboardEvent } from 'react';
import type { AIRoundTripProps } from '../../app/contracts';
import { ApplyError, buildPrompt, parsePayload, planApply } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { AIApplyJob, AIMappingPayload, PromptRequest } from '../../types/schema';
import { Button } from '../../ui';
import './AIRoundTrip.css';

type Issue = { path: string; message: string };
type Pending = { request: PromptRequest; prompt: string; copied: boolean };
type State =
  | { step: 'idle' }
  | (Pending & { step: 'waiting'; errors: Issue[]; checking: boolean })
  | (Pending & { step: 'ready'; payload: AIMappingPayload; summary: string })
  | { step: 'applied'; job: AIApplyJob; summary: string };

const fixtures = import.meta.env.DEV
  ? import.meta.glob<string>('../../../fixtures/payloads/**/*.{json,txt}', { query: '?raw', import: 'default' })
  : {};
/** 복붙 카드 맨 위에 두는 외부 AI 바로가기 (새 탭) */
const AI_LINKS = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/new' },
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
];

const folders = { UPSERT_SKELETON: 'upsert-skeleton', APPEND_QUIZZES: 'append-quizzes', UPGRADE_FROM_LECTURE: 'upgrade-from-lecture' };

// 범위가 바뀌면 이전 요청과 답변이 새 화면에 남지 않게 한다.
export function AIRoundTrip(props: AIRoundTripProps) {
  return <RoundTrip key={JSON.stringify(props.input)} {...props} />;
}

function RoundTrip({ input, label, hint, prepare, beforeApply, onApplied, disabled, variant = 'default', size = 'normal' }: AIRoundTripProps) {
  const port = useData();
  const refresh = useRefreshSubject();
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(true);
  const ticket = useRef(0); // 늦게 끝난 검증이 최신 입력을 덮지 않게
  const timer = useRef<number | undefined>(undefined);
  const [state, setState] = useState<State>({ step: 'idle' });
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [showPrompt, setShowPrompt] = useState(false);
  useEffect(() => {
    mounted.current = true; // StrictMode는 마운트를 두 번 하므로 다시 켠다
    return () => { mounted.current = false; window.clearTimeout(timer.current); };
  }, []);
  useEffect(() => { if (state.step === 'waiting' && !state.checking) box.current?.focus(); }, [state]);

  async function run(task: () => Promise<void>) {
    if (busy || disabled) return;
    setBusy(true);
    setNotice('');
    try { await task(); }
    catch (error) { if (mounted.current) setNotice(error instanceof Error ? error.message : '처리하지 못했습니다. 다시 시도해 주세요.'); }
    finally { if (mounted.current) setBusy(false); }
  }

  function reset() {
    window.clearTimeout(timer.current);
    ticket.current++;
    setState({ step: 'idle' });
    setAnswer('');
    setNotice('');
    setShowPrompt(false);
  }

  async function copy(text: string) {
    // 권한 창 등으로 응답이 오지 않으면 직접 복사로 넘어간다
    const timeout = new Promise<boolean>((resolve) => window.setTimeout(() => resolve(false), 1500));
    try { return await Promise.race([navigator.clipboard.writeText(text).then(() => true), timeout]); } catch { return false; }
  }

  async function start() {
    await run(async () => {
      const finalInput = prepare ? await prepare() : input;
      if (!finalInput) return;
      const snap = await port.getSnapshot(finalInput.subjectId);
      const { request, text } = buildPrompt(finalInput, snap);
      await port.savePromptRequest(request);
      const copied = await copy(text);
      if (!mounted.current) return;
      setAnswer('');
      setShowPrompt(!copied);
      setState({ step: 'waiting', request, prompt: text, copied, errors: [], checking: false });
    });
  }

  async function requestIssue(request: PromptRequest): Promise<Issue | null> {
    const saved = await port.getPromptRequest(request.requestId);
    if (!saved || saved.subjectId !== input.subjectId || Date.parse(saved.createdAt) !== Date.parse(request.createdAt))
      return { path: 'requestId', message: '이 답변의 요청 기록을 찾지 못했어요. 프롬프트를 새로 복사해 주세요.' };
    const jobs = await port.listApplyJobs(request.subjectId);
    if (jobs.some((job) => job.requestId === request.requestId && !job.undoneAt))
      return { path: 'requestId', message: '이미 반영한 답변이에요. 더 만들려면 프롬프트를 새로 복사해 주세요.' };
    return null;
  }

  async function validate(text: string, pending: Pending) {
    const mine = ++ticket.current;
    if (!text.trim()) { setState({ ...pending, step: 'waiting', errors: [], checking: false }); return; }
    setState({ ...pending, step: 'waiting', errors: [], checking: true });
    let next: State;
    const issue = await requestIssue(pending.request);
    if (issue) next = { ...pending, step: 'waiting', errors: [issue], checking: false };
    else {
      const result = parsePayload(text, pending.request);
      if (!result.ok) next = { ...pending, step: 'waiting', errors: result.errors, checking: false };
      else {
        try {
          // 저장 전에 잘못된 참조까지 잡으려고 병합 계획을 미리 세워 본다
          planApply(result.payload, pending.request, await port.getSnapshot(pending.request.subjectId));
          next = { ...pending, step: 'ready', payload: result.payload, summary: result.summary };
        } catch (error) {
          next = { ...pending, step: 'waiting', checking: false, errors: [{ path: '', message: error instanceof ApplyError ? error.message : '답변 구조를 읽지 못했어요. AI에 같은 프롬프트로 다시 요청해 주세요.' }] };
        }
      }
    }
    if (mounted.current && mine === ticket.current) setState(next);
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>, pending: Pending) {
    const text = event.clipboardData.getData('text');
    if (!text) return;
    event.preventDefault();
    setAnswer(text);
    window.clearTimeout(timer.current);
    void validate(text, pending);
  }

  function onType(text: string, pending: Pending) {
    setAnswer(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void validate(text, pending), 500);
  }

  async function generate(ready: Extract<State, { step: 'ready' }>) {
    await run(async () => {
      const issue = await requestIssue(ready.request);
      if (issue) { setState({ ...ready, step: 'waiting', errors: [issue], checking: false }); return; }
      const plan = planApply(ready.payload, ready.request, await port.getSnapshot(ready.request.subjectId));
      // 그림 확인 같은 앞단계가 취소되면 반영하지 않고 준비 상태에 머문다
      if (beforeApply && !(await beforeApply(plan))) return;
      const job = await port.applyPlan(plan);
      if (mounted.current) setState({ step: 'applied', job, summary: ready.summary });
      await refresh(job.subjectId);
      if (mounted.current) onApplied?.(job);
    });
  }

  if (state.step === 'idle') {
    return (
      <div className="airt idle">
        <Button variant={variant} size={size} onClick={start} disabled={disabled || busy}>{busy ? '프롬프트 준비 중…' : label}</Button>
        {hint && <span className="airt-hint">{hint}</span>}
        {notice && <p className="airt-error" role="alert">{notice}</p>}
      </div>
    );
  }

  if (state.step === 'applied') {
    return (
      <div className="airt applied" role="status">
        <span className="airt-done">✓ 반영했어요 · {state.summary}</span>
        <Button size="small" disabled={busy} onClick={() => run(async () => { await port.undoApplyJob(state.job.id); await refresh(state.job.subjectId); if (mounted.current) reset(); })}>{busy ? '되돌리는 중…' : '되돌리기'}</Button>
        <Button size="small" variant="ghost" onClick={reset}>닫기</Button>
      </div>
    );
  }

  const pending = state;
  return (
    <div className={`airt ${state.step}`} aria-busy={busy}>
      <nav className="airt-ai" aria-label="외부 AI 열기">
        {AI_LINKS.map((ai) => (
          <a key={ai.name} href={ai.url} target="_blank" rel="noopener noreferrer">🔗 {ai.name} 열기</a>
        ))}
      </nav>
      <div className="airt-bar">
        <span className="airt-step">{pending.copied ? '📋 프롬프트 복사됨' : '📋 아래 프롬프트를 직접 복사하세요'}</span>
        <span className="airt-sub">
          {/* 브라우저가 PDF 글자를 못 읽었을 때만 프롬프트에 본문이 없어 PDF 첨부가 필요하다 */}
          {pending.request.action === 'UPSERT_SKELETON' && !pending.prompt.includes('## 자료 본문') ? '위 AI 중 하나를 열어 강의노트 PDF를 첨부하고 Ctrl+V로 프롬프트를 붙여넣은 뒤, 받은 답을 아래에 Ctrl+V' : '위 AI 중 하나를 열어 Ctrl+V로 프롬프트를 붙여넣고, 받은 답을 아래에 Ctrl+V (PDF 첨부 필요 없음)'}
        </span>
        <span className="airt-links">
          <button type="button" onClick={() => void copy(pending.prompt).then((ok) => ok && setState({ ...state, copied: true }))}>다시 복사</button>
          <button type="button" aria-expanded={showPrompt} aria-controls={`${id}-prompt`} onClick={() => setShowPrompt((v) => !v)}>프롬프트 보기</button>
          <button type="button" onClick={reset}>취소</button>
        </span>
      </div>
      {showPrompt && <textarea id={`${id}-prompt`} className="airt-prompt ui-input" readOnly rows={6} value={pending.prompt} onFocus={(e) => e.currentTarget.select()} />}

      {state.step === 'ready' ? (
        <div className="airt-ready">
          <Button variant="primary" className="airt-go" disabled={busy || disabled} onClick={() => generate(state)}>
            {busy ? '반영하는 중…' : '✨ 구조에 맞춰 따다닥 생성하기'}
          </Button>
          <span className="airt-summary">{state.summary}{state.payload.action === 'UPSERT_SKELETON' && !!state.payload.figures?.length && ` · 그림 ${state.payload.figures.length}개는 PDF에서 자동으로 잘라 넣어요`}</span>
          <button type="button" className="airt-again" onClick={() => { setAnswer(''); setState({ ...state, step: 'waiting', errors: [], checking: false }); }}>다른 답변 붙여넣기</button>
        </div>
      ) : (
        <>
          <textarea
            ref={box}
            className={`airt-paste ui-input ${state.errors.length ? 'invalid' : ''}`}
            rows={2}
            value={answer}
            aria-label="AI 답변 붙여넣기"
            aria-invalid={state.errors.length > 0}
            aria-describedby={state.errors.length ? `${id}-errors` : undefined}
            placeholder="여기에 Ctrl+V — 붙여넣는 순간 형식을 검사해요"
            disabled={busy || disabled}
            onPaste={(e) => onPaste(e, pending)}
            onChange={(e) => onType(e.target.value, pending)}
          />
          {state.checking && <p className="airt-hint" role="status">형식 검사 중…</p>}
          {state.errors.length > 0 && (
            <ul id={`${id}-errors`} className="airt-error" role="alert">
              {state.errors.slice(0, 5).map((e, i) => <li key={i}>{e.path && <code>{e.path}</code>} {e.message}</li>)}
              {state.errors.length > 5 && <li>외 {state.errors.length - 5}개</li>}
            </ul>
          )}
        </>
      )}

      {import.meta.env.DEV && state.step === 'waiting' && (
        <details className="airt-dev">
          <summary>개발용 답변 예시</summary>
          {Object.entries(fixtures)
            .filter(([path]) => path.includes(`/${folders[pending.request.action]}/`) && /\/(valid|invalid)-/.test(path))
            .map(([path, load]) => (
              <button type="button" key={path} onClick={() => void load().then((raw) => { const text = raw.replaceAll('rq_fixture', pending.request.requestId); setAnswer(text); return validate(text, pending); })}>
                {path.split('/').at(-1)}
              </button>
            ))}
        </details>
      )}
      {notice && <p className="airt-error" role="alert">{notice}</p>}
    </div>
  );
}
