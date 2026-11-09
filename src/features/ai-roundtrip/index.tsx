/**
 * AI 왕복 컴포넌트 — 모든 AI 액션이 공유하는 계약 컴포넌트.
 * [L0 임시 구현] 흐름만 동작한다. C2가 상태 기계·디자인·디버그 메뉴를 완성한다. props(AIRoundTripProps)는 유지.
 */
import { useState } from 'react';
import type { AIRoundTripProps } from '../../app/contracts';
import { buildPrompt, parsePayload, planApply, ApplyError } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { AIApplyJob, AIMappingPayload, PromptRequest } from '../../types/schema';
import { Button, useToast } from '../../ui';
import './AIRoundTrip.css';

type State =
  | { step: 'idle' }
  | { step: 'copied'; request: PromptRequest; prompt: string; errors: { path: string; message: string }[] }
  | { step: 'ready'; request: PromptRequest; payload: AIMappingPayload; summary: string }
  | { step: 'applied'; job: AIApplyJob };

export function AIRoundTrip({ input, label, prepare, onApplied, disabled, variant = 'default' }: AIRoundTripProps) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [state, setState] = useState<State>({ step: 'idle' });
  const [busy, setBusy] = useState(false);

  async function start() {
    const finalInput = prepare ? await prepare() : input;
    if (!finalInput) return;
    const snap = await port.getSnapshot(finalInput.subjectId);
    const { request, text } = buildPrompt(finalInput, snap);
    await port.savePromptRequest(request);
    try {
      await navigator.clipboard.writeText(text);
      toast('프롬프트를 복사했습니다. 내 AI에 붙여넣으세요.');
    } catch {
      toast('자동 복사에 실패했습니다. 아래 프롬프트를 직접 복사하세요.', 'error');
    }
    setState({ step: 'copied', request, prompt: text, errors: [] });
  }

  function onAnswer(text: string, request: PromptRequest, prompt: string) {
    if (!text.trim()) return setState({ step: 'copied', request, prompt, errors: [] });
    const result = parsePayload(text, request);
    if (result.ok) setState({ step: 'ready', request, payload: result.payload, summary: result.summary });
    else setState({ step: 'copied', request, prompt, errors: result.errors });
  }

  async function generate(request: PromptRequest, payload: AIMappingPayload) {
    setBusy(true);
    try {
      const snap = await port.getSnapshot(request.subjectId);
      const plan = planApply(payload, request, snap);
      // TODO(L1): plan.figures는 D3(PDF 파이프라인)로 잘라 uploadAsset한 뒤 적용한다
      const job = await port.applyPlan(plan);
      await refresh(request.subjectId);
      setState({ step: 'applied', job });
      toast(plan.figures.length ? `반영했습니다. (그림 ${plan.figures.length}개는 PDF 연결 후 표시)` : '반영했습니다.');
      onApplied?.(job);
    } catch (e) {
      toast(e instanceof ApplyError || e instanceof Error ? e.message : '반영하지 못했습니다.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function undo(job: AIApplyJob) {
    await port.undoApplyJob(job.id);
    await refresh(job.subjectId);
    setState({ step: 'idle' });
    toast('되돌렸습니다.');
  }

  switch (state.step) {
    case 'idle':
      return (
        <Button variant={variant} onClick={start} disabled={disabled}>
          {label}
        </Button>
      );
    case 'copied':
      return (
        <div className="airt">
          <details className="airt-prompt">
            <summary>복사한 프롬프트 보기</summary>
            <textarea readOnly value={state.prompt} rows={8} onFocus={(e) => e.currentTarget.select()} />
          </details>
          <label className="airt-label">
            AI 답변을 여기에 붙여넣으세요
            <textarea
              className="airt-input"
              rows={3}
              autoFocus
              onChange={(e) => onAnswer(e.currentTarget.value, state.request, state.prompt)}
            />
          </label>
          {state.errors.length > 0 && (
            <ul className="airt-errors" role="alert">
              {state.errors.map((e, i) => (
                <li key={i}>
                  {e.path && <code>{e.path}</code>} {e.message}
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" size="small" onClick={() => setState({ step: 'idle' })}>
            취소
          </Button>
        </div>
      );
    case 'ready':
      return (
        <div className="airt">
          <Button variant="primary" onClick={() => generate(state.request, state.payload)} disabled={busy}>
            ✨ 생성하기
          </Button>
          <span className="airt-summary">{state.summary}</span>
          <Button variant="ghost" size="small" onClick={() => setState({ step: 'idle' })}>
            취소
          </Button>
        </div>
      );
    case 'applied':
      return (
        <div className="airt">
          <span>반영됨</span>
          <Button size="small" onClick={() => undo(state.job)}>
            되돌리기
          </Button>
          <Button variant="ghost" size="small" onClick={() => setState({ step: 'idle' })}>
            닫기
          </Button>
        </div>
      );
  }
}
