/**
 * 모든 데이터 생성·보강의 입구: [📋 AI 프롬프트 받기 / .txt 등록].
 * ① 무엇을 할지 고르고 프롬프트 복사 → 🔗 외부 AI → ② 답(구분자 텍스트)을 붙여넣거나 .txt를 끌어다 놓으면
 * 바로 해석해서 [✨ N개 단원 및 문제 따다닥 반영하기]로 바뀐다 → 반영 → 되돌리기.
 */
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { buildTextPrompt, planFromText, type TextIssue, type TextMode, type TextSummary } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { AIApplyJob, Id, SubjectSnapshot } from '../../types/schema';
import { Button, Modal } from '../../ui';

const AI_LINKS = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/new' },
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
];
const MODES: { id: TextMode; label: string; hint: string }[] = [
  { id: 'material', label: '📄 강의노트로 새 단원', hint: 'AI 사이트에 강의노트 PDF(또는 사진)를 함께 첨부해요. 목차·설명·개념·문제와 그림 자리가 만들어져요.' },
  { id: 'lecture', label: '🎙 수업 기록으로 보강', hint: '녹음 전사본이나 수업 메모를 붙여 넣으면, 고른 범위의 설명·개념이 새 버전으로 보강돼요(예전 버전은 남아요).' },
  { id: 'quiz', label: '🧩 문제 더 만들기', hint: '고른 범위의 단원마다 문제를 더해요. 이미 있는 문제와 겹치지 않게 만들어요.' },
];
const QUIZ_FORMATS = ['OX', '3지선다', '5지선다', '단답'];

type Ready = { text: string; summary: TextSummary; warnings: TextIssue[] };

