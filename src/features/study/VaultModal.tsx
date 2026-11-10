/**
 * 🪄 마술봉 — 사용자는 세 가지만 순서대로 한다. 그리고 매 단계 "무엇을 하는지 / 무엇이 됐는지"를 문장으로 본다.
 *   ① 파일 넣기: 보관함 5칸(교재 · 강의노트 · 기출 · 수업 전사본 · 기타)에 알맞게 넣는다
 *   ② 프롬프트 복사: 아직 반영 안 된 것이 전부 들어간다 (이번에 할 일을 문장으로 보여 준다)
 *   ③ 답 붙여넣기: 형식 검사 → [✨ 구조에 맞춰 반영하기] → 무엇이 생기고 바뀌었는지 목록(누르면 그 단원으로)
 * 문제는 여기서 만들지 않는다(학습 화면 3열 ⚔️ 문제 도전).
 */
import { useMemo, useRef, useState, type DragEvent } from 'react';
import { Trash2, Upload, X } from 'lucide-react';
import { buildTextPrompt, clockNow, localDate, planFromText, MATERIAL_TEXT_LIMIT, type TextIssue } from '../../core';
import { useQuery } from '@tanstack/react-query';
import { queryKeys, useData, useRefreshSubject } from '../../data/DataProvider';
import type { AIApplyJob, ApplyPlan, Id, LectureSession, Material, MaterialKind, SubjectSnapshot } from '../../types/schema';
import { Button, Chip, useToast } from '../../ui';
import { isSparse } from './extract';
import { dismissUpload, enqueueMaterials, useUploads } from './uploads';
import { AiLinks, PasteBox, copyText } from './paste';
import { collectFigures } from './zip';

/** 한 번에 담을 수업 기록 글자 상한 (강의노트·교재는 MATERIAL_TEXT_LIMIT) */
const LECTURE_TEXT_LIMIT = 40_000;
const BINS: { kind: MaterialKind; icon: string; label: string; hint: string }[] = [
  { kind: 'textbook', icon: '📘', label: '교재', hint: '목차·설명의 뼈대' },
  { kind: 'slides', icon: '📄', label: '강의노트', hint: '수업 슬라이드·판서' },
  { kind: 'past-exam', icon: '📝', label: '기출 (소스)', hint: '출제 경향 참고' },
];
const OTHER = { kind: 'other' as MaterialKind, icon: '📎', label: '기타', hint: '보충 자료' };

const hasContent = (l: LectureSession) => !!(l.transcriptText.trim() || l.liveScratchpad.trim());
const lectureChars = (l: LectureSession) => l.transcriptText.length + l.liveScratchpad.length;
const shortDate = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;

/** 파일 이름에서 날짜(2026-11-05, 20261105, 11월 5일, 1105)를 찾는다 */
function dateFromName(name: string, today: string): string {
  const p = (n: string | number) => String(n).padStart(2, '0');
  let m = /(20\d{2})[-._년 ]?\s*(\d{1,2})[-._월 ]?\s*(\d{1,2})/.exec(name);
  if (m) return `${m[1]}-${p(m[2]!)}-${p(m[3]!)}`;
  m = /(\d{1,2})월\s*(\d{1,2})일/.exec(name);
  if (m) return `${today.slice(0, 4)}-${p(m[1]!)}-${p(m[2]!)}`;
  m = /(?:^|\D)(0[1-9]|1[0-2])([0-3]\d)(?:\D|$)/.exec(name);
  if (m) return `${today.slice(0, 4)}-${m[1]}-${m[2]}`;
  return today;
}

type MatPart = { m: Material; from: number; through: number; done: boolean };

/**
 * 이번 복사에 담을 묶음: 대기 중인 것을 앞에서부터 한도까지.
 * 큰 교재는 쪽 범위로 나눈다(어디까지 반영했는지는 appliedThrough) — 다음 복사가 그다음 쪽부터 이어 담는다.
 */
