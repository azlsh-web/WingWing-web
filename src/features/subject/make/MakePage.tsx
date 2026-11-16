/**
 * 🪄 마술봉 (v2, 2026-11-15) — 과목 주인이 브라우저만으로(파이썬·서버 키 없이) 과목을 만든다.
 *   원본 넣기 → (교재가 있으면) 차례 읽기 → 장 고르기 → 쪽 읽기(ChatGPT) → 만들고 반영(Gemini)
 * 지금 할 일 카드 하나만 크게, 끝난 일은 한 줄, 앞으로 할 일은 제목만(2026-11-16 사용자: "해야 하는 것만 순서대로").
 * 파일은 화면 어디에 놓아도 이름·지금 할 일로 맞는 곳에 넣는다. 중간 결과는 서버 작업대(magic_workbench)에 둬서 다른 날·기기에서 잇는다.
 * 로컬 도구(tools/workflow/make_zip.py·take.py, server npm run workflow)와 같은 규칙 — docs/WORKFLOW.md
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useData, useRefreshSubject, useSubjectSnapshot } from '../../../data/DataProvider';
import type { Id, SubjectSnapshot } from '../../../types/schema';
import { Button, Modal } from '../../../ui';
import { downloadBlob, makeZip, readZipEntries } from '../magic/zip';
import { useUploads } from '../magic/uploads';
import { applyChapter, uploadCrop } from './apply';
import { buildGenZip, GEN_AI, genPlan, zipOrder, type Need } from './generate';
import { canvasBlob, forgetPdfs, renderPage, slicePages } from './pdfpages';
import { applyRead, applyToc, assignShorts, autoChapters, hasTextbook, isImage, isScanned, madeChapters, nextReadBatch, pageFile, PROCESS_AI, processState, readReadme, tocPages, tocReadme, wholeDir } from './process';
import { BINS } from './judge';
import { AiTask } from './AiGuide';
import { QuizInbox } from './QuizInbox';
import { Sources } from './Sources';
import { checkChapter, expectedFiles, sortReturned, type ChapterCheck } from './take';
import { byChapter, nextRun, readWorkbench, type Processed, type Run, type Workbench } from './workbench';
import './make.css';

type Task = 'sources' | 'toc' | 'pick' | 'read' | 'make' | 'done';

export function MakePage({ subjectId, onBack, onOpenSubject }: { subjectId: Id; onBack: () => void; onOpenSubject: (nodeId?: Id) => void }) {
  const port = useData();
  const { data: snap, isError } = useSubjectSnapshot(subjectId);
  const wbQuery = useQuery({ queryKey: ['workbench', subjectId], queryFn: () => port.getWorkbench(subjectId) });
  const client = useQueryClient();
  useEffect(() => () => forgetPdfs(), []);
  if (isError || wbQuery.isError) return <div className="mk-page"><p role="alert">불러오지 못했어요. 이 과목을 만든 사람만 🪄를 쓸 수 있어요.</p><Button onClick={onBack}>← 돌아가기</Button></div>;
  if (!snap || !wbQuery.data) return <div className="mk-page"><p className="muted" role="status">불러오는 중…</p></div>;
  return <Make key={subjectId} snap={snap} initial={wbQuery.data} onBack={onBack} onOpenSubject={onOpenSubject} onSaved={() => void client.invalidateQueries({ queryKey: ['workbench', subjectId] })} />;
}

function Make({ snap, initial, onBack, onOpenSubject, onSaved }: { snap: SubjectSnapshot; initial: { data: Record<string, unknown>; updatedAt: string | null }; onBack: () => void; onOpenSubject: (nodeId?: Id) => void; onSaved: () => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const [wb, setWb] = useState<Workbench>(() => readWorkbench(initial.data));
  const base = useRef(initial.updatedAt);
  const [busy, setBusy] = useState('');
  // 방금 끝난 일 + 다음 할 일 — 알림처럼 사라지지 않고 다음 일을 시작할 때까지 아래 막대에 남는다
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [sourceBusy, setSourceBusy] = useState('');
  const uploads = useUploads(snap.subject.id).filter((u) => u.status !== 'done' && u.status !== 'error');
  const working = busy || sourceBusy || (uploads.length ? `파일 넣는 중 — ${uploads[0]!.name} ${uploads[0]!.status === 'reading' ? `글자 읽기 ${uploads[0]!.page ?? 0}/${uploads[0]!.total ?? '?'}` : uploads[0]!.status === 'splitting' ? '큰 원본 나누기' : uploads[0]!.status === 'saving' ? '저장' : '기다리는 중'}${uploads.length > 1 ? ` (남은 파일 ${uploads.length - 1})` : ''}` : '');
  // 하는 동안 탭을 닫거나 새로 고치면 멈춘다 — 브라우저가 한 번 묻게 한다
  useEffect(() => {
    if (!working) return;
    const stop = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [working]);
  const subject = snap.subject;
  const mats = snap.materials;

  // 자료가 늘면 짧은 이름·(교재 없는 과목) 장을 붙인다 — 저장은 무언가를 할 때 함께
  const proc: Processed = useMemo(() => autoChapters(assignShorts(wb.processed, mats), mats), [wb.processed, mats]);
  const pstate = processState(proc, mats);
  const plan = genPlan({ ...wb, processed: proc }, snap.lectures);
  const lastGen = [...wb.runs].reverse().find((r) => r.kind === '생성');
  const waitingResult = !!lastGen && !lastGen.result;

  const [checks, setChecks] = useState<ChapterCheck[]>([]);
  const [confirm, setConfirm] = useState<ChapterCheck[] | null>(null);
  const [moreSources, setMoreSources] = useState(false);
  const tb = hasTextbook(mats);
  const needsRead = tb || mats.some((m) => isImage(m) || isScanned(m));
  // 예전 과목(표시가 생기기 전)은 이미 다음 일을 했으면 넘어간 것으로 본다
  const sourcesDone = !!wb.sourcesDone || !!proc.tocDone || wb.runs.length > 0;
  const picked = !!proc.picked || !!wb.pending || Object.keys(proc.pageText).length > 0 || Object.keys(wb.applied).length > 0;
  const lastToc = [...wb.runs].reverse().find((r) => r.kind === '가공-차례');
  const tocAsked = !!lastToc && !lastToc.result;
  const task: Task = (!mats.length && !snap.lectures.length) || !sourcesDone || moreSources ? 'sources'
    : pstate.toc ? 'toc'
    : tb && !picked ? 'pick'
    : pstate.pages || pstate.whole || wb.pending ? 'read'
    : Object.keys(plan).length || waitingResult || checks.length ? 'make'
    : 'done';

  async function save(next: Workbench) {
    const r = await port.saveWorkbench(subject.id, next as unknown as Record<string, unknown>, base.current);
    base.current = r.updatedAt;
    setWb(next);
    onSaved();
  }
  /** done = 끝나면 남길 "무엇이 됐고 다음엔 무엇을" 한 줄. fn이 notice를 직접 정하면 그대로 둔다 */
  async function run(label: string, fn: () => Promise<void>, done?: string) {
    setBusy(label);
    setNotice(null);
    try { await fn(); if (done) setNotice({ tone: 'ok', text: done }); }
    catch (e) { setNotice({ tone: 'bad', text: `하지 못했어요: ${e instanceof Error ? e.message : '알 수 없는 오류'}` }); }
    finally { setBusy(''); }
  }
  const addRun = (w: Workbench, r: Omit<Run, 'n' | 'at'>): Workbench => ({ ...w, runs: [...w.runs, { n: nextRun(w), at: new Date().toISOString(), ...r }] });
  const setRunResult = (w: Workbench, n: number, result: string): Workbench => ({ ...w, runs: w.runs.map((r) => (r.n === n ? { ...r, result } : r)) });

  // ── ② 차례 읽기 zip
  const tocZip = () => run('차례 zip 만드는 중…', async () => {
    const files: { name: string; blob: Blob }[] = [];
    for (const m of mats.filter((x) => x.kind === 'textbook')) {
      const short = proc.materials[m.id]!.short;
      if (isScanned(m)) {
        for (const pg of tocPages(m)) { setBusy(`차례 쪽 그리는 중 ${pg}/${tocPages(m).length}`); files.push({ name: pageFile(short, pg), blob: await canvasBlob(await renderPage(port, m, pg, 1100), 'image/jpeg') }); }
      } else {
        const pages = await port.getMaterialPages(m.id, 1, tocPages(m).length);
        files.push({ name: `${short}/차례.md`, blob: new Blob([pages.map((p) => `## PDF ${p.page}쪽\n\n${p.text}\n`).join('\n')]) });
      }
    }
    for (const m of mats.filter((x) => x.kind === 'slides' && !isImage(x) && !isScanned(x))) {
      const pages = await port.getMaterialPages(m.id, 1, 2);
      files.push({ name: `강의노트/${m.name.replace(/\.[^.]+$/, '')}.md`, blob: new Blob([pages.map((p) => p.text).join('\n').split('\n').slice(0, 60).join('\n')]) });
    }
    const readme = tocReadme(subject.name, proc, mats);
    const next = addRun({ ...wb, processed: proc }, { kind: '가공-차례', ai: 'ChatGPT', chapters: [], guides: '차례 판 2', plan: '교재 차례 → 장·쪽 범위·pageOffset' });
    await save(next);
    downloadBlob(await makeZip([{ name: 'README.md', blob: new Blob([readme]) }, ...files]), `${subject.name}_가공_차례.zip`);
  }, '✓ 차례 zip을 받았어요 → 2번: ChatGPT에 zip과 한 줄을 보내요');

  const applyTocText = (text: string) => run('차례 결과 넣는 중…', async () => {
    const r = applyToc(text, proc, mats);
    if (r.problems.length) throw new Error(`차례 결과를 넣지 못했어요: ${r.problems.slice(0, 3).join(' · ')}`);
    for (const m of mats.filter((x) => x.kind === 'textbook')) {
      const off = r.processed.materials[m.id]?.pageOffset;
      if (off !== undefined && off !== m.pageOffset) await port.updateMaterial(m.id, { pageOffset: off });
    }
    const last = [...wb.runs].reverse().find((x) => x.kind === '가공-차례');
    let next: Workbench = { ...wb, processed: r.processed };
    if (last) next = setRunResult(next, last.n, `장 ${Object.keys(r.processed.chapters).length}개`);
    await save(next);
    await refresh(subject.id);
    setNotice({ tone: 'ok', text: `✓ 장 ${Object.keys(r.processed.chapters).length}개를 읽었어요 → 만들 장을 골라요` });
  });

  // ── ② 쪽 읽기 zip (+ zip을 못 여는 경우를 위한 쪽 PDF)
  const readZip = (pdfOnly = false) => run('쪽 읽기 zip 만드는 중…', async () => {
    const batch = wb.pending ?? nextReadBatch(proc, mats, nextRun(wb));
    if (!batch) return;
    const files: { name: string; blob: Blob }[] = [];
    if (pdfOnly) {
      for (const b of batch.pages) {
        const m = mats.find((x) => x.id === b.materialId)!;
        downloadBlob(await slicePages(port, m, b.pdfPages), `${subject.name}_${b.chapter}_쪽.pdf`);
      }
      downloadBlob(new Blob([readReadme(subject.name, batch, proc, mats)], { type: 'text/markdown' }), `${subject.name}_쪽읽기_README.md`);
      return;
    }
    let i = 0;
    const total = batch.pages.reduce((n, b) => n + b.pdfPages.length, 0);
    for (const b of batch.pages) {
      const m = mats.find((x) => x.id === b.materialId)!;
      for (const pg of b.pdfPages) { setBusy(`쪽 그리는 중 ${++i}/${total}`); files.push({ name: pageFile(proc.materials[m.id]!.short, pg), blob: await canvasBlob(await renderPage(port, m, pg), 'image/jpeg') }); }
    }
    for (const id of batch.whole) {
      const m = mats.find((x) => x.id === id)!;
      const dir = wholeDir(proc.materials[id]!.short);
      if (isImage(m)) { const url = await port.getMaterialFileUrl(m); files.push({ name: `${dir}/${m.name}`, blob: await (await fetch(url)).blob() }); }
      else for (let pg = 1; pg <= m.pageCount; pg++) files.push({ name: `${dir}/p${String(pg).padStart(4, '0')}.jpg`, blob: await canvasBlob(await renderPage(port, m, pg), 'image/jpeg') });
    }
    const readme = readReadme(subject.name, batch, proc, mats);
    let next: Workbench = { ...wb, processed: proc, pending: batch };
    if (!wb.pending) next = addRun(next, { kind: '가공-쪽', ai: 'ChatGPT', chapters: [...new Set(batch.pages.map((b) => b.chapter))], guides: '쪽 읽기 판 1', plan: `쪽 ${total} · 자료 ${batch.whole.length}` });
    await save(next);
    downloadBlob(await makeZip([{ name: 'README.md', blob: new Blob([readme]) }, ...files]), `${subject.name}_가공_쪽${batch.run}.zip`);
  }, pdfOnly ? '✓ 쪽 PDF와 README를 받았어요 → 2번: ChatGPT에 둘 다 붙이고 한 줄을 보내요' : '✓ 쪽 읽기 zip을 받았어요 → 2번: ChatGPT에 zip과 한 줄을 보내요');

  const applyReadText = (text: string) => run('쪽 결과 넣는 중…', async () => {
    if (!wb.pending) throw new Error('맡긴 쪽 읽기가 없어요');
    const r = applyRead(text, wb.pending, proc, mats);
    let processed = r.processed;
    for (const [i, f] of r.newFigures.entries()) {
      setBusy(`그림 자르는 중 ${i + 1}/${r.newFigures.length}`);
      const old = snap.assets.find((a) => a.key === f.key);
      const assetId = old ? old.id : await uploadCrop(port, subject.id, processed, mats, f);
      processed = { ...processed, figures: processed.figures.map((x) => (x.key === f.key ? { ...x, assetId } : x)) };
    }
    const { pending: _done, ...rest } = wb;
    void _done;
    let next: Workbench = { ...rest, processed };
    next = setRunResult(next, wb.pending.run, r.problems.length ? `받음 · 빠짐 ${r.problems.length}` : '받음 · 빠짐 없음');
    await save(next);
    await refresh(subject.id);
    setNotice(r.problems.length
      ? { tone: 'bad', text: `넣었어요, 그런데 확인할 것: ${r.problems.slice(0, 3).join(' · ')}` }
      : { tone: 'ok', text: `✓ 쪽 글과 그림 ${r.newFigures.length}개를 넣었어요 → ${(() => { const left = processState(processed, mats); return left.pages || left.whole ? '남은 쪽의 zip을 받아요' : '이제 만들기예요'; })()}` });
  });

  const finishSources = () => run('저장 중…', async () => {
    setMoreSources(false);
    if (!wb.sourcesDone) await save({ ...wb, processed: proc, sourcesDone: true });
  });
  const finishPick = () => run('저장 중…', async () => {
    await save({ ...wb, processed: { ...proc, picked: true } });
  });

  /** 결과 파일(json·zip 안 json·md·txt)에서 글을 꺼낸다 */
  async function textOf(files: File[]): Promise<string | null> {
    for (const f of files) {
      if (/\.zip$/i.test(f.name)) { const e = (await readZipEntries(f)).find((x) => /\.(json|md|txt)$/i.test(x.name)); if (e) return e.blob.text(); }
      else return f.text();
    }
    return null;
  }
  const withText = (fn: (t: string) => Promise<void>) => (files: File[]) => { void textOf(files).then((t) => (t === null ? setNotice({ tone: 'bad', text: '파일에서 글을 찾지 못했어요' }) : fn(t))); };
  /** 화면 아무 데나 놓은 파일: 이름(가공_차례·가공_쪽·받은것) → 지금 할 일 순으로 맞는 곳에 */
  function routeFiles(files: File[]) {
    if (!files.length || busy) return;
    const names = files.map((f) => { try { return decodeURIComponent(f.name); } catch { return f.name; } }).join(' ');
    if (/받은것/.test(names) || (task === 'make' && /\.(zip|md)$/i.test(names))) void takeResult(files);
    else if (/가공_차례/.test(names) || task === 'toc') withText(applyTocText)(files);
    else if (/가공_쪽/.test(names) || task === 'read') withText(applyReadText)(files);
    else setNotice({ tone: 'bad', text: task === 'sources' ? '원본은 맞는 칸(교재·강의노트…) 위에 놓아 주세요' : '지금은 넣을 결과 파일이 없어요' });
  }
  // 채팅 글로 답한 결과: 화면에서 Ctrl+V (입력칸 안에서는 그대로 붙여넣기)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      const text = e.clipboardData?.getData('text') ?? '';
      if (!text.includes('{') || busy) return;
      if (task === 'toc') { e.preventDefault(); void applyTocText(text); }
      else if (task === 'read' && wb.pending) { e.preventDefault(); void applyReadText(text); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const toggleChapter = (key: string) => run('저장 중…', async () => {
    const ch = proc.chapters[key]!;
    await save({ ...wb, processed: { ...proc, chapters: { ...proc.chapters, [key]: { ...ch, make: !ch.make } } } });
  });

  // ── ③ 생성 zip
  const genZip = () => run('생성 zip 만드는 중…', async () => {
    const pageTexts: Record<Id, Record<number, string>> = {};
    const need = new Set<Id>();
    for (const c of madeChapters(proc)) {
      const ch = proc.chapters[c]!;
      for (const short of Object.keys(ch.ranges)) { const id = Object.values(proc.materials).find((m) => m.short === short)?.materialId; if (id) need.add(id); }
      if (ch.noteId) need.add(ch.noteId);
    }
    for (const id of need) {
      const m = mats.find((x) => x.id === id);
      if (!m) continue;
      if (isScanned(m)) pageTexts[id] = Object.fromEntries(Object.entries(proc.pageText[id] ?? {}).map(([k, v]) => [Number(k), v]));
      else pageTexts[id] = Object.fromEntries((await port.getMaterialPages(id)).map((p) => [p.page, p.text]));
    }
    const z = buildGenZip({ subject: subject.name, wb: { ...wb, processed: proc }, materials: mats, lectures: snap.lectures, pageTexts });
    if (!z) { setNotice({ tone: 'ok', text: '만들 것이 없어요' }); return; }
    const files = Object.entries(z.files).sort(([a], [b]) => zipOrder(a, b)).map(([name, text]) => ({ name, blob: new Blob([text]) }));
    for (const p of z.pdfs) {
      setBusy(`${p.path} 자르는 중…`);
      const m = mats.find((x) => x.id === p.materialId)!;
      files.push({ name: p.path, blob: await slicePages(port, m, Array.from({ length: p.through - p.from + 1 }, (_, i) => p.from + i)) });
    }
    const next = addRun({ ...wb, processed: proc }, { kind: '생성', ai: 'Gemini', chapters: Object.keys(z.plan).sort(byChapter), guides: z.guides, plan: Object.entries(z.plan).map(([c, n]) => `${c}: ${n.join('·')}`).join(' / '), expect: z.plan, lectures: z.newLectures });
    await save(next);
    downloadBlob(await makeZip(files), `${subject.name}.zip`);
    setNotice({ tone: 'ok', text: `✓ ${subject.name}.zip을 받았어요 → 2번: Gemini에 zip과 한 줄을 보내요` });
  });

  // ── 결과 넣기 · 검사 · 반영
  const takeResult = (files: File[]) => run('결과 읽는 중…', async () => {
    const entries: { name: string; text: string }[] = [];
    for (const f of files) {
      if (/\.zip$/i.test(f.name)) for (const e of await readZipEntries(f)) { if (/\.md$/i.test(e.name)) entries.push({ name: e.name, text: await e.blob.text() }); }
      else if (/\.md$/i.test(f.name)) entries.push({ name: f.name, text: await f.text() });
    }
    const byCh = sortReturned(entries);
    if (!Object.keys(byCh).length) throw new Error('결과 파일(받은것/<장>/뼈대.md 등)을 찾지 못했어요');
    const out: ChapterCheck[] = [];
    for (const c of Object.keys(byCh).sort(byChapter)) {
      const ch = proc.chapters[c];
      const note = ch?.noteId ? mats.find((m) => m.id === ch.noteId) : undefined;
      const noteText = note && /\.(md|txt)$/i.test(note.name) ? (await port.getMaterialPages(note.id)).map((p) => p.text).join('\n') : '';
      out.push(checkChapter({ ...wb, processed: proc }, c, byCh[c]!, mats, snap.lectures, noteText, expectedFiles(lastGen?.expect?.[c] ?? [])));
    }
    setChecks(out);
    const bad = out.filter((c) => c.report.errors.length).map((c) => c.chapter);
    setNotice(bad.length
      ? { tone: 'bad', text: `검사했어요: ${bad.join('·')}에 오류가 있어요 → 아래 빨간 줄을 확인해요(오류가 있는 장은 반영하지 않아요)` }
      : { tone: 'ok', text: `✓ 검사 통과 (${out.map((c) => c.chapter).join('·')}) → 아래 [반영]을 눌러요` });
  });

  const applyAll = (list: ChapterCheck[]) => run('반영하는 중…', async () => {
    let next: Workbench = { ...wb, processed: proc };
    const done: string[] = [];
    for (const c of list) {
      next = await applyChapter(port, next, c, mats, setBusy);
      await save(next); // 장마다 저장 — 중간에 멈춰도 반영한 장은 기록에 남는다
      done.push(c.chapter);
    }
    if (lastGen && !lastGen.result) {
      const seen = [...new Set([...(next.processed.lecturesSeen ?? []), ...(lastGen.lectures ?? [])])];
      next = setRunResult({ ...next, processed: { ...next.processed, lecturesSeen: seen } }, lastGen.n, `반영 ${done.join('·')} · ${list.map((c) => `${c.chapter} 오류 0 경고 ${c.report.warnings.length}`).join(' / ')}`);
      await save(next);
    }
    setChecks((cs) => cs.filter((c) => !done.includes(c.chapter)));
    await refresh(subject.id);
    setNotice({ tone: 'ok', text: `✓ ${done.join('·')}을 반영했어요 → 위 "공부 화면 보기"로 확인해요` });
  });
  const askApply = (list: ChapterCheck[]) => (list.some((c) => wb.applied[c.chapter]) ? setConfirm(list) : applyAll(list));

  // ── 화면: 지금 할 일 카드 하나만 크게, 끝난 일은 한 줄, 앞으로 할 일은 회색 제목 (2026-11-16 사용자 결정)
  const flow: { id: Task; title: string; summary: string }[] = [
    { id: 'sources', title: '원본 넣기', summary: sourceSummary(snap) },
    ...(tb ? [
      { id: 'toc' as const, title: '교재 차례 읽기 · ChatGPT', summary: `장 ${Object.keys(proc.chapters).length}개${mats.filter((m) => m.kind === 'textbook').map((m) => proc.materials[m.id]?.pageOffset).filter((x) => x !== undefined).map((o) => ` · PDF 쪽 = 책 쪽 + ${o}`).join('')}` },
      { id: 'pick' as const, title: '만들 장 고르기', summary: madeChapters(proc).join('·') || '—' },
    ] : []),
    ...(needsRead ? [{ id: 'read' as const, title: '교재·사진 쪽 읽기 · ChatGPT', summary: `그림 ${proc.figures.filter((f) => f.assetId).length}개 잘라 둠` }] : []),
    { id: 'make', title: '만들고 반영 · Gemini', summary: Object.keys(wb.applied).length ? `${Object.keys(wb.applied).sort(byChapter).join('·')} 반영함` : '—' },
  ];
  const at = task === 'done' ? flow.length : flow.findIndex((f) => f.id === task);

  return (
    <div className="mk-page" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.defaultPrevented) return; e.preventDefault(); routeFiles([...e.dataTransfer.files]); }}>
      <header className="mk-head">
        <Button variant="ghost" onClick={onBack}>← 돌아가기</Button>
        <h1>🪄 {subject.name}</h1>
        {Object.keys(wb.applied).length > 0 && <Button variant="ghost" onClick={() => onOpenSubject()}>공부 화면 보기</Button>}
      </header>

      <ol className="mk-flow">
        {flow.map((f, i) => {
          if (i < at) return (
            <li key={f.id} className="mk-line done">
              <i className="mk-dot ok" aria-label="끝남" /><strong>{f.title}</strong><span className="muted">{f.summary}</span>
              {f.id === 'sources' && <Button size="small" variant="ghost" disabled={!!working} onClick={() => setMoreSources(true)}>더 넣기</Button>}
            </li>
          );
          if (i > at) return <li key={f.id} className="mk-line later">{f.title}</li>;
          return (
            <li key={f.id} className="mk-card" aria-current="step">
              <h2>{f.title}</h2>
              {f.id === 'sources' && (
                <>
                  <p className="mk-what">파일을 맞는 칸에 놓아요. 다 넣었으면 아래 버튼을 눌러요.</p>
                  <Sources snap={snap} readIds={proc.readIds} onBusy={setSourceBusy} onDone={(text) => setNotice({ tone: 'ok', text })} />
                  <div className="mk-next">
                    <span>넣은 것: {sourceSummary(snap) || '아직 없음'}</span>
                    <Button variant="primary" disabled={!!working || (!mats.length && !snap.lectures.length)} onClick={() => void finishSources()}>다 넣었어요 →</Button>
                  </div>
                </>
              )}
              {f.id === 'toc' && (
                <AiTask ai={PROCESS_AI} zipName={`${subject.name}_가공_차례.zip`} onZip={() => void tocZip()} asked={tocAsked} resultName="가공_차례.json" accept=".json,.zip,.md,.txt" onFiles={(fs) => withText(applyTocText)(fs)} busy={!!busy}>
                  <p className="mk-what">교재 앞쪽의 차례를 보고 장마다 쪽 범위를 읽어요.</p>
                </AiTask>
              )}
              {f.id === 'pick' && (
                <>
                  <p className="mk-what">수업에서 다루는 장을 눌러 고르고, 다 골랐으면 아래 버튼을 눌러요.</p>
                  <div className="mk-chapters" role="group" aria-label="만들 장 고르기">
                    {Object.keys(proc.chapters).sort(byChapter).map((k) => {
                      const c = proc.chapters[k]!;
                      return <button key={k} className={`mk-ch ${c.make ? 'on' : ''}`} aria-pressed={c.make} disabled={!!busy || !!wb.applied[k]} onClick={() => void toggleChapter(k)} title={Object.entries(c.ranges).map(([s, r]) => `${s} ${r.from}-${r.through}쪽`).join(', ')}>{k} {c.title}</button>;
                    })}
                  </div>
                  <div className="mk-next">
                    <span>고른 장: {madeChapters(proc).join('·') || '없음'}</span>
                    <Button variant="primary" disabled={!!busy || !madeChapters(proc).length} onClick={() => void finishPick()}>이 장으로 →</Button>
                  </div>
                </>
              )}
              {f.id === 'read' && (
                <AiTask ai={PROCESS_AI} zipName={`${subject.name}_가공_쪽${(wb.pending ?? { run: nextRun(wb) }).run}.zip`} onZip={() => void readZip()} asked={!!wb.pending} resultName="가공_쪽.json" accept=".json,.zip,.md,.txt" onFiles={(fs) => withText(applyReadText)(fs)} busy={!!busy}
                  zipExtra={<button type="button" className="mk-text-btn" disabled={!!busy} onClick={() => void readZip(true)}>ChatGPT가 zip 안 그림을 못 보면: 쪽 PDF로 받기</button>}>
                  <p className="mk-what">남은 것: {[pstate.pages && `교재 ${pstate.pages}쪽`, pstate.whole && `사진·스캔 ${pstate.whole}개`].filter(Boolean).join(' · ') || '이번 묶음'}. 한 번에 30쪽씩 맡겨요.</p>
                </AiTask>
              )}
              {f.id === 'make' && (
                <>
                  <AiTask ai={GEN_AI} zipName={`${subject.name}.zip`} onZip={() => void genZip()} asked={waitingResult} resultName="받은것.zip" accept=".zip,.md" onFiles={(fs) => void takeResult(fs)} busy={!!busy}>
                    {Object.keys(plan).length > 0 && <ul className="mk-plan">{Object.keys(plan).sort(byChapter).map((c) => <li key={c}><strong>{c}</strong> {plan[c]!.map((s: Need) => <span key={s} className="mk-tag">{s}</span>)}</li>)}</ul>}
                  </AiTask>
                  {checks.map((c) => <CheckCard key={c.chapter} c={c} applied={!!wb.applied[c.chapter]} busy={!!busy} onApply={() => askApply([c])} />)}
                  {checks.length > 1 && checks.every((c) => !c.report.errors.length) && <Button variant="primary" disabled={!!busy} onClick={() => askApply(checks)}>모두 반영</Button>}
                </>
              )}
            </li>
          );
        })}
        {task === 'done' && (
          <li className="mk-card">
            <h2>✓ 다 만들었어요</h2>
            <p className="mk-what">새 강의노트·전사본이 생기면 위 원본 넣기의 [더 넣기]로 넣어요. 그러면 필요한 것만 다시 만들어요.</p>
            {Object.keys(wb.applied).length > 0 && <div className="mk-row"><Button variant="primary" onClick={() => onOpenSubject()}>공부 화면 보기</Button></div>}
          </li>
        )}
      </ol>

      <QuizInbox subjectId={subject.id} />

      <StatusBar working={working} notice={notice} onClose={() => setNotice(null)} />

      <Modal open={!!confirm} title="이미 반영한 장을 다시 반영할까요?" onClose={() => setConfirm(null)}
        actions={<><Button variant="ghost" onClick={() => setConfirm(null)}>취소</Button><Button variant="danger" onClick={() => { const l = confirm!; setConfirm(null); void applyAll(l); }}>다시 반영</Button></>}>
        <p>{confirm?.filter((c) => wb.applied[c.chapter]).map((c) => c.chapter).join(', ')}을 다시 반영하면 그 장의 펜·포스트잇이 사라지고 오답노트가 새로 시작해요. 친구들이 쓰기 시작한 장이면 다시 반영하지 말고 공부 화면에서 ✏️로 고쳐 주세요.</p>
      </Modal>
    </div>
  );
}

