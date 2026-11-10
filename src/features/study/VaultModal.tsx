/**
 * 🪄 마술봉 — 사용자는 세 가지만 순서대로 한다.
 *   ① 파일 넣기: 무엇이든 끌어다 놓으면 사이트가 강의노트 / 수업 기록(날짜)으로 나눈다
 *   ② 프롬프트 복사: 아직 반영 안 된 강의노트·수업 기록 + 문제 없는 단원이 한 프롬프트에 다 들어간다
 *   ③ 답 붙여넣기: 형식을 검사하고 [✨ 구조에 맞춰 반영하기] → 담겼던 자료·기록은 "반영됨"
 * 너무 길면 사이트가 나눠서 ②③을 몇 번 반복하게 한다.
 */
import { useMemo, useRef, useState, type DragEvent } from 'react';
import { ArrowLeftRight, Trash2, Upload } from 'lucide-react';
import { buildTextPrompt, clockNow, localDate, planFromText, quizUnits, unitsInScope, buildTree, MATERIAL_TEXT_LIMIT, type TextIssue, type TextSummary } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { AIApplyJob, Id, LectureSession, Material, SubjectSnapshot } from '../../types/schema';
import { Button, Chip, Modal, useToast } from '../../ui';
import { charCount, classifyText, extractFile, isSparse } from './extract';

const AI_LINKS = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/new' },
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
];
/** 한 번에 담을 수업 기록 글자 상한 (강의노트는 MATERIAL_TEXT_LIMIT) */
const LECTURE_TEXT_LIMIT = 40_000;

const hasContent = (l: LectureSession) => !!(l.transcriptText.trim() || l.liveScratchpad.trim());
const lectureChars = (l: LectureSession) => l.transcriptText.length + l.liveScratchpad.length;