function nextBatch(snap: SubjectSnapshot) {
  const mats = snap.materials.filter((m) => !m.appliedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const lecs = snap.lectures.filter((l) => !l.appliedAt && hasContent(l)).sort((a, b) => a.date.localeCompare(b.date));
  const parts: MatPart[] = [];
  let budget = MATERIAL_TEXT_LIMIT;
  for (const m of mats) {
    const chars = m.pageChars ?? [];
    const from = (m.appliedThrough ?? 0) + 1;
    let through = from - 1;
    while (through < m.pageCount && (through < from || budget - (chars[through] ?? 0) >= 0)) {
      budget -= chars[through] ?? 0;
      through++;
    }
    if (through < from) break;
    parts.push({ m, from, through, done: through >= m.pageCount });
    if (through < m.pageCount || budget <= 0) break;
  }
  const lectures: LectureSession[] = [];
  let used = 0;
  for (const l of lecs) {
    if (lectures.length && used + lectureChars(l) > LECTURE_TEXT_LIMIT) break;
    lectures.push(l);
    used += lectureChars(l);
  }
  const leftPages = mats.reduce((n, m) => n + m.pageCount - (m.appliedThrough ?? 0), 0) - parts.reduce((n, p) => n + p.through - p.from + 1, 0);
  return { parts, lectures, leftPages, leftLectures: lecs.length - lectures.length };
}

/** 오른쪽 위 🪄를 누르면 3열에 펼쳐진다 (학습 화면을 가리지 않게 팝업 대신) */
export function MagicPanel({ snap, onClose, onGo }: { snap: SubjectSnapshot; onClose: () => void; onGo: (nodeId: Id) => void }) {
  return (
    <section className="magic" aria-label="마술봉">
      <header className="qp-head">
        <div className="qp-title"><strong>🪄 마술봉</strong><span className="muted">① 넣기 → ② 복사 → ③ 붙여넣기</span></div>
        <Button size="small" variant="ghost" aria-label="닫기" onClick={onClose}><X size={16} aria-hidden /></Button>
      </header>
      <FilesStep snap={snap} />
      <RoundTrip snap={snap} onGo={onGo} />
      <History snap={snap} />
    </section>
  );
}

// ① 파일 넣기 ────────────────────────────────────────────────

function FilesStep({ snap }: { snap: SubjectSnapshot }) {
  return (
    <section className="magic-step">
      <h3><span>1</span>파일 넣기 <em>알맞은 칸에 끌어다 놓으세요 (PDF·.txt)</em></h3>
      <div className="bins">
        {BINS.map((b) => <MaterialBin key={b.kind} snap={snap} bin={b} />)}
        <LectureBin snap={snap} />
        <MaterialBin snap={snap} bin={OTHER} />
      </div>
    </section>
  );
}

function useDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true); },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); onFiles(Array.from(e.dataTransfer.files)); },
    },
  };
}

