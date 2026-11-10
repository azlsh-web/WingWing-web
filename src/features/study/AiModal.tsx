/**
 * 1·2·3단계 프롬프트 조합기 — 자료 보관함에서 필요한 자료를 긁어모아 프롬프트 하나로 복사한다.
 *   🦴 목차 및 기본 개념 생성: 원초 자료 글자(스캔본이면 원본 PDF도 내려받아 첨부 안내)
 *   🪄 마술봉: 전체 목차·단원 요약/개념 + 그날 전사본·메모 → 반영하면 그날 기록이 "반영됨"
 *   ⚔️ 선택 범위 문제 생성: 미생성 단원만 / 기존 피해서 추가 / 덮어쓰기
 * 공통: 복사 → 🔗 ChatGPT·Claude·Gemini → 답 Ctrl+V(.txt 끌어놓기) → [✨ 구조에 맞춰 반영하기] → 되돌리기.
 */
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  buildTextPrompt,
  planFromText,
  unitsForTextPrompt,
  unitsInScope,
  buildTree,
  type QuizGenMode,
  type TextIssue,
  type TextMode,
  type TextSummary,
} from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { AIApplyJob, Id, SubjectSnapshot } from '../../types/schema';
import { Button, Modal } from '../../ui';
import { isSparse } from './extract';

const AI_LINKS = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/new' },
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
];
const TITLES: Record<TextMode, string> = { auto: '📋 한 번에 채우기', material: '🦴 목차 및 기본 개념 생성', lecture: '🪄 마술봉 — 수업 기록으로 보충', quiz: '⚔️ 선택 범위 문제 생성' };
const QUIZ_FORMATS = ['OX', '3지선다', '5지선다', '단답'];
const QUIZ_MODES: { id: QuizGenMode; label: string }[] = [
  { id: 'empty', label: '⚡ 미생성 단원만 채우기' },
  { id: 'append', label: '➕ 기존 문제 피해서 새 문제 추가' },
  { id: 'overwrite', label: '🔄 기존 문제 무시하고 새로 덮어쓰기' },
];

type Ready = { text: string; summary: TextSummary; warnings: TextIssue[] };

/** 문제 도전에서 새 문제를 만들 때 쓰는 창 (🦴·🪄는 자료 보관함 안에서 AiPanel로 바로 한다) */
export function AiModal({ onClose, ...props }: PanelProps & { onClose: () => void }) {
  return (
    <Modal open title={TITLES[props.task]} onClose={onClose}>
      <AiPanel {...props} onDone={onClose} />
    </Modal>
  );
}

type PanelProps = {
  snap: SubjectSnapshot;
  task: TextMode;
  initialQuizMode?: QuizGenMode;
  scopeId: Id | null;
  scopeLabel: string;
  /** 보관함에서 고른 자료·기록이 있으면 고르기 칸 없이 그것만 쓴다 */
  materialIds?: Id[];
  lectureId?: Id;
  onDone?: () => void;
};

