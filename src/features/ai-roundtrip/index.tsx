import { useEffect, useId, useRef, useState } from 'react';
import type { AIRoundTripProps } from '../../app/contracts';
import { ApplyError, buildPrompt, parsePayload, planApply } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { AIApplyJob, AIMappingPayload, PromptRequest } from '../../types/schema';
import { Button } from '../../ui';
import './AIRoundTrip.css';

type Issue = { path: string; message: string };
type Pending = { request: PromptRequest; prompt: string; manual: boolean };
type State =
  | { step: 'idle' }
  | (Pending & { step: 'copied' })
  | (Pending & { step: 'invalid' | 'rejected'; errors: Issue[] })
  | (Pending & { step: 'ready'; payload: AIMappingPayload; summary: string })
  | { step: 'applied'; job: AIApplyJob; figures: number };

const fixtures = import.meta.env.DEV
  ? import.meta.glob<string>('../../../fixtures/payloads/**/*.{json,txt}', { query: '?raw', import: 'default' })
  : {};
const folders = { UPSERT_SKELETON: 'upsert-skeleton', APPEND_QUIZZES: 'append-quizzes', UPGRADE_FROM_LECTURE: 'upgrade-from-lecture' };
const titles = { idle: 'AI로 학습 자료 만들기', copied: 'AI 답변 붙여넣기', invalid: '답변을 확인해 주세요', rejected: '이 답변을 사용할 수 없습니다', ready: '생성할 내용 미리보기', applied: '학습 자료에 반영했습니다' };

// 범위가 바뀌면 이전 요청과 답변이 새 화면에 남지 않게 한다.
export function AIRoundTrip(props: AIRoundTripProps) {
  return <RoundTrip key={JSON.stringify(props.input)} {...props} />;
}