function MaterialBin({ snap, bin }: { snap: SubjectSnapshot; bin: typeof OTHER }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const items = snap.materials.filter((m) => m.kind === bin.kind);
  const allJobs = useUploads(snap.subject.id).filter((j) => j.kind === bin.kind);
  const jobs = allJobs.filter((j) => j.status !== 'done');

  function add(files: File[]) {
    const ok = files.filter((f) => /\.(pdf|txt|md)$/i.test(f.name));
    files.filter((f) => !ok.includes(f)).forEach((f) => toast(`${f.name}: PDF나 .txt만 넣을 수 있어요.`, 'error'));
    // 창을 닫아도 계속 읽는다 (대기열은 화면과 따로 돈다)
    if (ok.length) enqueueMaterials(port, refresh, snap.subject.id, bin.kind, ok);
  }
  async function remove(m: Material) {
    if (!window.confirm(`'${m.name}'을 지울까요? 이미 만든 목차·개념은 그대로 남아요.`)) return;
    await port.deleteMaterial(m.id);
    await refresh(snap.subject.id);
  }
  const drop = useDrop(add);

  return (
    <div className={`bin ${drop.over ? 'over' : ''}`} {...drop.props} data-kind={bin.kind}>
      <header className="bin-head">
        <strong>{bin.icon} {bin.label}</strong>
        <span className="muted">{bin.hint}</span>
        <button className="bin-add" onClick={() => input.current?.click()} aria-label={`${bin.label}에 파일 넣기`}><Upload size={14} aria-hidden /></button>
        <input ref={input} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" multiple hidden onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      </header>
      {items.length === 0 && !jobs.length && <p className="bin-empty">여기에 끌어다 놓기</p>}
      <ul className="bin-list">
        {jobs.map((j) => (
          <li key={j.id} className={`bin-job ${j.status}`}>
            <span className="vault-name" title={j.name}>{j.name}</span>
            {j.status === 'error'
              ? <><span className="ai-errors">{j.error}</span><button className="bin-del" aria-label="알림 지우기" onClick={() => dismissUpload(j.id)}>✕</button></>
              : <span className="muted">{j.status === 'waiting' ? '차례 기다리는 중' : j.status === 'saving' ? '저장하는 중…' : `글자 뽑는 중 ${j.page ?? 0}/${j.total ?? '?'}쪽`}</span>}
            {j.status === 'reading' && j.total ? <progress max={j.total} value={j.page ?? 0} /> : null}
          </li>
        ))}
        {items.map((m) => {
          const note = allJobs.find((j) => j.status === 'done' && j.name === m.name)?.note;
          return (
            <li key={m.id}>
              <span className="vault-name" title={m.name}>{m.name}</span>
              <span className="muted">{m.pageCount}쪽</span>
              {isSparse(m) && <Chip tone="warn">스캔본</Chip>}
              {!m.storagePath && /\.pdf$/i.test(m.name) && <Chip>원본 미보관</Chip>}
              {m.appliedAt ? <Chip tone="ok">✓ 반영됨</Chip> : m.appliedThrough ? <Chip tone="accent">{m.appliedThrough}/{m.pageCount}쪽 반영</Chip> : <Chip tone="accent">대기</Chip>}
              <button className="bin-del" aria-label={`${m.name} 지우기`} onClick={() => void remove(m)}><Trash2 size={13} aria-hidden /></button>
              {note && <span className="bin-note">{note}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function LectureBin({ snap }: { snap: SubjectSnapshot }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [openId, setOpenId] = useState<Id | null>(null);
  const today = localDate(clockNow());
  const items = [...snap.lectures].sort((a, b) => b.date.localeCompare(a.date));

  async function add(files: File[]) {
    for (const file of files) {
      if (!/\.(txt|md)$/i.test(file.name)) { toast(`${file.name}: 전사본은 .txt로 넣어 주세요.`, 'error'); continue; }
      await port.saveLectureSession({ subjectId: snap.subject.id, date: dateFromName(file.name, today), liveScratchpad: '', transcriptText: (await file.text()).trim() });
    }
    await refresh(snap.subject.id);
  }
  async function memo() {
    const lec = await port.saveLectureSession({ subjectId: snap.subject.id, date: today, liveScratchpad: '', transcriptText: '' });
    await refresh(snap.subject.id);
    setOpenId(lec.id);
  }
  const drop = useDrop((f) => void add(f));

  return (
    <div className={`bin lec ${drop.over ? 'over' : ''}`} {...drop.props} data-kind="lecture">
      <header className="bin-head">
        <strong>🎙 수업 전사본</strong>
        <span className="muted">날짜별 녹음·메모 (파일 이름의 날짜를 읽어요)</span>
        <button className="bin-add" onClick={() => void memo()} aria-label="오늘 메모 쓰기" title="오늘 메모 쓰기">✏️</button>
        <button className="bin-add" onClick={() => input.current?.click()} aria-label="전사본 넣기"><Upload size={14} aria-hidden /></button>
        <input ref={input} type="file" accept=".txt,.md,text/plain" multiple hidden onChange={(e) => { void add(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      </header>
      {items.length === 0 && <p className="bin-empty">여기에 끌어다 놓기 · ✏️로 바로 적기</p>}
      <ul className="bin-list">
        {items.map((l) => <LectureRow key={l.id} lec={l} open={openId === l.id} onToggle={() => setOpenId(openId === l.id ? null : l.id)} />)}
      </ul>
    </div>
  );
}

function LectureRow({ lec, open, onToggle }: { lec: LectureSession; open: boolean; onToggle: () => void }) {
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
    <li className={`bin-lec ${open ? 'open' : ''}`}>
      <button className="bin-lec-head" aria-expanded={open} onClick={onToggle}>
        <strong>{lec.date}</strong>
        <span className="muted">{lectureChars(lec).toLocaleString()}자</span>
        {lec.appliedAt ? <Chip tone="ok">✓ 반영됨</Chip> : hasContent(lec) ? <Chip tone="accent">대기</Chip> : <Chip>비어 있음</Chip>}
      </button>
      <button className="bin-del" aria-label={`${lec.date} 기록 지우기`} onClick={() => void remove()}><Trash2 size={13} aria-hidden /></button>
      {open && (
        <div className="bin-lec-body">
          <label className="ui-field">날짜<input type="date" value={date} onChange={(e) => setDate(e.target.value)} onBlur={() => void save()} /></label>
          <label className="ui-field">라이브 메모<textarea className="ui-input" rows={3} value={memo} placeholder="수업 중에 막 적은 메모" onChange={(e) => setMemo(e.target.value)} onBlur={() => void save()} /></label>
          <label className="ui-field">녹음 전사본<textarea className="ui-input" rows={5} value={transcript} placeholder="전사본을 붙여 넣으세요" onChange={(e) => setTranscript(e.target.value)} onBlur={() => void save()} /></label>
        </div>
      )}
    </li>
  );
}

// ② 프롬프트 복사 · ③ 답 붙여넣기 ─────────────────────────────

type Progress = { id: Id; from: number; through: number; done: boolean };
type Batch = { progress: Progress[]; lectureIds: Id[] };
type Report = { added: { id: Id; label: string }[]; updated: { id: Id; label: string }[]; slots: { id: Id; key: string; label: string; caption: string; source?: string }[]; materials: string[]; lectures: string[]; filled?: string[] };

/** 반영 결과를 사람 말로: 어떤 단원이 생기고, 어떤 단원이 보강되고, 어디에 캡처가 필요한지 */
function reportOf(plan: ApplyPlan, snap: SubjectSnapshot): Omit<Report, 'materials' | 'lectures'> {
  const label = (id: Id) => plan.nodes.find((n) => n.id === id)?.label ?? snap.nodes.find((n) => n.id === id)?.label ?? '';
  const nodeOfBlock = (blockId: Id) => snap.blocks.find((b) => b.id === blockId)?.nodeId ?? plan.blocks.find((b) => b.id === blockId)?.nodeId;
  const added = plan.nodes.filter((n) => n.kind === 'unit').map((n) => ({ id: n.id, label: n.label }));
  const updatedIds = [...new Set(plan.blockPointers.map((p) => nodeOfBlock(p.blockId)).filter((x): x is Id => !!x))];
  const slots = (plan.slots ?? []).flatMap((s) => {
    const rev = plan.revisions.find((r) => r.mediaKeys.includes(s.key));
    const id = rev && nodeOfBlock(rev.blockId);
    return id ? [{ id, key: s.key, label: label(id), caption: s.caption, source: s.source }] : [];
  });
  return { added, updated: updatedIds.map((id) => ({ id, label: label(id) })), slots };
}

function RoundTrip({ snap, onGo }: { snap: SubjectSnapshot; onGo: (nodeId: Id) => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const [copied, setCopied] = useState<Batch | null>(null);
  const [manual, setManual] = useState('');
  const [downloaded, setDownloaded] = useState<string[]>([]);
  const [errors, setErrors] = useState<TextIssue[]>([]);
  const [ready, setReady] = useState<{ text: string; report: Omit<Report, 'materials' | 'lectures'>; warnings: TextIssue[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState<{ job: AIApplyJob; report: Report } | null>(null);
  const [notice, setNotice] = useState('');
  // ChatGPT가 같이 준 그림 파일(zip·png): fig_1 → 그림
  const [figs, setFigs] = useState<Map<string, Blob>>(new Map());
  const [figOver, setFigOver] = useState(false);

  const batch = useMemo(() => nextBatch(snap), [snap]);
  const nothing = !batch.parts.length && !batch.lectures.length;
  const lectureOnlyNoTree = !snap.nodes.length && !batch.parts.length && batch.lectures.length > 0;
  const toBatch = (): Batch => ({ progress: batch.parts.map((p) => ({ id: p.m.id, from: p.from, through: p.through, done: p.done })), lectureIds: batch.lectures.map((l) => l.id) });
  const target: Batch = copied ?? toBatch();
  const opts = { materialProgress: target.progress, lectureSessionIds: target.lectureIds };

  // 이번에 할 일을 문장으로 (큰 자료는 쪽 범위까지)
  const byKind = (k: MaterialKind) => batch.parts.filter((p) => p.m.kind === k);
  const names = (ps: MatPart[]) => ps.map((p) => `'${p.m.name.replace(/\.(pdf|txt|md)$/i, '')}'${p.from === 1 && p.done ? '' : ` ${p.from}~${p.through}쪽(전체 ${p.m.pageCount}쪽)`}`).join(', ');
  const base = [...byKind('textbook'), ...byKind('slides')];
  const plan: string[] = [];
  if (base.length) plan.push(`📘📄 ${names(base)}로 ${snap.nodes.length ? '지금 목차에 새 단원을 이어 붙이고, 겹치는 단원은 보강해요' : '목차를 세우고 단원마다 설명·개념을 만들어요'}`);
  if (byKind('past-exam').length) plan.push(`📝 기출 ${names(byKind('past-exam'))}은 출제 경향 참고로 써요 (자주 나온 개념을 형광펜으로)`);
  if (byKind('other').length) plan.push(`📎 ${names(byKind('other'))}은 보충 설명으로 써요`);
  if (batch.lectures.length) plan.push(`🎙 ${batch.lectures.map((l) => shortDate(l.date)).join(', ')} 수업 기록으로 관련 단원의 설명·개념을 보강해요`);

  async function copy() {
    const sparse = batch.parts.map((p) => p.m).filter(isSparse);
    // 쪽별 글자는 무거워서 복사할 때 이번 범위만 읽어 온다
    const materials = await Promise.all(batch.parts.map(async (p) => ({
      name: p.from === 1 && p.done ? p.m.name : `${p.m.name} (${p.from}~${p.through}쪽 / 전체 ${p.m.pageCount}쪽)`,
      kind: p.m.kind,
      pages: await port.getMaterialPages(p.m.id, p.from, p.through),
    })));
    const text = buildTextPrompt({
      mode: 'auto',
      materials,
      attached: sparse.length > 0,
      lectures: batch.lectures.map((l) => ({ date: l.date, transcript: l.transcriptText, memo: l.liveScratchpad })),
      quizPerUnit: 0,
    }, snap);
    const ok = await copyText(text);
    setManual(ok ? '' : text);
    setCopied(toBatch());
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
    setReady(null);
    if (!text.trim()) { setErrors([]); return; }
    const r = planFromText(text, snap, 'auto', undefined, opts);
    if (!r.ok) { setErrors(r.errors); return; }
    setErrors([]);
    const warnings = [...r.warnings];
    if (target.progress.length && r.summary.newNodes + r.summary.updatedUnits === 0) warnings.push({ line: 0, message: '자료를 줬는데 새 단원이 하나도 없어요. 답이 잘리지 않았는지 확인해 주세요.' });
    if (target.lectureIds.length && r.summary.updatedUnits + r.summary.newUnits === 0) warnings.push({ line: 0, message: '수업 기록을 줬는데 보강된 단원이 없어요.' });
    setReady({ text, report: reportOf(r.plan, snap), warnings });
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
      // 같이 받은 그림 파일을 이름(fig_1)으로 그림 자리에 바로 채운다
      const filled: string[] = [];
      if (figs.size && r.plan.slots?.length) {
        const after = await port.getSnapshot(snap.subject.id);
        for (const slot of r.plan.slots) {
          const blob = slot.source ? figs.get(slot.source) : undefined;
          const asset = after.assets.find((a) => a.key === slot.key);
          if (blob && asset) { await port.fillAsset(asset, blob); filled.push(slot.key); }
        }
      }
      await refresh(snap.subject.id);
      setFigs(new Map());
      setApplied({
        job,
        report: {
          ...reportOf(r.plan, fresh),
          materials: target.progress.map((p) => { const m = fresh.materials.find((x) => x.id === p.id); return m ? (p.from === 1 && p.done ? m.name : `${m.name} ${p.from}~${p.through}쪽`) : ''; }).filter(Boolean),
          lectures: fresh.lectures.filter((l) => target.lectureIds.includes(l.id)).map((l) => shortDate(l.date)),
          filled,
        },
      });
      setReady(null);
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

  const unitLinks = (items: { id: Id; label: string }[]) => items.map((u) => <button key={u.id} className="rep-link" onClick={() => onGo(u.id)}>{u.label}</button>);

  return (
    <>
      <section className="magic-step">
        <h3><span>2</span>프롬프트 복사</h3>
        {nothing ? (
          <p className="magic-plan muted">{snap.materials.length + snap.lectures.length ? '✓ 넣은 자료는 모두 반영됐어요. 새 파일을 넣으면 여기에 할 일이 나와요.' : '① 칸에 교재나 강의노트를 넣으면 여기에 할 일이 나와요.'}</p>
        ) : lectureOnlyNoTree ? (
          <p className="ai-blocked">수업 기록만 있어요. 교재나 강의노트를 먼저 넣으면 목차를 세우면서 수업 기록도 함께 반영해요.</p>
        ) : (
          <>
            <div className="magic-plan">
              <strong>이번에 할 일</strong>
              <ul>{plan.map((p) => <li key={p}>{p}</li>)}</ul>
              {(batch.leftPages > 0 || batch.leftLectures > 0) && <p className="muted">길어서 나눠요 — 이번 것을 반영하면 남은 {[batch.leftPages > 0 && `${batch.leftPages}쪽`, batch.leftLectures > 0 && `수업 기록 ${batch.leftLectures}개`].filter(Boolean).join('과 ')}이 다음 복사에 이어서 들어가요.</p>}
            </div>
            <div className="ai-copy">
              <Button variant={copied ? 'default' : 'primary'} className="magic-copy" onClick={() => void copy()}>📋 {copied ? '다시 복사' : '프롬프트 복사'}</Button>
            </div>
          </>
        )}
        {copied && (
          <>
            <p className="ai-copied">{manual ? '자동 복사가 막혔어요. 아래 글을 직접 복사하세요.' : '복사했어요. 아래 AI 중 하나를 열어 Ctrl+V 하세요.'}</p>
            <AiLinks />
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
            <ul className="report">
              {applied.report.added.length > 0 && <li><b>새 단원 {applied.report.added.length}</b> {unitLinks(applied.report.added)}</li>}
              {applied.report.updated.length > 0 && <li><b>보강 {applied.report.updated.length}</b> {unitLinks(applied.report.updated)}</li>}
              {!!applied.report.filled?.length && <li><b>🖼️ 그림 {applied.report.filled.length}개 자동으로 넣음</b></li>}
              {(() => { const left = applied.report.slots.filter((s) => !applied.report.filled?.includes(s.key)); return left.length > 0 && <li><b>🖼️ 캡처 필요 {left.length}</b> {left.map((s, i) => <button key={i} className="rep-link" onClick={() => onGo(s.id)}>{s.label} · {s.caption}</button>)}</li>; })()}
              {(applied.report.materials.length > 0 || applied.report.lectures.length > 0) && <li><b>✓ 반영됨</b> <span className="muted">{[...applied.report.materials, ...applied.report.lectures.map((d) => `${d} 수업`)].join(', ')}</span></li>}
            </ul>
            <p className="muted">단원 이름을 누르면 그 자리로 가요. 목차에는 ✨로 표시돼요.{batch.parts.length + batch.lectures.length > 0 && ' 남은 자료가 있어요 → ② 다시 복사로 이어서'}</p>
            <div className="qp-row"><Button disabled={busy} onClick={() => void undo()}>{busy ? '되돌리는 중…' : '되돌리기'}</Button></div>
          </div>
        ) : (
          <PasteBox
            onCheck={check}
            ready={!!ready}
            errors={errors}
            busy={busy}
            applyLabel="✨ 구조에 맞춰 반영하기"
            onApply={() => void apply()}
            onReset={() => { setReady(null); setErrors([]); }}
            summary={ready ? [ready.report.added.length && `새 단원 ${ready.report.added.length}`, ready.report.updated.length && `보강 ${ready.report.updated.length}`, ready.report.slots.length && `그림 자리 ${ready.report.slots.length}`].filter(Boolean).join(' · ') || '바뀌는 내용 없음' : undefined}
            warnings={ready?.warnings}
          />
        )}
        {!applied && (
          <div
            className={`fig-drop ${figOver ? 'over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setFigOver(true); }}
            onDragLeave={() => setFigOver(false)}
            onDrop={(e) => { e.preventDefault(); setFigOver(false); void collectFigures(Array.from(e.dataTransfer.files)).then((m) => setFigs(new Map([...figs, ...m]))).catch((err: unknown) => setNotice(err instanceof Error ? err.message : '그림 파일을 읽지 못했어요.')); }}
          >
            🖼️ AI가 준 그림 파일(zip 또는 fig_1.png…)을 여기에 끌어다 놓으면 이름대로 그림 자리에 들어가요
            {figs.size > 0 && <strong> · {figs.size}개 받음{ready ? ` · 그림 자리 ${ready.report.slots.length}개 중 ${ready.report.slots.filter((s) => s.source && figs.has(s.source)).length}개 짝 맞음` : ''}</strong>}
          </div>
        )}
        {notice && <p className="ai-errors" role="alert">{notice}</p>}
      </section>
    </>
  );
}

// 지난 반영 — 잘못 들어간 것을 언제든 통째로 되돌린다 ─────────────────

function History({ snap }: { snap: SubjectSnapshot }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const { data: jobs = [] } = useQuery({ queryKey: queryKeys.jobs(snap.subject.id), queryFn: () => port.listApplyJobs(snap.subject.id) });
  const [busy, setBusy] = useState<Id | null>(null);
  const live = jobs.filter((j) => !j.undoneAt).slice(0, 10);
  if (!live.length) return null;

  async function undo(job: AIApplyJob) {
    if (!window.confirm('이 반영으로 생긴 단원·설명·그림 자리를 모두 되돌릴까요? (그 뒤에 직접 고친 내용도 그 단원이면 함께 사라질 수 있어요)')) return;
    setBusy(job.id);
    try { await port.undoApplyJob(job.id); await refresh(snap.subject.id); toast('되돌렸어요.'); }
    catch (e) { toast(e instanceof Error ? e.message : '되돌리지 못했어요.', 'error'); }
    finally { setBusy(null); }
  }

  return (
    <details className="magic-history">
      <summary>↺ 지난 반영 {live.length}개 — 잘못 들어갔으면 되돌리기</summary>
      <ul>
        {live.map((j) => {
          const c = j.createdIds;
          const what = [c.nodes.length && `목차 ${c.nodes.length}`, c.revisions.length && `설명·개념 ${c.revisions.length}`, c.quizzes.length && `문제 ${c.quizzes.length}`, c.assets.length && `그림 자리 ${c.assets.length}`].filter(Boolean).join(' · ');
          const when = new Date(j.appliedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
          return (
            <li key={j.id}>
              <span>{when}</span>
              <span className="muted">{what || '변경 없음'}</span>
              <Button size="small" disabled={busy === j.id} onClick={() => void undo(j)}>{busy === j.id ? '되돌리는 중…' : '되돌리기'}</Button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