/** 화면 아래 고정 막대: 하는 중이면 무엇을·얼마나, 끝나면 무엇이 됐고 다음엔 무엇을 */
function StatusBar({ working, notice, onClose }: { working: string; notice: { tone: 'ok' | 'bad'; text: string } | null; onClose: () => void }) {
  if (!working && !notice) return null;
  const m = /(\d+)\s*\/\s*(\d+)/.exec(working);
  const pct = m ? Math.min(100, Math.round((Number(m[1]) / Math.max(1, Number(m[2]))) * 100)) : null;
  return (
    <div className={`mk-status ${working ? 'work' : notice!.tone}`} role="status" aria-live="polite">
      {working ? (
        <>
          <span className="mk-spin" aria-hidden />
          <div className="mk-status-body">
            <strong>{working}</strong>
            <small>끝날 때까지 이 탭을 닫거나 새로 고치지 마세요. 다른 탭(ChatGPT·Gemini)에 가 있어도 계속돼요.</small>
            <div className={`mk-bar ${pct === null ? 'flow' : ''}`}><i style={pct === null ? undefined : { width: `${pct}%` }} /></div>
          </div>
        </>
      ) : (
        <>
          <div className="mk-status-body"><strong>{notice!.text}</strong></div>
          <button className="mk-x" onClick={onClose} aria-label="닫기">✕</button>
        </>
      )}
    </div>
  );
}