function RoundTrip({ input, label, prepare, beforeApply, onApplied, disabled, variant = 'default' }: AIRoundTripProps) {
  const port = useData();
  const refresh = useRefreshSubject();
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const mounted = useRef(true);
  const lock = useRef(false);
  const [state, setState] = useState<State>({ step: 'idle' });
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [showPrompt, setShowPrompt] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (state.step !== 'idle') heading.current?.focus();
  }, [state.step]);

  async function run(task: () => Promise<void>) {
    if (lock.current || disabled) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    try { await task(); }
    catch (error) { if (mounted.current) setNotice(error instanceof Error ? error.message : '처리하지 못했습니다. 다시 시도해 주세요.'); }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  }

  function reset() {
    setState({ step: 'idle' });
    setAnswer('');
    setNotice('');
    setShowPrompt(false);
    setShowDebug(false);
    requestAnimationFrame(() => trigger.current?.querySelector('button')?.focus());
  }

  async function start() {
    await run(async () => {
      const finalInput = prepare ? await prepare() : input;
      if (!finalInput) return;
      const snap = await port.getSnapshot(finalInput.subjectId);
      const { request, text } = buildPrompt(finalInput, snap);
      await port.savePromptRequest(request);
      let manual = false;
      try { await navigator.clipboard.writeText(text); } catch { manual = true; }
      if (mounted.current) {
        setAnswer('');
        setShowPrompt(manual);
        setState({ step: 'copied', request, prompt: text, manual });
      }
    });
  }

  async function requestIssue(request: PromptRequest): Promise<Issue | null> {
    const saved = await port.getPromptRequest(request.requestId);
    if (!saved) return { path: 'requestId', message: '요청 기록이 없거나 만료되었습니다. 프롬프트를 새로 복사해 주세요.' };
    if (saved.subjectId !== input.subjectId || request.subjectId !== input.subjectId)
      return { path: 'requestId', message: '다른 과목의 요청입니다. 현재 과목에서 프롬프트를 새로 복사해 주세요.' };
    if (saved.action !== request.action || saved.createdAt !== request.createdAt)
      return { path: 'requestId', message: '요청 기록이 변경되었습니다. 프롬프트를 새로 복사해 주세요.' };
    const jobs = await port.listApplyJobs(request.subjectId);
    if (jobs.some(job => job.requestId === request.requestId))
      return { path: 'requestId', message: '이미 사용한 요청입니다. 다시 생성하려면 프롬프트를 새로 복사해 주세요.' };
    return null;
  }

  async function validate(text: string, pending: Pending) {
    const issue = await requestIssue(pending.request);
    if (issue) { if (mounted.current) setState({ ...pending, step: 'rejected', errors: [issue] }); return; }
    try {
      const result = parsePayload(text, pending.request);
      if (!mounted.current) return;
      if (!result.ok) {
        setState({
          ...pending,
          step: result.errors.some(error => error.path === 'requestId') ? 'rejected' : 'invalid',
          errors: result.errors,
        });
        return;
      }
      // 코어의 병합 검사를 미리 실행해 저장 전에 잘못된 참조도 보여 준다.
      planApply(result.payload, pending.request, await port.getSnapshot(pending.request.subjectId));
      if (mounted.current) setState({ ...pending, step: 'ready', payload: result.payload, summary: result.summary });
    } catch (error) {
      if (mounted.current) setState({
        ...pending,
        step: 'invalid',
        errors: [{ path: '답변 구조·적용 계획', message: error instanceof ApplyError ? error.message : '답변 구조를 읽지 못했습니다. AI에 현재 프롬프트로 JSON 답변을 다시 요청해 주세요.' }],
      });
    }
  }

  async function generate(ready: Extract<State, { step: 'ready' }>) {
    await run(async () => {
      const issue = await requestIssue(ready.request);
      if (issue) { setState({ ...ready, step: 'rejected', errors: [issue] }); return; }
      const snap = await port.getSnapshot(ready.request.subjectId);
      const plan = planApply(ready.payload, ready.request, snap);
      // 그림 확인·업로드 같은 앞단계가 취소되면 반영하지 않고 ready에 머문다
      if (beforeApply && !(await beforeApply(plan))) return;
      const job = await port.applyPlan(plan);
      if (mounted.current) setState({ step: 'applied', job, figures: plan.figures.length });
      // 저장 성공 뒤 갱신 실패가 재적용으로 이어지지 않게 성공 상태를 먼저 남긴다.
      await refresh(job.subjectId);
      if (mounted.current) onApplied?.(job);
    });
  }

  const pending = state.step !== 'idle' && state.step !== 'applied' ? state : null;
  return (
    <section ref={trigger} className="airt" aria-label="AI 왕복" aria-busy={busy} data-step={state.step}>
      {state.step === 'idle' ? <Button variant={variant} onClick={start} disabled={disabled || busy}>{busy ? '프롬프트 준비 중…' : label}</Button> : <>
        <h3 className="airt-heading" ref={heading} tabIndex={-1}>{titles[state.step]}</h3>
        <ol className="airt-steps" aria-label="진행 단계">
          {['프롬프트 복사', '답변 검증', '생성·반영'].map((text, index) => <li key={text} aria-current={(state.step === 'applied' ? 2 : state.step === 'copied' ? 0 : 1) === index ? 'step' : undefined}>{index + 1}. {text}</li>)}
        </ol>
      </>}
      {pending && <>
        <p className="airt-help">{pending.manual ? '자동 복사에 실패했습니다. 아래 프롬프트를 선택한 뒤 Ctrl+C 또는 ⌘C로 복사해 주세요.' : '프롬프트를 복사했습니다. 내 AI에 붙여넣고, 받은 답변 전체를 가져오세요.'}</p>
        <div className="airt-prompt">
          <Button size="small" aria-expanded={showPrompt} aria-controls={`${id}-prompt`} onClick={() => setShowPrompt(value => !value)}>프롬프트 직접 복사</Button>
          <div id={`${id}-prompt`} hidden={!showPrompt}>
            <label className="airt-label">복사할 프롬프트<textarea readOnly value={pending.prompt} rows={7} onFocus={event => event.currentTarget.select()} /></label>
          </div>
        </div>
        <form className="airt-form" onSubmit={event => { event.preventDefault(); void run(() => validate(answer, pending)); }}>
          <label className="airt-label" htmlFor={`${id}-answer`}>AI 답변 전체<textarea id={`${id}-answer`} className="airt-input" value={answer} rows={6} disabled={busy || disabled} aria-invalid={state.step === 'invalid' || state.step === 'rejected'} aria-describedby={state.step === 'invalid' || state.step === 'rejected' ? `${id}-errors` : undefined} onChange={event => { setAnswer(event.target.value); if (state.step !== 'copied') setState({ ...pending, step: 'copied' }); }} placeholder="AI가 돌려준 JSON 또는 답변 전체를 붙여넣으세요." /></label>
          {(state.step === 'invalid' || state.step === 'rejected') && <ul id={`${id}-errors`} className="airt-errors" role="alert">{state.errors.map((error, index) => <li key={index}><strong>{error.path || '답변 전체'}</strong>: {error.message}</li>)}</ul>}
          {state.step === 'ready' && <div className="airt-preview" role="status"><strong>검증을 통과했습니다</strong><p>{state.summary}</p><span>생성하기를 누르면 현재 과목에 반영됩니다.</span>{state.payload.action === 'UPSERT_SKELETON' && !!state.payload.figures?.length && <p>그림 위치 {state.payload.figures.length}개를 포함합니다. 생성하기를 누르면 강의노트에서 그림 영역을 확인한 뒤 반영합니다.</p>}</div>}
          <div className="airt-actions">
            {state.step === 'ready' ? <Button variant="primary" disabled={busy || disabled} onClick={() => generate(state)}>{busy ? '반영 중…' : '✨ 생성하기'}</Button> : <Button type="submit" variant="primary" disabled={!answer.trim() || busy || disabled}>{busy ? '검증 중…' : '답변 검증하기'}</Button>}
            {state.step === 'rejected' && <Button disabled={busy || disabled} onClick={start}>새 프롬프트 복사</Button>}
            <Button variant="ghost" disabled={busy} onClick={reset}>취소</Button>
          </div>
        </form>
        {import.meta.env.DEV && <div className="airt-debug">
          <Button size="small" aria-expanded={showDebug} aria-controls={`${id}-fixtures`} onClick={() => setShowDebug(value => !value)}>개발용 답변 예시</Button>
          <div id={`${id}-fixtures`} hidden={!showDebug}>
            <p className="airt-help">샘플 과목의 목차를 참조합니다. 요청 번호만 현재 요청에 맞춥니다.</p>
            <div className="airt-fixtures">{Object.entries(fixtures).filter(([path]) => path.includes(`/${folders[pending.request.action]}/`) && /\/(valid|invalid)-/.test(path)).map(([path, load]) => <Button key={path} size="small" disabled={busy || disabled} onClick={() => run(async () => {
              const text = (await load()).replaceAll('rq_fixture', pending.request.requestId);
              if (mounted.current) setAnswer(text);
              await validate(text, pending);
            })}>{path.split('/').at(-1)}</Button>)}</div>
          </div>
        </div>}
      </>}
      {state.step === 'applied' && <>
        <p className="airt-help" role="status">반영을 완료했습니다.{state.figures > 0 && ` 그림 ${state.figures}개를 함께 넣었습니다.`}</p>
        <div className="airt-actions"><Button disabled={busy || disabled} onClick={() => run(async () => { await port.undoApplyJob(state.job.id); if (mounted.current) reset(); await refresh(state.job.subjectId); })}>{busy ? '되돌리는 중…' : '되돌리기'}</Button><Button variant="ghost" disabled={busy} onClick={reset}>닫기</Button></div>
      </>}
      {notice && <p className="airt-errors" role="alert">{notice}</p>}
    </section>
  );
}