/** 이번 복사에 담을 묶음: 대기 중인 것을 앞에서부터 한도까지 */
function nextBatch(snap: SubjectSnapshot) {
  const mats = snap.materials.filter((m) => !m.appliedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const lecs = snap.lectures.filter((l) => !l.appliedAt && hasContent(l)).sort((a, b) => a.date.localeCompare(b.date));
  const pick = <T,>(items: T[], size: (t: T) => number, limit: number) => {
    const out: T[] = [];
    let used = 0;
    for (const it of items) {
      if (out.length && used + size(it) > limit) break;
      out.push(it);
      used += size(it);
    }
    return out;
  };
  const materials = pick(mats, (m) => charCount(m.pages), MATERIAL_TEXT_LIMIT);
  const lectures = pick(lecs, lectureChars, LECTURE_TEXT_LIMIT);
  return { materials, lectures, remaining: mats.length - materials.length + lecs.length - lectures.length };
}

export function VaultModal({ snap, onClose }: { snap: SubjectSnapshot; focusDate?: string; onClose: () => void }) {
  return (
    <Modal open title="🪄 마술봉" onClose={onClose}>
      <div className="magic">
        <FilesStep snap={snap} />
        <RoundTrip snap={snap} />
      </div>
      <div className="ui-modal-actions"><Button variant="primary" onClick={onClose}>닫기</Button></div>
    </Modal>
  );
}

// ① 파일 넣기 ────────────────────────────────────────────────

function FilesStep({ snap }: { snap: SubjectSnapshot }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [openId, setOpenId] = useState<Id | null>(null);
  const subjectId = snap.subject.id;
  const today = localDate(clockNow());

  async function add(files: FileList | File[] | null) {
    for (const file of Array.from(files ?? [])) {
      if (!/\.(pdf|txt|md)$/i.test(file.name)) { toast(`${file.name}: PDF나 .txt만 넣을 수 있어요.`, 'error'); continue; }
      setBusy(`${file.name} 읽는 중…`);
      try {
        const { pageCount, pages } = await extractFile(file);
        const text = pages.map((p) => p.text).join('\n');
        const kind = /\.pdf$/i.test(file.name) ? { kind: 'material' as const } : classifyText(file.name, text, today);
        if (kind.kind === 'lecture') {
          await port.saveLectureSession({ subjectId, date: kind.date, liveScratchpad: '', transcriptText: text });
        } else {
          await port.createMaterial({ subjectId, name: file.name, kind: /\.pdf$/i.test(file.name) ? 'slides' : 'textbook', pageCount, pages, file });
          if (isSparse({ name: file.name, pageCount, pages })) toast(`${file.name}: 글자가 거의 없는 스캔본이에요. 복사할 때 원본을 내려받아 AI에 첨부하게 안내할게요.`);
        }
        await refresh(subjectId);
      } catch (e) {
        toast(`${file.name}: ${e instanceof Error ? e.message : '넣지 못했어요.'}`, 'error');
      }
    }
    setBusy(null);
  }

  async function memo() {
    const lec = await port.saveLectureSession({ subjectId, date: today, liveScratchpad: '', transcriptText: '' });
    await refresh(subjectId);
    setOpenId(lec.id);
  }

  // 잘못 나뉜 것을 한 번에 바꾼다 (원본 파일은 강의노트에만 있다)
  async function toLecture(m: Material) {
    const text = (m.pages ?? []).map((p) => p.text).join('\n');
    await port.saveLectureSession({ subjectId, date: classifyText(m.name, text, today).kind === 'lecture' ? (classifyText(m.name, text, today) as { date: string }).date : today, liveScratchpad: '', transcriptText: text });
    await port.deleteMaterial(m.id);
    await refresh(subjectId);
  }
  async function toMaterial(l: LectureSession) {
    const text = [l.transcriptText, l.liveScratchpad].filter((t) => t.trim()).join('\n\n');
    await port.createMaterial({ subjectId, name: `${l.date} 자료.txt`, kind: 'textbook', pageCount: 1, pages: [{ page: 1, text }] });
    await port.deleteLectureSession(l.id);
    await refresh(subjectId);
  }
  async function removeMaterial(m: Material) {
    if (!window.confirm(`'${m.name}'을 지울까요? 이미 만든 목차·개념은 그대로 남아요.`)) return;
    await port.deleteMaterial(m.id);
    await refresh(subjectId);
  }

  const lectures = [...snap.lectures].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="magic-step">
      <h3><span>1</span>파일 넣기 <em>강의노트 PDF · 교재 · 녹음 전사본 · 메모 — 사이트가 알아서 나눠요</em></h3>
      <div
        className={`vault-drop ${over ? 'over' : ''}`}
        onDragOver={(e: DragEvent) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e: DragEvent) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}
      >
        {busy ? <span role="status">{busy}</span> : <span>여기에 파일을 한꺼번에 끌어다 놓으세요</span>}
        <span className="vault-drop-btns">
          <Button size="small" onClick={() => input.current?.click()} disabled={!!busy}><Upload size={14} aria-hidden />파일 고르기</Button>
          <Button size="small" variant="ghost" onClick={() => void memo()}>✏️ 오늘 메모 쓰기</Button>
        </span>
        <input ref={input} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
      </div>

      {(snap.materials.length > 0 || lectures.length > 0) && (
        <ul className="vault-list">
          {snap.materials.map((m) => (
            <li key={m.id} className="vault-item">
              <span className="vault-kind">📄 강의노트</span>
              <span className="vault-name">{m.name}</span>
              <span className="muted">{m.pageCount}쪽 · {charCount(m.pages).toLocaleString()}자</span>
              {isSparse(m) && <Chip tone="warn">스캔본</Chip>}
              {m.appliedAt ? <Chip tone="ok">✓ 반영됨</Chip> : <Chip tone="accent">대기</Chip>}
              <span className="vault-tools">
                <button title="수업 기록으로 바꾸기" aria-label={`${m.name} 수업 기록으로 바꾸기`} onClick={() => void toLecture(m)}><ArrowLeftRight size={14} aria-hidden /></button>
                <button aria-label={`${m.name} 지우기`} onClick={() => void removeMaterial(m)}><Trash2 size={14} aria-hidden /></button>
              </span>
            </li>
          ))}
          {lectures.map((l) => (
            <LectureRow key={l.id} lec={l} open={openId === l.id} onToggle={() => setOpenId(openId === l.id ? null : l.id)} onSwap={() => void toMaterial(l)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function LectureRow({ lec, open, onToggle, onSwap }: { lec: LectureSession; open: boolean; onToggle: () => void; onSwap: () => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [memo, setMemo] = useState(lec.liveScratchpad);
  const [transcript, setTranscript] = useState(lec.transcriptText);
  const [date, setDate] = useState(lec.date);
  const dirty = memo !== lec.liveScratchpad || transcript !== lec.transcriptText || date !== lec.date;

  async function save() {
    if (!dirty) return;
    try { await port.saveLectureSession({ id: lec.id, subjectId: lec.subjectId, date, liveScratchpad: memo, transcriptText: transcript }); await refresh(lec.subjectId); }
    catch { toast('기록을 저장하지 못했어요.', 'error'); }
  }
  async function remove() {
    if (!window.confirm(`${lec.date} 기록을 지울까요?`)) return;
    await port.deleteLectureSession(lec.id);
    await refresh(lec.subjectId);
  }

  return (
    <li className={`vault-item lec ${open ? 'open' : ''}`}>
      <button className="vault-lec-head" aria-expanded={open} onClick={onToggle}>
        <span className="vault-kind">🎙 수업 기록</span>
        <strong>{lec.date}</strong>
        <span className="muted">{lectureChars(lec).toLocaleString()}자</span>
        {lec.appliedAt ? <Chip tone="ok">✓ 반영됨</Chip> : hasContent(lec) ? <Chip tone="accent">대기</Chip> : <Chip>비어 있음</Chip>}
      </button>
      <span className="vault-tools">
        <button title="강의노트로 바꾸기" aria-label={`${lec.date} 기록을 강의노트로 바꾸기`} onClick={onSwap}><ArrowLeftRight size={14} aria-hidden /></button>
        <button aria-label={`${lec.date} 기록 지우기`} onClick={() => void remove()}><Trash2 size={14} aria-hidden /></button>
      </span>
      {open && (
        <div className="vault-lec-body">
          <label className="ui-field">날짜<input type="date" value={date} onChange={(e) => setDate(e.target.value)} onBlur={() => void save()} /></label>
          <label className="ui-field">라이브 메모<textarea className="ui-input" rows={3} value={memo} placeholder="수업 중에 막 적은 메모" onChange={(e) => setMemo(e.target.value)} onBlur={() => void save()} /></label>
          <label className="ui-field">녹음 전사본<textarea className="ui-input" rows={5} value={transcript} placeholder="전사본을 붙여 넣으세요" onChange={(e) => setTranscript(e.target.value)} onBlur={() => void save()} /></label>
        </div>
      )}
    </li>
  );
}

// ② 프롬프트 복사 · ③ 답 붙여넣기 ─────────────────────────────

type Batch = { materialIds: Id[]; lectureIds: Id[] };
type Ready = { text: string; summary: TextSummary; warnings: TextIssue[] };

function RoundTrip({ snap }: { snap: SubjectSnapshot }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const [perUnit, setPerUnit] = useState(1);
  const [formats, setFormats] = useState<string[]>(['5지선다', 'OX']);
  const [copied, setCopied] = useState<Batch | null>(null);
  const [manual, setManual] = useState('');
  const [downloaded, setDownloaded] = useState<string[]>([]);
  const [answer, setAnswer] = useState('');
  const [errors, setErrors] = useState<TextIssue[]>([]);
  const [ready, setReady] = useState<Ready | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState<{ job: AIApplyJob; summary: TextSummary } | null>(null);
  const [notice, setNotice] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);

  const batch = useMemo(() => nextBatch(snap), [snap]);
  const noQuiz = useMemo(() => {
    const covered = new Set(snap.quizzes.filter((q) => !q.retired).flatMap(quizUnits));
    return unitsInScope(buildTree(snap.nodes)).filter((u) => !covered.has(u.id)).length;
  }, [snap]);
  const nothing = !batch.materials.length && !batch.lectures.length && (perUnit === 0 || noQuiz === 0);
  const lectureOnlyNoTree = !snap.nodes.length && !batch.materials.length && batch.lectures.length > 0;
  // 붙여넣은 답이 반영 완료로 바꿀 자료·기록: 복사했던 묶음, 없으면 지금 묶음
  const target: Batch = copied ?? { materialIds: batch.materials.map((m) => m.id), lectureIds: batch.lectures.map((l) => l.id) };
  const opts = { materialIds: target.materialIds, lectureSessionIds: target.lectureIds };

  async function copy() {
    const sparse = batch.materials.filter(isSparse);
    const text = buildTextPrompt({
      mode: 'auto',
      materials: batch.materials.map((m) => ({ name: m.name, pages: m.pages ?? [] })),
      attached: sparse.length > 0,
      lectures: batch.lectures.map((l) => ({ date: l.date, transcript: l.transcriptText, memo: l.liveScratchpad })),
      quizPerUnit: perUnit,
      quizFormats: formats,
    }, snap);
    const timeout = new Promise<boolean>((r) => window.setTimeout(() => r(false), 1500));
    const ok = await Promise.race([navigator.clipboard.writeText(text).then(() => true, () => false), timeout]);
    setManual(ok ? '' : text);
    setCopied({ materialIds: batch.materials.map((m) => m.id), lectureIds: batch.lectures.map((l) => l.id) });
    setApplied(null);
    // 스캔본은 글자로 부족하니 원본을 내려받아 AI 창에 끌어다 놓게 한다
    const got: string[] = [];
    for (const m of sparse) {
      const url = await port.getMaterialFileUrl(m);
      if (!url) continue;
      const a = document.createElement('a');
      a.href = url;
      a.download = m.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      got.push(m.name);
    }
    setDownloaded(got);
  }

  function check(text: string) {
    setAnswer(text);
    setReady(null);
    if (!text.trim()) { setErrors([]); return; }
    const r = planFromText(text, snap, 'auto', undefined, opts);
    if (!r.ok) { setErrors(r.errors); return; }
    setErrors([]);
    // 형식은 맞는데 빠진 것: 준 자료가 반영되지 않은 듯하면 알린다
    const warnings = [...r.warnings];
    if (target.materialIds.length && r.summary.newNodes === 0) warnings.push({ line: 0, message: '강의노트를 줬는데 새 단원이 하나도 없어요. 답이 잘리지 않았는지 확인해 주세요.' });
    if (target.lectureIds.length && r.summary.updatedUnits + r.summary.newUnits === 0) warnings.push({ line: 0, message: '수업 기록을 줬는데 보강된 단원이 없어요.' });
    setReady({ text, summary: r.summary, warnings });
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
      const fresh = await port.getSnapshot(snap.subject.id);
      const r = planFromText(ready.text, fresh, 'auto', undefined, opts);
      if (!r.ok) { setErrors(r.errors); setReady(null); return; }
      const job = await port.applyPlan(r.plan);
      await refresh(snap.subject.id);
      setApplied({ job, summary: r.summary });
      setReady(null);
      setAnswer('');
      setCopied(null);
      setDownloaded([]);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '반영하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!applied) return;
    setBusy(true);
    try { await port.undoApplyJob(applied.job.id); await refresh(snap.subject.id); setApplied(null); }
    catch (e) { setNotice(e instanceof Error ? e.message : '되돌리지 못했어요.'); }
    finally { setBusy(false); }
  }

  const contents = [
    batch.materials.length && `강의노트 ${batch.materials.length}`,
    batch.lectures.length && `수업 기록 ${batch.lectures.length}`,
    perUnit > 0 && noQuiz > 0 && `문제 없는 단원 ${noQuiz}`,
  ].filter(Boolean).join(' · ');

  return (
    <>
      <section className="magic-step">
        <h3><span>2</span>프롬프트 복사 <em>아직 반영 안 된 것이 전부 들어가요</em></h3>
        <div className="ai-quiz-opts">
          <span>문제도 같이</span>
          <select aria-label="단원마다 문제 수" value={perUnit} onChange={(e) => setPerUnit(Number(e.target.value))}>
            {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n ? `단원마다 ${n}개` : '만들지 않음'}</option>)}
          </select>
          {perUnit > 0 && ['OX', '3지선다', '5지선다', '단답'].map((f) => (
            <label key={f} className="ai-check"><input type="checkbox" checked={formats.includes(f)} onChange={(e) => setFormats(e.target.checked ? [...formats, f] : formats.filter((x) => x !== f))} />{f}</label>
          ))}
        </div>
        {lectureOnlyNoTree ? (
          <p className="ai-blocked">수업 기록만 있어요. 강의노트를 먼저 넣으면 목차를 만들면서 기록도 함께 반영해요.</p>
        ) : (
          <div className="ai-copy">
            <Button variant={copied ? 'default' : 'primary'} className="magic-copy" disabled={nothing || (perUnit > 0 && !formats.length && !batch.materials.length && !batch.lectures.length)} onClick={() => void copy()}>
              📋 {nothing ? '새로 넣은 것이 없어요' : `프롬프트 복사 · ${contents}`}
            </Button>
            {batch.remaining > 0 && <span className="muted">길어서 나눠요 — 이번 것을 반영하면 남은 {batch.remaining}개가 다음 복사에 들어가요</span>}
          </div>
        )}
        {copied && (
          <>
            <p className="ai-copied">{manual ? '자동 복사가 막혔어요. 아래 글을 직접 복사하세요.' : '복사했어요. AI를 열어 Ctrl+V 하세요.'}</p>
            <nav className="ai-links" aria-label="외부 AI 열기">
              {AI_LINKS.map((a) => <a key={a.name} href={a.url} target="_blank" rel="noopener noreferrer">🔗 {a.name} 열기</a>)}
            </nav>
            {downloaded.length > 0 && <p className="ai-attach">⬇️ 스캔본 원본 {downloaded.join(', ')}을 내려받았어요. AI 창에 끌어다 놓고 프롬프트를 붙여 넣으세요.</p>}
            {manual && <textarea className="ui-input ai-prompt" readOnly rows={5} value={manual} onFocus={(e) => e.currentTarget.select()} aria-label="복사할 프롬프트" />}
          </>
        )}
      </section>

      <section className="magic-step">
        <h3><span>3</span>답 붙여넣기 <em>형식을 바로 검사해요</em></h3>
        {applied ? (
          <div className="ai-done" role="status">
            <p className="ai-done-title">✓ 반영했어요</p>
            <p className="muted">{summaryText(applied.summary)}{applied.summary.slots > 0 && ' · 개념 Box의 점선 칸에 캡처를 Ctrl+V 하면 그림이 들어가요.'}{batch.materials.length + batch.lectures.length > 0 && ' · 남은 자료가 있어요 → ② 다시 복사'}</p>
            <div className="qp-row"><Button disabled={busy} onClick={() => void undo()}>{busy ? '되돌리는 중…' : '되돌리기'}</Button></div>
          </div>
        ) : ready ? (
          <div className="ai-ready">
            <Button variant="primary" className="ai-go" disabled={busy} onClick={() => void apply()}>{busy ? '반영하는 중…' : '✨ 구조에 맞춰 반영하기'}</Button>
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
              placeholder={'AI 답 전체를 여기에 Ctrl+V (또는 .txt를 끌어다 놓기)\n===NODE: 1.1.1 | 제목=== 으로 시작하는 답'}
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
        {notice && <p className="ai-errors" role="alert">{notice}</p>}
      </section>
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