/** 프롬프트 조합 + AI 왕복 패널. 창(모달) 안이든 보관함 안이든 그대로 끼워 쓴다 */
export function AiPanel({ snap, task, initialQuizMode, scopeId, scopeLabel, materialIds, lectureId: presetLecture, onDone }: PanelProps) {
  const port = useData();
  const refresh = useRefreshSubject();
  const tree = useMemo(() => buildTree(snap.nodes), [snap.nodes]);
  const scopeIds = scopeId ? [scopeId] : undefined;

  // 🦴 고를 원초 자료 (기본: 전부)
  const [picked, setPicked] = useState<Set<Id>>(() => new Set(materialIds ?? snap.materials.map((m) => m.id)));
  // 🪄 반영할 날짜 기록 (기본: 가장 오래된 대기 기록)
  const lectures = useMemo(() => [...snap.lectures].filter((l) => l.transcriptText.trim() || l.liveScratchpad.trim()).sort((a, b) => a.date.localeCompare(b.date)), [snap.lectures]);
  const [lectureId, setLectureId] = useState<Id | null>(() => presetLecture ?? (lectures.find((l) => !l.appliedAt) ?? lectures.at(-1))?.id ?? null);
  // ⚔️ 문제
  const [quizMode, setQuizMode] = useState<QuizGenMode>(initialQuizMode ?? 'empty');
  const [formats, setFormats] = useState<string[]>(['5지선다']);
  const [perUnit, setPerUnit] = useState(task === 'material' ? 0 : 2);

  const [copied, setCopied] = useState<'no' | 'yes' | 'manual'>('no');
  const [downloaded, setDownloaded] = useState<string[]>([]);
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

  const materials = snap.materials.filter((m) => picked.has(m.id));
  const sparse = materials.filter(isSparse);
  const lecture = lectures.find((l) => l.id === lectureId);
  const scopeUnits = unitsInScope(tree, scopeIds);
  const targetUnits = unitsForTextPrompt(snap, { mode: task, scopeNodeIds: scopeIds, quizMode });
  const scopeQuizCount = snap.quizzes.filter((q) => !q.retired && scopeUnits.some((u) => u.id === q.nodeId)).length;
  const replaceIn = task === 'quiz' && quizMode === 'overwrite' ? scopeUnits.map((u) => u.id) : undefined;
  const plannerOpts = { lectureSessionId: task === 'lecture' ? lecture?.id : undefined, replaceQuizzesIn: replaceIn };

  const blocked =
    task === 'material' ? (materials.length === 0 ? '보관함에 강의노트를 먼저 넣어 주세요.' : '') :
    task === 'lecture' ? (!lecture ? '보관함에 날짜별 수업 기록(전사본·메모)을 먼저 넣어 주세요.' : !tree.length ? '먼저 🦴 목차를 만들어 주세요.' : '') :
    !tree.length ? '먼저 🦴 목차를 만들어 주세요.' : targetUnits.length === 0 ? '범위에 문제를 낼 단원이 없어요. 다른 옵션을 골라 보세요.' : (perUnit > 0 && !formats.length ? '문제 형식을 하나 이상 골라 주세요.' : '');

  function changed() { setCopied('no'); setDownloaded([]); }

  async function copyPrompt() {
    const text = buildTextPrompt({
      mode: task,
      scopeNodeIds: scopeIds,
      materials: (task === 'lecture' ? [] : task === 'quiz' ? snap.materials : materials).map((m) => ({ name: m.name, pages: m.pages ?? [] })),
      attached: task === 'material' && sparse.length > 0,
      lecture: lecture ? { date: lecture.date, transcript: lecture.transcriptText, memo: lecture.liveScratchpad } : undefined,
      quizMode,
      quizFormats: formats,
      quizPerUnit: perUnit,
    }, snap);
    setPrompt(text);
    const timeout = new Promise<boolean>((r) => window.setTimeout(() => r(false), 1500));
    const ok = await Promise.race([navigator.clipboard.writeText(text).then(() => true, () => false), timeout]);
    setCopied(ok ? 'yes' : 'manual');
    // 스캔본: 글자로는 부족하니 원본을 내려받아 AI 창에 끌어다 놓게 한다
    if (task === 'material' && sparse.length) {
      const got: string[] = [];
      for (const m of sparse) {
        const url = await port.getMaterialFileUrl(m);
        if (!url) continue;
        const a = document.createElement('a');
        a.href = url;
        a.download = m.name;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        got.push(m.name);
      }
      setDownloaded(got);
    }
  }

  function check(text: string) {
    setAnswer(text);
    setReady(null);
    if (!text.trim()) { setErrors([]); return; }
    const r = planFromText(text, snap, task, undefined, plannerOpts);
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
      const r = planFromText(ready.text, fresh, task, undefined, plannerOpts);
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

  return (
    <>
      {applied ? (
        <div className="ai-done" role="status">
          <p className="ai-done-title">✓ 반영했어요</p>
          <p className="muted">
            {summaryText(applied.summary)}
            {task === 'lecture' && lecture && ` · ${lecture.date} 기록을 반영 완료로 바꿨어요`}
            {(applied.job.createdIds.retiredQuizzes?.length ?? 0) > 0 && ` · 기존 문제 ${applied.job.createdIds.retiredQuizzes!.length}개는 숨겼어요(풀이 기록은 보존)`}
            {applied.summary.slots > 0 && ' · 개념 Box의 점선 칸에 캡처를 Ctrl+V 하면 그림이 들어가요.'}
          </p>
          <div className="ui-modal-actions">
            <Button disabled={busy} onClick={() => void undo()}>{busy ? '되돌리는 중…' : '되돌리기'}</Button>
            {onDone && <Button variant="primary" onClick={onDone}>닫기</Button>}
          </div>
        </div>
      ) : (
        <div className="ai">
          <section className="ai-step">
            <h3><span>1</span>{task === 'quiz' ? '어떻게 만들까요?' : '프롬프트 복사'}</h3>

            {task === 'material' && !materialIds && (snap.materials.length ? (
              <ul className="ai-pick">
                {snap.materials.map((m) => (
                  <li key={m.id}>
                    <label>
                      <input type="checkbox" checked={picked.has(m.id)} onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(m.id); else n.delete(m.id); setPicked(n); changed(); }} />
                      {m.name} <span className="muted">{m.pageCount}쪽</span>
                      {isSparse(m) && <span className="ai-tag">스캔본 → 원본 첨부</span>}
                    </label>
                  </li>
                ))}
              </ul>
            ) : null)}

            {task === 'lecture' && !presetLecture && lectures.length > 0 && (
              <ul className="ai-pick">
                {lectures.map((l) => (
                  <li key={l.id}>
                    <label>
                      <input type="radio" name="lecture" checked={lectureId === l.id} onChange={() => { setLectureId(l.id); changed(); check(answer); }} />
                      <strong>{l.date}</strong> {l.appliedAt ? <span className="ai-tag ok">반영됨</span> : <span className="ai-tag">🪄 대기</span>}
                      <span className="muted">전사본 {l.transcriptText.length.toLocaleString()}자 · 메모 {l.liveScratchpad.length.toLocaleString()}자</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {task === 'lecture' && <p className="ai-hint">전체 목차와 단원별 요약·개념, 그날 전사본·메모를 한 프롬프트로 합쳐요. 바뀐 단원만 새 버전이 돼요.</p>}

            {task === 'quiz' && (
              <>
                <p className="ai-scope">범위: <strong>{scopeLabel}</strong> <span className="muted">— 1열 목차에서 고른 범위예요</span></p>
                <div className="ai-modes" role="radiogroup" aria-label="생성 방식">
                  {QUIZ_MODES.map((m) => (
                    <button key={m.id} role="radio" aria-checked={quizMode === m.id} onClick={() => { setQuizMode(m.id); changed(); }}>{m.label}</button>
                  ))}
                </div>
                <p className="ai-hint">
                  {quizMode === 'empty' && `문제가 0개인 단원 ${targetUnits.length}개만 담아요.`}
                  {quizMode === 'append' && `단원 ${targetUnits.length}개 전부 + 기존 문제 ${scopeQuizCount}개 지문을 담아 겹치지 않게 해요. 기존 문제는 그대로 둬요.`}
                  {quizMode === 'overwrite' && `반영하면 이 범위의 기존 문제 ${scopeQuizCount}개를 숨기고 새 문제로 바꿔요. 풀이 기록은 남고, 되돌리면 다시 살아나요.`}
                  {' '}원초 자료와 지금 개념 Box 내용도 함께 담아요.
                </p>
              </>
            )}

            {task !== 'lecture' && (
              <div className="ai-quiz-opts">
                <span>문제</span>
                {QUIZ_FORMATS.map((f) => (
                  <label key={f} className="ai-check">
                    <input type="checkbox" checked={formats.includes(f)} onChange={(e) => { setFormats(e.target.checked ? [...formats, f] : formats.filter((x) => x !== f)); changed(); }} />{f}
                  </label>
                ))}
                <select aria-label="단원마다 문제 수" value={perUnit} onChange={(e) => { setPerUnit(Number(e.target.value)); changed(); }}>
                  {(task === 'material' ? [0, 1, 2, 3] : [1, 2, 3, 5]).map((n) => <option key={n} value={n}>{n ? `단원마다 ${n}개` : '문제는 나중에'}</option>)}
                </select>
              </div>
            )}

            {blocked ? (
              <div className="ai-blocked">
                <span>{blocked}</span>

              </div>
            ) : (
              <div className="ai-copy">
                <Button variant={copied === 'no' ? 'primary' : 'default'} onClick={() => void copyPrompt()}>📋 {copied === 'no' ? '프롬프트 복사' : '다시 복사'}</Button>
                {copied === 'yes' && <span className="ai-copied">복사했어요. 아래 AI를 열어 Ctrl+V 하세요</span>}
              </div>
            )}
            {downloaded.length > 0 && <p className="ai-attach">⬇️ 원본 {downloaded.join(', ')}을 내려받았어요. AI 창에 이 파일을 끌어다 놓고 프롬프트를 붙여 넣으세요.</p>}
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
                <Button variant="primary" className="ai-go" disabled={busy} onClick={() => void apply()}>{busy ? '반영하는 중…' : '✨ 구조에 맞춰 반영하기'}</Button>
                <p className="ai-summary">{summaryText(ready.summary)}{quizMode === 'overwrite' && task === 'quiz' ? ` · 기존 문제 ${scopeQuizCount}개 교체` : ''}</p>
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
    </>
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