export function AiModal({ snap, scopeId, scopeLabel, initialMode, onClose }: {
  snap: SubjectSnapshot;
  scopeId: Id | null;
  scopeLabel: string;
  initialMode: TextMode;
  onClose: () => void;
}) {
  const port = useData();
  const refresh = useRefreshSubject();
  const empty = !snap.nodes.length;
  const [mode, setMode] = useState<TextMode>(empty ? 'material' : initialMode);
  const [transcript, setTranscript] = useState('');
  const [formats, setFormats] = useState<string[]>(['5지선다']);
  const [perUnit, setPerUnit] = useState(2);
  const [copied, setCopied] = useState<'no' | 'yes' | 'manual'>('no');
  const [prompt, setPrompt] = useState('');
  const [answer, setAnswer] = useState('');
  const [errors, setErrors] = useState<TextIssue[]>([]);
  const [ready, setReady] = useState<Ready | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState<{ job: AIApplyJob; summary: TextSummary } | null>(null);
  const [notice, setNotice] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const scopeIds = scopeId ? [scopeId] : undefined;
  const modeInfo = MODES.find((m) => m.id === mode)!;
  const needsTranscript = mode === 'lecture' && !transcript.trim();

  async function copyPrompt() {
    const text = buildTextPrompt({ mode, scopeNodeIds: mode === 'material' ? undefined : scopeIds, transcript, quizFormats: formats, quizPerUnit: perUnit }, snap);
    setPrompt(text);
    const timeout = new Promise<boolean>((r) => window.setTimeout(() => r(false), 1500));
    const ok = await Promise.race([navigator.clipboard.writeText(text).then(() => true, () => false), timeout]);
    setCopied(ok ? 'yes' : 'manual');
  }

  function check(text: string, m: TextMode = mode) {
    setAnswer(text);
    setReady(null);
    if (!text.trim()) { setErrors([]); return; }
    const r = planFromText(text, snap, m);
    if (r.ok) { setErrors([]); setReady({ text, summary: r.summary, warnings: r.warnings }); }
    else setErrors(r.errors);
  }

  async function readFile(file: File | null | undefined) {
    if (!file) return;
    if (!/\.(txt|md)$/i.test(file.name) && !file.type.startsWith('text/')) { setNotice('.txt 파일만 읽을 수 있어요.'); return; }
    check(await file.text());
  }

  async function apply() {
    if (!ready || busy) return;
    setBusy(true);
    setNotice('');
    try {
      // 그사이 바뀐 것이 있을 수 있어 최신 상태로 다시 계획한다
      const fresh = await port.getSnapshot(snap.subject.id);
      const r = planFromText(ready.text, fresh, mode);
      if (!r.ok) { setErrors(r.errors); setReady(null); return; }
      const job = await port.applyPlan(r.plan);
      await refresh(snap.subject.id);
      setApplied({ job, summary: r.summary });
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '반영하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!applied) return;
    setBusy(true);
    try { await port.undoApplyJob(applied.job.id); await refresh(snap.subject.id); setApplied(null); setReady(null); setAnswer(''); }
    catch (e) { setNotice(e instanceof Error ? e.message : '되돌리지 못했어요.'); }
    finally { setBusy(false); }
  }

  const s = ready?.summary;
  const units = s ? s.newUnits + s.updatedUnits : 0;
  const goLabel = s ? `✨ ${units ? `${units}개 단원` : ''}${units && s.quizzes ? ' 및 ' : ''}${s.quizzes ? `문제 ${s.quizzes}개` : ''}${!units && !s.quizzes ? '목차' : ''} 따다닥 반영하기` : '';

  return (
    <Modal open title="AI 프롬프트 받기 / .txt 등록" onClose={onClose}>
      {applied ? (
        <div className="ai-done" role="status">
          <p className="ai-done-title">✓ 반영했어요</p>
          <p className="muted">{summaryText(applied.summary)}{applied.summary.slots > 0 && ' · 개념 Box의 점선 칸에 캡처를 Ctrl+V 하면 그림이 들어가요.'}</p>
          <div className="ui-modal-actions">
            <Button disabled={busy} onClick={() => void undo()}>{busy ? '되돌리는 중…' : '되돌리기'}</Button>
            <Button variant="primary" onClick={onClose}>닫기</Button>
          </div>
        </div>
      ) : (
        <div className="ai">
          <section className="ai-step">
            <h3><span>1</span>무엇을 할까요?</h3>
            <div className="ai-modes" role="radiogroup" aria-label="할 일">
              {MODES.map((m) => (
                <button key={m.id} role="radio" aria-checked={mode === m.id} disabled={empty && m.id !== 'material'} onClick={() => { setMode(m.id); setCopied('no'); check(answer, m.id); }}>{m.label}</button>
              ))}
            </div>
            <p className="ai-hint">{modeInfo.hint}</p>
            {mode !== 'material' && <p className="ai-scope">범위: <strong>{scopeLabel}</strong> <span className="muted">— 창을 닫고 1열 목차에서 바꿀 수 있어요</span></p>}
            {mode === 'lecture' && (
              <textarea className="ui-input ai-transcript" rows={5} value={transcript} placeholder="녹음 전사본(클로바노트 등)이나 수업 중 메모를 붙여 넣으세요" onChange={(e) => { setTranscript(e.target.value); setCopied('no'); }} />
            )}
            {mode !== 'lecture' && (
              <div className="ai-quiz-opts">
                <span>문제</span>
                {QUIZ_FORMATS.map((f) => (
                  <label key={f} className="ai-check">
                    <input type="checkbox" checked={formats.includes(f)} onChange={(e) => { setFormats(e.target.checked ? [...formats, f] : formats.filter((x) => x !== f)); setCopied('no'); }} />{f}
                  </label>
                ))}
                <select aria-label="단원마다 문제 수" value={perUnit} onChange={(e) => { setPerUnit(Number(e.target.value)); setCopied('no'); }}>
                  {(mode === 'material' ? [0, 1, 2, 3] : [1, 2, 3, 5]).map((n) => <option key={n} value={n}>단원마다 {n}개</option>)}
                </select>
              </div>
            )}
            <div className="ai-copy">
              <Button variant={copied === 'no' ? 'primary' : 'default'} disabled={needsTranscript || (mode !== 'lecture' && perUnit > 0 && !formats.length)} onClick={() => void copyPrompt()}>
                📋 {copied === 'no' ? '프롬프트 복사' : '다시 복사'}
              </Button>
              {copied === 'yes' && <span className="ai-copied">복사했어요. AI를 열어 Ctrl+V 하세요{mode === 'material' && ' (강의노트 PDF도 첨부)'}</span>}
              {needsTranscript && <span className="muted ai-copied">수업 기록을 먼저 붙여 넣어 주세요</span>}
            </div>
            {copied !== 'no' && (
              <nav className="ai-links" aria-label="외부 AI 열기">
                {AI_LINKS.map((a) => <a key={a.name} href={a.url} target="_blank" rel="noopener noreferrer">🔗 {a.name} 열기</a>)}
              </nav>
            )}
            {copied === 'manual' && <textarea className="ui-input ai-prompt" readOnly rows={5} value={prompt} onFocus={(e) => e.currentTarget.select()} aria-label="복사할 프롬프트 — 자동 복사가 막혀 직접 복사해 주세요" />}
          </section>

          <section className="ai-step">
            <h3><span>2</span>AI 답 넣기</h3>
            {ready ? (
              <div className="ai-ready">
                <Button variant="primary" className="ai-go" disabled={busy} onClick={() => void apply()}>{busy ? '반영하는 중…' : goLabel}</Button>
                <p className="ai-summary">{summaryText(ready.summary)}</p>
                {ready.warnings.length > 0 && <ul className="ai-warn">{ready.warnings.map((w, i) => <li key={i}>{w.line > 0 && `${w.line}번째 줄: `}{w.message}</li>)}</ul>}
                <button className="ai-again" onClick={() => check('')}>다른 답 넣기</button>
              </div>
            ) : (
              <div
                className={`ai-drop ${over ? 'over' : ''}`}
                onDragOver={(e: DragEvent) => { e.preventDefault(); setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={(e: DragEvent) => { e.preventDefault(); setOver(false); void readFile(e.dataTransfer.files[0]); }}
              >
                <textarea
                  className={`ui-input ai-answer ${errors.length ? 'invalid' : ''}`}
                  rows={4}
                  value={answer}
                  placeholder={'AI 답 전체를 여기에 Ctrl+V 하거나, .txt 파일을 끌어다 놓으세요\n===NODE: 1.1.1 | 제목=== 으로 시작하는 답'}
                  onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t) { e.preventDefault(); check(t); } }}
                  onChange={(e) => { const v = e.target.value; setAnswer(v); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => check(v), 400); }}
                  aria-invalid={errors.length > 0}
                  aria-label="AI 답 붙여넣기"
                />
                <div className="ai-drop-row">
                  <button className="ai-file" onClick={() => fileInput.current?.click()}>📂 .txt 파일 고르기</button>
                  <input ref={fileInput} type="file" accept=".txt,.md,text/plain" hidden onChange={(e) => void readFile(e.target.files?.[0])} />
                </div>
                {errors.length > 0 && (
                  <ul className="ai-errors" role="alert">
                    {errors.slice(0, 6).map((e, i) => <li key={i}>{e.line > 0 && <code>{e.line}번째 줄</code>} {e.message}</li>)}
                    {errors.length > 6 && <li>외 {errors.length - 6}개</li>}
                  </ul>
                )}
              </div>
            )}
          </section>
          {notice && <p className="ai-errors" role="alert">{notice}</p>}
        </div>
      )}
    </Modal>
  );
}

function summaryText(s: TextSummary) {
  const parts = [
    s.newNodes && `새 목차 ${s.newNodes}개`,
    s.newUnits && `새 단원 ${s.newUnits}개`,
    s.updatedUnits && `보강 단원 ${s.updatedUnits}개`,
    s.quizzes && `문제 ${s.quizzes}개`,
    s.slots && `그림 자리 ${s.slots}개`,
  ].filter(Boolean);
  return parts.join(' · ') || '바뀌는 내용 없음';
}