function CheckCard({ c, applied, busy, onApply }: { c: ChapterCheck; applied: boolean; busy: boolean; onApply: () => void }) {
  const s = c.report.stats;
  const ok = !c.report.errors.length;
  return (
    <section className={`mk-check ${ok ? 'ok' : 'bad'}`} aria-label={`${c.chapter} 검사`}>
      <div className="mk-task-head">
        <strong><i className={`mk-dot ${ok ? 'ok' : 'bad'}`} aria-label={ok ? '검사 통과' : '검사 오류'} />{c.chapter}</strong>
        <Button size="small" variant="primary" disabled={!ok || busy} onClick={onApply}>{applied ? '다시 반영' : '반영'}</Button>
      </div>
      <p className="muted">단원 {s.units} · 항목 {s.items} · 펫쌤 설명 {s.supplements} · 문제 {s.quizzes} · 수업 {c.lectures.join(', ') || '없음'}</p>
      {c.missing.length > 0 && <p className="mk-warn">안 온 파일: {c.missing.join(', ')}</p>}
      {c.report.errors.length > 0 && <ul className="mk-errors">{c.report.errors.slice(0, 12).map((e, i) => <li key={i}>{e.file}{e.line ? `:${e.line}` : ''} {e.message}</li>)}{c.report.errors.length > 12 && <li>… {c.report.errors.length - 12}개 더</li>}</ul>}
      {c.report.warnings.length > 0 && <details><summary>확인할 것 {c.report.warnings.length}</summary><ul>{c.report.warnings.slice(0, 30).map((w, i) => <li key={i}>{w.file}:{w.line} {w.message}</li>)}</ul></details>}
    </section>
  );
}


/** 넣은 원본 한 줄: 교재 1 · 강의노트 2 · 수업 전사본 3 */
function sourceSummary(snap: SubjectSnapshot): string {
  return BINS.map((b) => {
    const n = b.bin === 'lecture' ? snap.lectures.filter((l) => l.transcriptText.trim()).length : snap.materials.filter((m) => m.kind === b.bin).length;
    return n ? `${b.label} ${n}` : '';
  }).filter(Boolean).join(' · ');
}
