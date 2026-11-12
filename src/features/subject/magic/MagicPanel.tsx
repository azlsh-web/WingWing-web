/**
 * 🪄 마술봉 — 사용자는 세 가지만 순서대로 한다. 그리고 매 단계 "무엇을 하는지 / 무엇이 됐는지"를 문장으로 본다.
 *   ① 파일 넣기: 보관함 5칸(교재 · 강의노트 · 기출 · 수업 전사본 · 기타)에 알맞게 넣는다
 *   ② zip 받기: 반영 안 된 것만 사이트가 골라 zip(지시서.md + 자료 원본)으로 내려받고, AI에 붙일 프롬프트 한 줄을 복사한다
 *   ③ 결과 넣기: AI가 준 결과 zip(answer.txt + figures/)을 끌어다 놓으면 형식 검사 → [✨ 반영] → 무엇이 생기고 바뀌었는지
 * 개념과 함께 기본 문제(개념 항목마다 하나)도 만든다. 새 문제는 학습 화면 ⚔️에서 원할 때.
 * 문제는 여기서 만들지 않는다(학습 화면 3열 ⚔️ 문제 도전).
 */
import { useMemo, useRef, useState, type DragEvent } from 'react';
import { Trash2, Upload, X } from 'lucide-react';
import { buildTextPrompt, clockNow, isoDate, localDate, planFromText, sessionTodo, sessionsBetween, termRange, MATERIAL_TEXT_LIMIT, type TextIssue } from '../../../core';
import { useQuery } from '@tanstack/react-query';
import { queryKeys, useData, useRefreshSubject } from '../../../data/DataProvider';
import type { AIApplyJob, ApplyPlan, Id, LectureSession, Material, MaterialKind, SubjectSnapshot } from '../../../types/schema';
import { Button, Chip, useToast } from '../../../ui';
import { isSparse } from './extract';
import { dismissUpload, enqueueMaterials, useUploads } from './uploads';
import { AiLinks, PasteBox, copyText } from './paste';
import { KIND_FOLDER, ONE_LINER, makeBundle, returnGuide, type BundleFile } from './bundle';
import { downloadBlob } from './zip';
import { slicePdf, type PdfPart } from './pdfsplit';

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
        <MaterialBin snap={snap} bin={OTHER} />
      </div>
      <TranscriptBin snap={snap} />
    </section>
  );
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const dayLabel = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}(${DOW[new Date(`${d}T00:00`).getDay()]})`;

/** 파일 이름에서 날짜(2026-11-05, 20261105, 11월 5일, 1105)를 찾는다 */
function dateFromName(name: string, year: string): string | null {
  const p = (n: string) => n.padStart(2, '0');
  let m = /(20\d{2})[-._년 ]?\s*(\d{1,2})[-._월 ]?\s*(\d{1,2})/.exec(name);
  if (m) return `${m[1]}-${p(m[2]!)}-${p(m[3]!)}`;
  m = /(\d{1,2})월\s*(\d{1,2})일/.exec(name);
  if (m) return `${year}-${p(m[1]!)}-${p(m[2]!)}`;
  m = /(?:^|\D)(0[1-9]|1[0-2])([0-3]\d)(?:\D|$)/.exec(name);
  if (m) return `${year}-${m[1]}-${m[2]}`;
  return null;
}

/**
 * 🎙 수업 전사본 칸: 이번 학기에 한 수업을 날짜별로. 전사본이 없는 수업은 [넣기]로 바로 넣는다.
 * 여러 파일을 끌어다 놓으면 파일 이름의 날짜로, 날짜가 없으면 전사본이 비어 있는 수업부터 차례로 붙인다.
 */
function TranscriptBin({ snap }: { snap: SubjectSnapshot }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string | null>(null); // [넣기]를 누른 수업 날짜
  const [showAll, setShowAll] = useState(false);
  const now = clockNow();
  const today = isoDate(now);
  const { start } = termRange(snap.subject);
  const held = sessionsBetween(snap.subject, snap.classEvents, start, today).filter((x) => !x.cancelled && sessionTodo(snap, x, now) !== 'start-recording' && sessionTodo(snap, x, now) !== 'recording');
  const dates = [...new Set([...held.map((x) => x.date), ...snap.lectures.filter((l) => l.transcriptText.trim()).map((l) => l.date)])].sort().reverse();
  const lec = (d: string) => snap.lectures.find((l) => l.date === d);
  const missing = dates.filter((d) => !lec(d)?.transcriptText.trim() && lec(d)?.recording !== 'none');
  const shown = showAll ? dates : dates.filter((d) => missing.includes(d) || (lec(d)?.transcriptText.trim() && !lec(d)?.appliedAt));
  const save = (date: string, patch: { transcriptText?: string; recording?: 'none' }) => {
    const l = lec(date);
    return port.saveLectureSession({ id: l?.id, subjectId: snap.subject.id, date, liveScratchpad: l?.liveScratchpad ?? '', transcriptText: patch.transcriptText ?? l?.transcriptText ?? '', recording: patch.recording ?? l?.recording });
  };

  async function add(files: File[], date?: string | null) {
    const queue = [...missing].reverse(); // 오래된 수업부터
    let n = 0;
    try {
      for (const file of files) {
        if (!/\.(txt|md)$/i.test(file.name) && !file.type.startsWith('text/')) { toast(`${file.name}: 전사본은 .txt로 넣어 주세요.`, 'error'); continue; }
        const d = date ?? dateFromName(file.name, today.slice(0, 4)) ?? queue.shift();
        if (!d) { toast(`${file.name}: 어느 수업인지 몰라요. 수업 줄의 [넣기]로 넣어 주세요.`, 'error'); continue; }
        await save(d, { transcriptText: (await file.text()).trim() });
        n++;
      }
      await refresh(snap.subject.id);
      if (n) toast(`전사본 ${n}개를 넣었어요. ②에서 반영해요.`);
    } catch (e) { toast(e instanceof Error ? e.message : '전사본을 넣지 못했어요.', 'error'); }
  }
  async function none(date: string) {
    try { await save(date, { recording: 'none' }); await refresh(snap.subject.id); }
    catch (e) { toast(e instanceof Error ? e.message : '저장하지 못했어요.', 'error'); }
  }
  const drop = useDrop((f) => void add(f));

  return (
    <div className={`bin lec ${drop.over ? 'over' : ''}`} {...drop.props} data-kind="lecture">
      <header className="bin-head">
        <strong>🎙 수업 전사본</strong>
        <span className="muted">{missing.length ? `전사본 없는 수업 ${missing.length}개` : '한 수업은 모두 받았어요'}</span>
        <button className="bin-add" onClick={() => { setTarget(null); input.current?.click(); }} aria-label="전사본 넣기"><Upload size={14} aria-hidden /></button>
        <input ref={input} type="file" accept=".txt,.md,text/plain" multiple hidden onChange={(e) => { void add(Array.from(e.target.files ?? []), target); e.target.value = ''; }} />
      </header>
      {dates.length === 0 && <p className="bin-empty">아직 한 수업이 없어요</p>}
      <ul className="bin-list">
        {shown.map((d) => {
          const l = lec(d);
          return (
            <li key={d} className="tr-row">
              <strong>{dayLabel(d)}</strong>
              {l?.transcriptText.trim()
                ? <>{l.appliedAt ? <Chip tone="ok">✓ 반영됨</Chip> : <Chip tone="accent">받음 · 반영 대기</Chip>}<span className="muted">{l.transcriptText.length.toLocaleString()}자</span></>
                : l?.recording === 'none'
                  ? <Chip>녹음 없음</Chip>
                  : <><Chip tone="warn">전사본 없음</Chip><span className="tr-acts"><button className="link" onClick={() => { setTarget(d); input.current?.click(); }}>넣기</button><button className="link muted" onClick={() => void none(d)}>녹음 없음</button></span></>}
            </li>
          );
        })}
      </ul>
      {dates.length > shown.length && <button className="link tr-more" onClick={() => setShowAll(true)}>지난 수업 모두 보기 ({dates.length})</button>}
      {showAll && <button className="link tr-more" onClick={() => setShowAll(false)}>접기</button>}
    </div>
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
              : <span className="muted">{j.status === 'waiting' ? '차례 기다리는 중' : j.status === 'saving' ? '저장하는 중…' : j.status === 'splitting' ? `원본 나누는 중 ${j.page ?? 0}/${j.total ?? '?'}쪽` : `글자 뽑는 중 ${j.page ?? 0}/${j.total ?? '?'}쪽`}</span>}
            {(j.status === 'reading' || j.status === 'splitting') && j.total ? <progress max={j.total} value={j.page ?? 0} /> : null}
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

// ② 프롬프트 복사 · ③ 답 붙여넣기 ─────────────────────────────

type Progress = { id: Id; from: number; through: number; done: boolean };
type Batch = { progress: Progress[]; lectureIds: Id[] };
type Report = { added: { id: Id; label: string }[]; updated: { id: Id; label: string }[]; slots: { id: Id; key: string; label: string; caption: string; source?: string }[]; quizzes: number; materials: string[]; lectures: string[]; filled?: string[] };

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
  return { added, updated: updatedIds.map((id) => ({ id, label: label(id) })), slots, quizzes: plan.quizzes.length };
}

function RoundTrip({ snap, onGo }: { snap: SubjectSnapshot; onGo: (nodeId: Id) => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const [copied, setCopied] = useState<Batch | null>(null);
  const [manual, setManual] = useState('');
  // 이번 zip: 담은 원본 수, 원본이 없어 글자만 담은 자료, 글로 복사할 때 쓸 지시서 전문
  const [bundle, setBundle] = useState<{ name: string; files: number; missing: string[]; text: string } | null>(null);
  const [errors, setErrors] = useState<TextIssue[]>([]);
  const [ready, setReady] = useState<{ text: string; report: Omit<Report, 'materials' | 'lectures'>; warnings: TextIssue[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState<{ job: AIApplyJob; report: Report } | null>(null);
  const [notice, setNotice] = useState('');
  // 결과 zip에 들어 있던 그림: fig_1 → 그림
  const [figs, setFigs] = useState<Map<string, Blob>>(new Map());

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
    // 원본을 zip에 담는다. 큰 PDF는 이번에 다룰 쪽만 잘라서 (원본이 없는 자료는 글자만)
    const files: BundleFile[] = [];
    const missing: string[] = [];
    for (const p of batch.parts) {
      try {
        const whole = p.from === 1 && p.done;
        const ranges = p.m.fileParts?.length ? p.m.fileParts : [{ from: 1, through: p.m.pageCount }];
        const need = ranges.map((r, i) => ({ ...r, i })).filter((r) => r.through >= p.from && r.from <= p.through);
        if (!p.m.storagePath || !need.length) { missing.push(p.m.name); continue; }
        const stored: PdfPart[] = [];
        for (const r of need) {
          const url = await port.getMaterialFileUrl(p.m, r.i);
          if (!url) throw new Error('no url');
          stored.push({ from: r.from, through: r.through, blob: await (await fetch(url)).blob() });
        }
        const isPdf = /\.pdf$/i.test(p.m.name);
        if (whole && stored.length === 1) files.push({ path: `자료/${KIND_FOLDER[p.m.kind]}/${p.m.name}`, blob: stored[0]!.blob });
        else if (isPdf) files.push({ path: `자료/${KIND_FOLDER[p.m.kind]}/${p.m.name.replace(/\.pdf$/i, '')} (${p.from}~${p.through}쪽).pdf`, blob: await slicePdf(stored, p.from, p.through) });
        else missing.push(p.m.name);
      } catch { missing.push(p.m.name); }
    }
    // 쪽별 글자는 무거워서 이번 범위만 읽어 온다
    const materials = await Promise.all(batch.parts.map(async (p) => ({
      name: p.from === 1 && p.done ? p.m.name : `${p.m.name} (${p.from}~${p.through}쪽 / 전체 ${p.m.pageCount}쪽)`,
      kind: p.m.kind,
      pages: await port.getMaterialPages(p.m.id, p.from, p.through),
    })));
    const text = buildTextPrompt({
      mode: 'auto',
      materials,
      attached: files.length > 0,
      lectures: batch.lectures.map((l) => ({ date: l.date, transcript: l.transcriptText, memo: l.liveScratchpad })),
      quizPerUnit: 0,
    }, snap) + returnGuide(false);
    const name = `${snap.subject.name}_자료_${localDate(clockNow())}.zip`;
    downloadBlob(await makeBundle(text, files), name);
    const ok = await copyText(ONE_LINER);
    setManual(ok ? '' : ONE_LINER);
    setBundle({ name, files: files.length, missing, text });
    setCopied(toBatch());
    setApplied(null);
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
      setBundle(null);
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
        <h3><span>2</span>zip 받기 <em>zip + 프롬프트 한 줄</em></h3>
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
              <Button variant={copied ? 'default' : 'primary'} className="magic-copy" onClick={() => void copy()}>📦 {copied ? '다시 받기' : 'zip 받기'}</Button>
            </div>
          </>
        )}
        {copied && (
          <>
            <p className="ai-copied">
              ⬇️ <b>{bundle?.name}</b>을 받았어요{bundle && bundle.files > 0 ? ` (지시서 + 원본 ${bundle.files}개)` : ' (지시서)'}.
              {manual ? ' 자동 복사가 막혔어요. 아래 한 줄을 직접 복사하세요.' : ' AI를 열어 zip을 첨부하고 Ctrl+V(한 줄)하세요.'}
            </p>
            <AiLinks />
            {!!bundle?.missing.length && <p className="ai-attach">원본이 없어 글자만 담았어요: {bundle.missing.join(', ')} (45MB가 넘는 원본은 저장하지 않아요)</p>}
            {manual && <textarea className="ui-input ai-prompt" readOnly rows={2} value={manual} onFocus={(e) => e.currentTarget.select()} aria-label="AI에 붙일 한 줄" />}
            {bundle && <button className="ai-again" onClick={() => void copyText(bundle.text)}>zip을 올릴 수 없는 AI라면: 지시서 전문을 글로 복사</button>}
          </>
        )}
      </section>

      <section className="magic-step">
        <h3><span>3</span>결과 넣기 <em>결과 zip을 끌어다 놓으면 바로 검사해요</em></h3>
        {applied ? (
          <div className="ai-done" role="status">
            <p className="ai-done-title">✓ 반영했어요</p>
            <ul className="report">
              {applied.report.added.length > 0 && <li><b>새 단원 {applied.report.added.length}</b> {unitLinks(applied.report.added)}</li>}
              {applied.report.updated.length > 0 && <li><b>보강 {applied.report.updated.length}</b> {unitLinks(applied.report.updated)}</li>}
              {applied.report.quizzes > 0 && <li><b>기본 문제 {applied.report.quizzes}</b> <span className="muted">📒 오답노트 탭이나 ⚔️에서 풀어요</span></li>}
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
            summary={ready ? [ready.report.added.length && `새 단원 ${ready.report.added.length}`, ready.report.updated.length && `보강 ${ready.report.updated.length}`, ready.report.quizzes && `문제 ${ready.report.quizzes}`, ready.report.slots.length && `그림 자리 ${ready.report.slots.length}${figs.size ? ` (그림 ${ready.report.slots.filter((x) => x.source && figs.has(x.source)).length}개 짝 맞음)` : ''}`].filter(Boolean).join(' · ') || '바뀌는 내용 없음' : undefined}
            onFigures={(m) => setFigs(new Map([...figs, ...m]))}
            warnings={ready?.warnings}
          />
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
