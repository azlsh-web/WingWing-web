/**
 * 🪄 마술봉 (docs/MAGIC_V3.md) — 과목 주인이 브라우저만으로 과목을 만든다. 세 단계(사용자 결정 2026-11-17):
 *   ① 수업 자료 넣기 → [다음] 가공 zip 받기
 *   ② 수업 자료 가공: 결과 zip 넣기 → [다음] 가공 저장 + 다음 zip(가공 k/N 또는 반영) 받기
 *   ③ 사이트에 반영: 결과 zip 넣기 → [반영]
 * 할 일은 사이트의 할 일 함수(todo.ts)가 정하고, 화면은 그것을 그대로 보인다. 장 범위도 사이트가 정하고, 새 장이 많을 때만 묻는다(12-08).
 * 맡긴 일(sent)은 서버 작업대에 둬서 다른 날·기기에서 결과를 넣어도 보낸 그대로와 견준다.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useData, useRefreshSubject, useSubjectSnapshot } from '../../../data/DataProvider';
import type { Id, Material, MaterialPage, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { Button, Loading, Skel, SkelLines, TreeCheck } from '../../../ui';
import { downloadBlob, makeZip, readZipEntries } from '../magic/zip';
import { useUploads } from '../magic/uploads';
import { applyMake, applyRead } from './apply3';
import { reapplyImpact } from './apply';
import { useIntake } from './intake';
import type { Bin } from './judge';
import { MagicView, type ChangedRow, type ChapterRow, type LectureRow, type NextAction, type SourceFile, type Stage, type TaskView } from './MagicView';
import { checkMake, type MakeCheck } from './makeresult';
import { buildMakeZip, makeGuideVersions } from './makezip';
import { canvasBlob, forgetPdfs, pagesPdf, renderPage } from './pdfpages';
import { makeFigureFiles } from './makeFigureFiles';
import { isOcr, ocrMode, refineOcr, sitePending, siteRead } from './siteread';
import { applyOcrFixes, ocrPages, stopOcr } from './ocr';
import { pageFixes, type FixItem } from './ocrtext';
import { ScanRange } from './ScanRange';
import { tidyResult } from './lenient';
import { assignShorts, isPdf } from './process';
import { defaultLearningPlan, resultFiles, type MakePart } from './generation';
import { recoverPublished } from './recover';
import { checkRead, type ReadCheck } from './readresult';
import { buildReadZip, READ_GUIDE } from './readzip';
import { didNotWork, notResult, RESTART_DONE } from './magicText';
import { makePreview, mmdd, readPreview, sendList } from './summary';
import { hasConcepts, isScanBook, nextTask, pagePdfOf, readBatches, unreadPages, type ScanBook, type Task } from './todo';
import { byChapter, dropMaterial, nextRun, readWorkbench, type Sent, type Workbench } from './workbench';
import { leaveThen, useLeaveGuard } from '../../../utils/hashRoute';
import { FEATURES } from '../../../app/features';
import './make.css';

const LEAVE_ASK = '아직 일하는 중이에요. 지금 나가면 하던 일이 멈춰요. 나갈까요?';

export function MakePage({ subjectId, onBack, onOpenSubject }: { subjectId: Id; onBack: () => void; onOpenSubject: (nodeId?: Id) => void }) {
  const port = useData();
  const { data: snap, isError } = useSubjectSnapshot(subjectId);
  const wbQuery = useQuery({ queryKey: ['workbench', subjectId], queryFn: () => port.getWorkbench(subjectId) });
  const client = useQueryClient();
  useEffect(() => () => forgetPdfs(), []);
  if (isError || wbQuery.isError) return <div className="mk-page"><p role="alert">불러오지 못했어요. {FEATURES.coMakers ? '🪄는 과목 주인과 함께 만드는 사람만 쓸 수 있어요.' : '🪄는 과목 주인만 쓸 수 있어요.'}</p><Button onClick={onBack}>← 돌아가기</Button></div>;
  if (!snap || !wbQuery.data) return (
    <div className="mk-page">
      <Loading what="만들기" className="ui-skel-stack">
        <Skel h={26} w="34%" />
        <Skel h={96} w="100%" />
        <SkelLines n={3} />
        <Skel h={96} w="100%" />
      </Loading>
    </div>
  );
  return <Make key={subjectId} snap={snap} initial={wbQuery.data} onBack={onBack} onOpenSubject={onOpenSubject} onSaved={() => void client.invalidateQueries({ queryKey: ['workbench', subjectId] })} />;
}

/** 넣은 결과 zip을 검사한 것 — [반영]을 누를 때까지 화면에만 둔다 */
/** fixes = 사이트가 고쳐서 받은 형식 실수 (너그러운 수신) */
type Got =
  | { kind: '가공'; check: ReadCheck; images: Record<string, Blob>; fixes: string[] }
  | { kind: '만들기'; check: MakeCheck; impact?: Record<string, string>; fixes: string[] }; // impact = 이미 있는 장에 겹칠 때 빠지는 것 (장 → 한 줄)

const BIN_OF: Record<Material['kind'], Bin> = { textbook: 'textbook', slides: 'slides', 'past-exam': 'past-exam', other: 'other' };
/** 만들 새 장이 이보다 많으면 이번 zip에 담을 장을 묻는다 (한 번에 너무 많으면 AI 결과가 흐려진다) */
const MANY_CHAPTERS = 3;

function Make({ snap, initial, onBack, onOpenSubject, onSaved }: { snap: SubjectSnapshot; initial: { data: Record<string, unknown>; updatedAt: string | null }; onBack: () => void; onOpenSubject: (nodeId?: Id) => void; onSaved: () => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const [wb, setWb] = useState<Workbench>(() => recoverPublished(readWorkbench(initial.data), snap));
  const base = useRef(initial.updatedAt);
  const [busy, setBusy] = useState('');
  const [sourceBusy, setSourceBusy] = useState('');
  // 방금 끝난 일 + 다음 할 일 — 다음 일을 시작할 때까지 아래 막대에 남는다
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [got, setGot] = useState<Got | null>(null);
  // 장이 많을 때 고른 장 (저장하지 않는다 — 그때그때 묻는다)
  const [pick, setPick] = useState<string[] | null>(null);
  // 방금 반영한 장 — 다음 일을 시작하면 지운다
  const [changed, setChanged] = useState<string[] | null>(null);
  // ② [다음]이 가공을 저장하고 다음 zip을 만드는 동안엔 맡긴 일이 잠깐 비어도 ② 화면을 그대로 둔다
  const [hold, setHold] = useState<{ stage: Stage; view: TaskView | null } | null>(null);
  const uploads = useUploads(snap.subject.id).filter((u) => u.status !== 'done' && u.status !== 'error');
  const working = busy || sourceBusy || (uploads.length ? `파일 넣는 중 · ${uploads[0]!.name} ${uploads[0]!.status === 'reading' ? `글자 읽기 ${uploads[0]!.page ?? 0}/${uploads[0]!.total ?? '?'}` : uploads[0]!.status === 'splitting' ? '큰 원본 나누기' : uploads[0]!.status === 'saving' ? '저장' : '기다리는 중'}${uploads.length > 1 ? ` (남은 파일 ${uploads.length - 1})` : ''}` : '');
  // 하는 동안 탭을 닫거나 새로 고치면 멈춘다 — 브라우저가 한 번 묻게 한다
  useEffect(() => {
    if (!working) return;
    const stop = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [working]);
  // 앱 안의 나가기(뒤로 · 공부하러 가기 · 왼쪽 줄 🏠 · ⚙ 안 요금제)는 브라우저가 묻지 않는다 — 일하는 중이면 한 번 묻는다. 나가면 올리던 파일 · 만들던 zip이 멈춘다
  useLeaveGuard(!!working, LEAVE_ASK);
  const leave = (go: () => void) => () => leaveThen(go);

  const subject = snap.subject;
  const mats = snap.materials;
  const intake = useIntake({ snap, onBusy: setSourceBusy, onDone: (text) => setNotice({ tone: 'ok', text }) });
  // 과목 저장 공간 (한도 250MB 기본) — 자료가 늘거나 줄면 다시 잰다
  const storage = useQuery({ queryKey: ['subject-storage', snap.subject.id, mats.length], queryFn: () => port.getSubjectStorage(snap.subject.id) }).data;
  // 자료가 늘면 짧은 이름(교재·노트1 …)을 붙인다 — 저장은 무언가를 할 때 함께
  const proc = useMemo(() => assignShorts(wb.processed, mats), [wb.processed, mats]);
  const wbp: Workbench = { ...wb, processed: proc };
  const lectureDates = snap.lectures.filter((l) => l.transcriptText.trim()).map((l) => l.date).sort();
  // 맡겨 둔 일이 있으면 그 일, 없으면 지금 할 일. 새 장이 많으면 고른 장만 (기본 앞 몇 장)
  // 글자 자료(글자 PDF·md·txt)는 사이트가 먼저 읽는다 — 다 읽기 전엔 할 일을 정하지 않는다
  const pending = wb.sent ? [] : sitePending(proc, mats);
  const full: Task | null = wb.sent || pending.length ? null : nextTask({ materials: mats, wb: wbp, lectures: lectureDates });
  const many = full?.kind === '만들기' && full.chapters.length > MANY_CHAPTERS ? full.chapters : null;
  const only = many ? (pick ?? many.slice(0, MANY_CHAPTERS)).filter((c) => many.includes(c)) : undefined;
  const task: Task | null = wb.sent?.task ?? (only ? nextTask({ materials: mats, wb: wbp, lectures: lectureDates, only }) : full);

  async function save(next: Workbench) {
    const r = await port.saveWorkbench(subject.id, next as unknown as Record<string, unknown>, base.current);
    base.current = r.updatedAt;
    setWb(next);
    onSaved();
  }
  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setNotice(null);
    setChanged(null);
    try { await fn(); }
    // 저장 실패 · 영어 오류도 한국어 한 줄로 막대에 남긴다 (반응 없이 지나가지 않게)
    catch (e) { setNotice({ tone: 'bad', text: didNotWork(e) }); }
    finally { setBusy(''); }
  }

  // ── 사이트 가공: 글자 자료를 넣으면 쪽 글로 찍힌 쪽·장을 정한다 (AI 왕복 없이). 장을 못 찾은 글자 교재는 AI 가공으로
  const tried = useRef(new Set<string>());
  const pendingKey = pending.map((m) => m.id).join(',');
  useEffect(() => {
    if (!pendingKey || busy || sourceBusy || uploads.length || tried.current.has(pendingKey)) return;
    tried.current.add(pendingKey);
    void run('사이트가 자료 읽는 중…', async () => {
      const pages: Record<Id, MaterialPage[]> = {};
      // 글자 인식을 못 한 자료(원본 파일 없음·깨진 PDF)는 예전처럼 AI 가공으로 — 하나 때문에 나머지를 못 읽지 않게
      const ocrFailed: Id[] = [];
      for (const [i, m] of pending.entries()) {
        setBusy(`사이트가 자료 읽는 중 ${i + 1}/${pending.length} · ${m.name}`);
        if (!isOcr(proc, m)) { pages[m.id] = await port.getMaterialPages(m.id); continue; }
        // 글자 0자 PDF: 브라우저 글자 인식 (교재는 쪽 머리·꼬리 띠만, 나머지는 전체). 읽은 쪽은 바로 저장돼 끊겨도 이어서
        try { pages[m.id] = await ocrPages(port, m, Array.from({ length: m.pageCount }, (_, k) => k + 1), ocrMode(m), (k, n) => setBusy(`글자 읽는 중 ${k}/${n} · ${m.name}`)); }
        catch { ocrFailed.push(m.id); }
      }
      await stopOcr();
      // 읽는 것은 pending만, 장 나누기는 모든 자료로 다시
      const base = ocrFailed.length ? { ...proc, aiRead: [...new Set([...(proc.aiRead ?? []), ...ocrFailed])] } : proc;
      const r = siteRead(base, mats, pages);
      r.toAi.push(...ocrFailed);
      await save({ ...wbp, processed: r.processed });
      for (const m of pending) {
        const off = r.processed.materials[m.id]?.pageOffset;
        if (off !== undefined && off !== m.pageOffset) await port.updateMaterial(m.id, { pageOffset: off });
      }
      const ok = pending.filter((m) => !r.toAi.includes(m.id)).map((m) => m.name);
      setNotice({ tone: 'ok', text: `✓ 사이트가 읽었어요: ${ok.join(', ') || '없음'}${r.toAi.length ? `. 장 번호를 못 찾은 ${r.toAi.length}개는 AI 가공으로 보내요` : ''}` });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingKey, busy, sourceBusy, uploads.length]);

  /**
   * 글자 0자 PDF 만들기 준비 (DECISIONS 2026-12-08): 만들 장의 쪽을 전체로 읽는다. 교재는 장 앞 3쪽도 읽어 본문의 절 번호로 장 첫 쪽(표지)을 찾고
   * 장·쪽을 다시 정한다 — 그러면 쪽 PDF도 다시 정해진다. 이미 읽은 쪽은 건너뛰어 다시 받기·이어서 하기가 빠르다.
   */
  async function readForMake(t: Extract<Task, { kind: '만들기' }>, w: Workbench) {
    let p = w.processed;
    const read: Material[] = [];
    for (const c of t.chapters) for (const [short, r] of Object.entries(p.chapters[c]?.ranges ?? {})) {
      const pm = Object.values(p.materials).find((x) => x.short === short);
      const m = pm && mats.find((x) => x.id === pm.materialId);
      if (!m || !isPdf(m) || !isOcr(p, m)) continue;
      const o = pm.pageOffset ?? 0;
      const from = Math.max(1, r.from + o - (m.kind === 'textbook' ? 3 : 0));
      const through = Math.min(m.pageCount, r.through + o);
      await ocrPages(port, m, Array.from({ length: through - from + 1 }, (_, k) => from + k), 'full', (k, n) => setBusy(`글자 읽는 중 ${k}/${n} · ${m.name} ${c}`));
      if (!read.includes(m)) read.push(m);
    }
    if (!read.length) return { t, w };
    await stopOcr();
    for (const m of read) p = refineOcr(p, mats, m, await port.getMaterialPages(m.id));
    const pagePdf = pagePdfOf(p, mats, t.chapters);
    const { pagePdf: _old, ...rest } = t;
    void _old;
    return { t: { ...rest, ...(pagePdf.length ? { pagePdf } : {}) }, w: { ...w, processed: p } };
  }

  // ── zip 만들어 내려받기. sent가 있으면 다시 받기(같은 일·같은 번호), 없으면 새로 맡긴다
  async function sendZip(t: Task, w: Workbench, sent?: Sent, batch?: Sent['batch']) {
    const n = sent?.n ?? nextRun(w);
    const p = w.processed;
    const files: { name: string; blob: Blob }[] = [];
    // zip과 같이 올리는 쪽 PDF (스캔 가공의 쪽 · 글자 자료 만들기의 장 쪽) — AI가 zip 안 쪽 그림을 못 열어도 보게
    let pdf: Blob | undefined;
    const label = t.kind === '가공' ? `가공 zip${batch && batch.of > 1 ? ` ${batch.k}/${batch.of}` : ''}` : '반영 zip';
    if (t.kind === '가공') {
      const plan = buildReadZip({ subject: subject.name, run: n, asks: t.asks, materials: mats, processed: p });
      for (const [name, text] of Object.entries(plan.texts)) files.push({ name, blob: new Blob([text]) });
      for (const [i, pg] of plan.pages.entries()) {
        setBusy(`${label} 만드는 중 · 쪽 그림 ${i + 1}/${plan.pages.length}`);
        const m = mats.find((x) => x.id === pg.materialId)!;
        files.push({ name: pg.path, blob: await canvasBlob(await renderPage(port, m, pg.pdfPage), 'image/jpeg') });
      }
      if (plan.pages.length) pdf = await pagesPdf(port, mats, plan.pages, (s) => setBusy(`${label} 만드는 중 · ${s}`));
      for (const c of plan.copies) {
        const m = mats.find((x) => x.id === c.materialId)!;
        const url = await port.getMaterialFileUrl(m);
        // 원본을 보관하지 않은 글 파일은 뽑아 둔 글자로
        files.push({ name: c.path, blob: url ? await (await fetch(url)).blob() : new Blob([(await port.getMaterialPages(m.id)).map((x) => x.text).join('\n\n')]) });
      }
    } else {
      // 글자 0자 PDF: 만들 장 쪽을 전체로 읽고(장 첫 쪽을 찾으려 앞 3쪽도) 장·쪽을 다시 정한다
      ({ t, w } = await readForMake(t, w));
      setBusy(`${label} 만드는 중…`);
      const pageText = { ...w.processed.pageText };
      const fixes: Record<string, FixItem[]> = {};
      for (const c of t.chapters) for (const [short, r] of Object.entries(w.processed.chapters[c]!.ranges)) {
        const pm = Object.values(w.processed.materials).find((m) => m.short === short);
        if (!pm) throw new Error(`${c}의 자료 ${short}를 찾지 못했어요.`);
        const pages = await port.getMaterialPages(pm.materialId);
        // 쪽 띠만 읽은 쪽은 내용이 아니다. 전체를 읽은 쪽은 받은 교정이 들어간 쪽 글이 맞다(작업대에 옮겨 둔 옛 글보다 앞)
        const full = Object.fromEntries(pages.filter((pg) => pg.ocr === 'full').map((pg) => [String(pg.page), pg.text]));
        pageText[pm.materialId] = { ...Object.fromEntries(pages.filter((pg) => !pg.ocr).map((pg) => [String(pg.page), pg.text])), ...pageText[pm.materialId], ...full };
        const o = pm.pageOffset ?? 0;
        const items = pages.filter((pg) => pg.ocr === 'full' && pg.page - o >= r.from && pg.page - o <= r.through).flatMap((pg) => pageFixes(short, pm.materialId, pg));
        if (items.length) fixes[c] = [...(fixes[c] ?? []), ...items];
      }
      w = { ...w, processed: { ...w.processed, pageText } };
      const fixCount = Object.values(fixes).reduce((k, xs) => k + xs.length, 0);
      t = { ...t, ...(fixCount ? { fixes: fixCount } : {}) };
      const lectureTexts = Object.fromEntries(snap.lectures.map((l) => [l.date, l.transcriptText]));
      // 학습 그림 원본도 zip에 함께 (그림목록.md가 경로를 적는다) — 글자 인식으로 장·쪽이 다시 정해졌으니 w.processed 기준
      const chapters = new Set(t.chapters);
      const figures = w.processed.figures.filter((f) => chapters.has(f.chapter));
      const attachments = await makeFigureFiles(port, snap, w.processed, figures, t.chapters, (i) =>
        setBusy(`${label} 만드는 중 · 학습 그림 ${i + 1}/${figures.length}`));
      files.push(...attachments.files);
      const texts = buildMakeZip({ subject: subject.name, run: n, task: t, wb: w, materials: mats, lectureTexts, fixes, figurePaths: attachments.paths });
      for (const [name, text] of Object.entries(texts)) files.push({ name, blob: new Blob([text]) });
      if (t.pagePdf?.length) pdf = await pagesPdf(port, mats, t.pagePdf, (s) => setBusy(`${label} 만드는 중 · ${s}`));
    }
    setBusy(`${label} 묶는 중…`);
    t = { ...t, files: files.map((f) => f.name) };
    const zip = await makeZip(files);
    const at = new Date().toISOString();
    let next: Workbench = { ...w, sent: { n, at, kind: t.kind, task: t, ...(batch ? { batch } : {}) } };
    if (!sent) {
      const what = t.kind === '가공' ? `쪽 ${t.asks.reduce((k, a) => k + (a.pdfPages?.length ?? 1), 0)}` : [t.chapters.join('·'), t.lectures.map(mmdd).join('·')].filter(Boolean).join(' / 수업 ');
      next = { ...next, runs: [...w.runs, { n, at, kind: t.kind, ai: t.ai, chapters: t.kind === '만들기' ? t.chapters : [], guides: t.kind === '가공' ? `가공 판 ${READ_GUIDE.version}` : makeGuideVersions(), plan: what }] };
    }
    await save(next);
    setGot(null);
    downloadBlob(zip, zipName(n, t.kind));
    // 두 파일을 한꺼번에 받으면 브라우저가 둘째를 막을 때가 있어 잠깐 띄운다
    if (pdf) { const b = pdf; setTimeout(() => downloadBlob(b, pdfName(n, t.kind)), 600); }
  }
  const zipName = (n: number, kind: Task['kind']) => `${subject.name}_${kind === '가공' ? '가공' : '반영'}_${n}.zip`;
  const pdfName = (n: number, kind: Task['kind']) => `${subject.name}_${kind === '가공' ? '가공' : '반영'}_${n}_쪽.pdf`;
  const hasPdf = (t: Task) => (t.kind === '가공' ? t.asks.some((a) => a.pdfPages?.length) : !!t.pagePdf?.length);

  // ① [다음]: 지금 할 일의 zip을 받는다 (가공이면 몇 개인지 세어 1/N)
  const addNext = () => run('zip 만드는 중…', async () => {
    if (!task) return;
    await sendZip(task, wbp, undefined, task.kind === '가공' ? { k: 1, of: readBatches(proc, mats) } : undefined);
  });
  const redownload = () => run('zip 만드는 중…', async () => {
    if (wb.sent) await sendZip(wb.sent.task, wbp, wb.sent, wb.sent.batch);
  });

  // ── 3 결과 zip 넣기 → 검사 → 받은 것 미리보기
  const takeResult = (files: File[]) => run('결과 읽는 중…', async () => {
    const sent = wb.sent;
    if (!sent) throw new Error('먼저 ①에서 [다음]으로 zip을 받아 AI에 보내요');
    const wrong = notResult(files.map((f) => f.name));
    if (wrong) throw new Error(wrong);
    const rawTexts: Record<string, string> = {};
    const rawImages: Record<string, Blob> = {};
    let nested = false;
    const put = async (name: string, blob: Blob, depth = 0): Promise<void> => {
      if (/\.(md|markdown|json|txt)$/i.test(name)) rawTexts[name] = await blob.text();
      else if (/\.(png|jpe?g|webp)$/i.test(name)) rawImages[name] = blob;
      // zip 안의 zip(결과.zip을 한 번 더 묶음)도 연다 — 한 겹까지만
      else if (/\.zip$/i.test(name) && depth === 0) { nested = true; for (const e of await readZipEntries(blob)) await put(e.name, e.blob, 1); }
    };
    for (const f of files) {
      if (/\.zip$/i.test(f.name)) for (const e of await readZipEntries(f)) await put(e.name, e.blob, 0);
      else await put(f.name, f, 1);
    }
    // 너그러운 수신: 흔한 형식 실수를 고쳐서 받고, 고친 것은 미리보기에 보인다
    const task0 = sent.task;
    const job = JSON.stringify(task0.kind === '가공' ? { 작업: '가공', 과목: subject.name, 번호: sent.n } : { 작업: '만들기', 과목: subject.name, 번호: sent.n, 범위: task0.chapters });
    const tidy = tidyResult(rawTexts, rawImages, { kind: task0.kind, job, ...(task0.kind === '만들기' ? { chapters: task0.chapters } : {}) });
    const { texts, images } = tidy;
    const fixes = nested ? ['zip 안의 zip을 열어 읽음', ...tidy.fixes] : tidy.fixes;
    if (sent.task.kind === '가공') {
      setGot({ kind: '가공', images, fixes, check: checkRead({ run: sent.n, asks: sent.task.asks, materials: mats, processed: proc, texts, images: Object.keys(images) }) });
    } else {
      const t = sent.task;
      const check = checkMake({ run: sent.n, chapters: t.chapters, lectures: t.lectures, processed: proc, texts, parts: t.parts, existing: wb.results, subject: subject.name, ...(t.pagePdf ? { pagePdf: t.pagePdf } : {}) });
      setGot({ kind: '만들기', check, fixes });
      // 이미 있는 장: 반영 전에 빠지는 항목·숨길 문제를 알린다 (기록 달린 항목은 DB가 남긴다)
      const impact: Record<string, string> = {};
      const jobs = await port.listApplyJobs(subject.id);
      for (const r of check.chapters) {
        if (!r.parsed || r.missing.length || r.report?.errors.length) continue;
        try { impact[r.chapter] = await reapplyImpact(port, snap, wbp, { chapter: r.chapter, parsed: r.parsed, ...(r.parts ? { parts: r.parts } : {}) }, jobs); }
        catch (e) { impact[r.chapter] = `반영할 수 없어요: ${(e as Error).message}`; }
      }
      if (Object.values(impact).some(Boolean)) setGot({ kind: '만들기', check, impact, fixes });
      const review = check.rejected ? [check.rejected] : makePreview(check, proc).flatMap((r) => r.errors.map((e) => `${r.what}: ${e}`));
      await save({ ...wb, runs: wb.runs.map((r) => r.n === sent.n ? { ...r, review, result: review.length ? `검사 오류 ${review.length}개` : '검사 통과 · 반영 전' } : r) });
    }
  });

  // ── ② [다음]: 가공 결과를 저장(쪽 글·그림 올리기) → 다음 zip(가공 k+1/N 또는 반영)을 바로 받는다
  const readNext = () => { setHold({ stage, view }); void run('가공 결과 넣는 중…', async () => {
    if (got?.kind !== '가공' || !wb.sent) return;
    const n = wb.sent.n;
    const prev = wb.sent.batch;
    let next = await applyRead(port, snap, wbp, got.check, mats, got.images, setBusy);
    // 교재의 쪽 차이는 자료에도 적는다 (공부 화면의 출처 쪽 보기가 쓴다)
    for (const m of mats) {
      const off = next.processed.materials[m.id]?.pageOffset;
      if (off !== undefined && off !== m.pageOffset) await port.updateMaterial(m.id, { pageOffset: off });
    }
    const left = got.check.problems.length;
    next = { ...next, runs: next.runs.map((r) => (r.n === n ? { ...r, result: `쪽 ${got.check.pages.length} · 그림 ${got.check.figures.length}${left ? ` · 빠짐 ${left}` : ''}` } : r)) };
    await save(next);
    await refresh(subject.id);
    const nt = nextTask({ materials: mats, wb: next, lectures: lectureDates });
    if (nt) {
      const k = (prev?.k ?? 1) + 1;
      await sendZip(nt, next, undefined, nt.kind === '가공' ? { k, of: k - 1 + readBatches(next.processed, mats) } : undefined);
    } else setGot(null);
    setNotice({ tone: 'ok', text: `✓ 쪽 ${got.check.pages.length}개 · 그림 ${got.check.figures.length}개를 넣었어요${left ? '. 빠진 쪽은 다음 zip으로 다시 보내요' : ''}` });
  }).finally(() => setHold(null)); };

  // ── ③ [반영]
  const apply = () => run('사이트에 반영하는 중…', async () => {
    if (got?.kind !== '만들기' || !wb.sent) return;
    const n = wb.sent.n;
    const r = await applyMake(port, subject.id, wbp, got.check, mats, snap.lectures, setBusy);
    // 글자 인식 교정: 장 반영과 따로 — 장이 빠져도 받은 교정은 쪽 글에 넣는다
    let fixed = 0;
    if (got.check.fixes) {
      setBusy('교정을 쪽 글에 넣는 중…');
      const f = await applyOcrFixes(port, r.wb.processed, got.check.fixes);
      fixed = f.applied;
      r.wb = { ...r.wb, processed: f.processed };
    }
    const sentFixes = wb.sent.task.kind === '만들기' ? wb.sent.task.fixes : undefined;
    const fixNote = sentFixes ? ` · 교정 ${fixed}/${sentFixes}` : '';
    const next: Workbench = { ...r.wb, runs: r.wb.runs.map((x) => (x.n === n ? { ...x, result: `반영 ${[...r.done.chapters, ...r.done.lectures.map(mmdd)].join('·')}${r.done.skipped.length ? ` · 뺌 ${r.done.skipped.join('·')}` : ''}${fixNote}` } : x)) };
    delete next.sent;
    await save(next);
    setGot(null);
    setPick(null);
    await refresh(subject.id);
    setChanged([...r.done.chapters].sort(byChapter));
    if (r.done.skipped.length) setNotice({ tone: 'bad', text: `뺀 것(${r.done.skipped.join(', ')})은 ① [다음]으로 다시 보내요` });
  });
  const restart = () => void run('요청 정리 중…', async () => {
    const next: Workbench = { ...wb, runs: wb.runs.map((r) => r.n === wb.sent?.n ? { ...r, result: '취소' } : r) };
    // 취소한 [다시 만들기]는 대기에서도 뺀다 — 안 그러면 다음 zip에 저절로 다시 담긴다
    const t = wb.sent?.task;
    if (t?.kind === '만들기' && next.learning) next.learning = { ...next.learning, pending: Object.fromEntries(Object.entries(next.learning.pending).filter(([c]) => !t.chapters.includes(c))) };
    delete next.sent;
    await save(next);
    setGot(null);
    setNotice({ tone: 'ok', text: RESTART_DONE });
  });
  const retry = () => void run('검사 피드백을 담아 다시 만드는 중…', async () => {
    if (!wb.sent) return;
    const t = wb.sent.task;
    const next = { ...wb }; delete next.sent;
    await sendZip(t, next);
  });
  // ── 장마다 다시 만들기: 고른 종류를 그 장의 대기로 두고 피드백을 저장한 뒤, 그 장만 담은 zip을 바로 받는다
  const remake = (chapter: string, parts: MakePart[], feedback: string) => void run(`${chapter} 다시 만들 zip 만드는 중…`, async () => {
    const learning = wb.learning ?? defaultLearningPlan();
    const w: Workbench = { ...wbp, learning: { ...learning, feedback, pending: { ...learning.pending, [chapter]: parts } } };
    const t = nextTask({ materials: mats, wb: w, lectures: lectureDates, only: [chapter] });
    if (!t) { await save(w); return; }
    await sendZip(t, w, undefined, t.kind === '가공' ? { k: 1, of: readBatches(w.processed, mats, [chapter]) } : undefined);
  });
  // ── 넣은 자료 지우기 (확인은 화면이 받는다). 작업대에서도 그 자료를 빼야 다음 zip이 안 멈춘다
  const deleteFile = (f: SourceFile) => void run(`${f.name} 지우는 중…`, async () => {
    await port.deleteMaterial(f.id);
    await save(dropMaterial(wbp, f.id));
    await refresh(subject.id);
    setNotice({ tone: 'ok', text: `✓ ${f.name}을 지웠어요` });
  });

  // ── 화면에 넘길 모양
  const files = Object.fromEntries((['textbook', 'slides', 'past-exam', 'lecture', 'other'] as Bin[]).map((b) => [b, [] as SourceFile[]])) as Record<Bin, SourceFile[]>;
  for (const m of mats) files[BIN_OF[m.kind]].push({ id: m.id, name: m.name, tone: (isPdf(m) ? unreadPages(proc, m).length > 0 : !proc.readIds.includes(m.id)) ? 'wait' : 'ok' });
  const seen = new Set(proc.lecturesSeen ?? []);
  for (const d of lectureDates) files.lecture.push({ id: d, name: `${mmdd(d)} 수업`, tone: seen.has(d) ? 'ok' : 'wait' });
  const chapters: ChapterRow[] = Object.keys(proc.chapters).sort(byChapter).map((c) => {
    const r = resultFiles(wb.results[c]);
    return { key: c, title: proc.chapters[c]!.title, concept: hasConcepts(wbp, c), explain: ['딱쌤', '다정쌤', '야야쌤'].every((s) => !!r[`설명_${s}.md`]?.trim()), quiz: !!r['문제.md']?.trim(), made: !!wb.applied[c] };
  });
  const lectures: LectureRow[] = lectureDates.map((d) => ({ id: d, date: mmdd(d), done: seen.has(d) }));
  // 단계: 맡긴 일이 있으면 그 단계, 없으면 할 일이 있을 때 ①, 다 했으면 '다 됐어요'
  const sent = wb.sent;
  // '다 됐어요'는 반영한 장이 있고 할 일이 없을 때만 — 전사본만 넣었으면 장이 없어 기다리는 중이라 ①에 둔다
  const stage: Stage = hold ? hold.stage : sent ? (sent.kind === '가공' ? 'read' : 'make') : !full && Object.keys(wb.applied).length ? 'done' : 'add';
  const view: TaskView | null = hold ? hold.view : sent ? { ai: sent.task.ai, zipName: zipName(sent.n, sent.kind), ...(hasPdf(sent.task) ? { pdfName: pdfName(sent.n, sent.kind) } : {}), ...(sent.batch ? { batch: sent.batch } : {}), sending: sendList(sent.task, mats, proc, snap.lectures) } : null;
  const okGot = !!got && !got.check.rejected;
  const nextAction: NextAction | undefined = stage === 'read'
    ? { label: sent?.batch && sent.batch.k < sent.batch.of ? `다음: 가공 zip ${sent.batch.k + 1}/${sent.batch.of} 받기` : '다음: 반영 zip 받기', can: okGot && got?.kind === '가공' && got.check.pages.length > 0, onClick: readNext }
    : stage === 'make' ? { label: '반영', can: okGot && got?.kind === '만들기' && makePreview(got.check, proc).some((r) => r.ok), onClick: () => void apply() } : undefined;
  const addNextLabel = sent ? undefined : task ? (task.kind === '가공' ? '다음: 가공 zip 받기' : '다음: 반영 zip 받기') : undefined;
  const changedRows: ChangedRow[] | undefined = changed?.map((c) => {
    const nodeId = chapterNode(snap, wb, c);
    return { key: c, title: proc.chapters[c]?.title ?? '', ...(nodeId ? { onGo: () => onOpenSubject(nodeId) } : {}) };
  });
  const pickTree: TreeNode[] = (many ?? []).map((c, i) => ({ id: c, subjectId: '', parentId: null, kind: 'chapter', label: `${c} ${proc.chapters[c]?.title ?? ''}`, position: String(i), children: [] }));
  const plan = !sent && (task || many) ? (
    <>
      {many && <div className="mv-pick"><p>장이 많아요. 이번 zip에 담을 장을 골라요</p><TreeCheck tree={pickTree} value={only ?? []} onChange={setPick} label="이번에 만들 장" /></div>}
      {task && <div className="mv-send" aria-label="이번 zip에 담을 것"><p className="mv-send-h">이번 zip</p><ul>{sendList(task, mats, proc, snap.lectures).lines.map((l, i) => <li key={i}><span>{l.what}</span><span className="muted">{l.detail}</span></li>)}</ul></div>}
    </>
  ) : undefined;
  // 스캔 교재: 고른 쪽을 다 가공했거나 아직 안 골랐으면 다음 장 쪽을 묻는다 (고른 쪽 가공이 남았으면 [다음]이 그 zip)
  const scanBooks: ScanBook[] = sent ? [] : mats.filter((m) => isScanBook(proc, m) && !(task?.kind === '가공' && task.asks.some((a) => a.materialId === m.id)))
    .map((m) => ({ m, chosen: proc.wantPages?.[m.id] ?? [], ...(proc.materials[m.id]?.pageOffset !== undefined ? { offset: proc.materials[m.id]!.pageOffset } : {}) }));
  const scan = scanBooks.length ? <ScanRange books={scanBooks} disabled={!!working} onAdd={(m, r) => void run('쪽 고르는 중', async () => {
    await save({ ...wbp, processed: { ...proc, wantPages: { ...proc.wantPages, [m.id]: [...(proc.wantPages?.[m.id] ?? []), r] } } });
    setNotice({ tone: 'ok', text: `✓ ${m.name} PDF ${r.from}~${r.through}쪽을 골랐어요. [다음]으로 가공 zip을 받아요` });
  })} /> : undefined;
  const retryButton = got?.kind === '만들기' && (got.check.rejected || makePreview(got.check, proc).some((r) => r.errors.length)) && <div className="mv-act"><Button onClick={retry} disabled={!!working}>검사 오류를 담아 다시 맡기기</Button></div>;

  return (
    <>
      <MagicView subjectName={subject.name} stage={stage} files={files} lectures={lectures} chapters={chapters} task={view} working={working} notice={notice}
        storage={storage} onBack={leave(onBack)} onOpenStudy={Object.keys(wb.applied).length ? leave(() => onOpenSubject()) : undefined}
        onSourceFiles={(bin, f) => void intake.take(bin, f)}
        onAddNext={addNextLabel ? { label: addNextLabel, onClick: () => void addNext() } : undefined}
        onRedownload={() => void redownload()} onResult={(f) => void takeResult(f)}
        got={got && sent && <><Preview got={got} task={sent.task} wb={wbp} mats={mats} />{retryButton}</>}
        next={nextAction}
        extra={intake.extra}
        plan={plan}
        scan={scan}
        changed={changedRows}
        onDeleteFile={sent ? undefined : deleteFile}
        feedback={wb.learning?.feedback ?? ''}
        onRemake={sent ? undefined : remake}
        onRestart={sent ? restart : undefined} />
    </>
  );
}

/** 장 키 → 공부 화면에서 열 장 노드. 반영한 항목의 블록에서 맨 위 노드로 올라가고, 없으면 장 이름으로 찾는다 */
function chapterNode(snap: SubjectSnapshot, wb: Workbench, chapter: string): Id | undefined {
  const blockId = Object.values(wb.applied[chapter]?.keys ?? {})[0];
  let node = snap.nodes.find((n) => n.id === snap.blocks.find((b) => b.id === blockId)?.nodeId);
  while (node?.parentId) node = snap.nodes.find((n) => n.id === node!.parentId);
  return (node ?? snap.nodes.find((n) => !n.parentId && n.label.startsWith(chapter)))?.id;
}

/** 받은 것 요약 — 틀린 것은 빼고 반영하고, 다음 할 일로 남는다 */
function Preview({ got, task, wb, mats }: { got: Got; task: Task; wb: Workbench; mats: Material[] }) {
  const rejected = got.check.rejected;
  if (rejected) return <div className="mv-got" role="alert"><p className="mv-reject">{rejected}</p></div>;
  if (got.kind === '가공' && task.kind === '가공') {
    const r = readPreview(got.check, task, wb.processed, mats);
    return (
      <div className="mv-got" aria-label="받은 것">
        <p className="mv-got-h">받은 것 <span className="muted">쪽 {r.pages}/{r.expected} · 그림 {r.figures}</span></p>
        {r.chapters.length > 0 && <ul>{r.chapters.map((l) => <li key={l.what}><span>{l.what}</span><span className="muted">{l.detail}</span></li>)}</ul>}
        {r.notChapters.length > 0 && <p className="muted">장이 아닌 것: {r.notChapters.join(', ')}</p>}
        {r.problems.length > 0 && <ul className="mv-errs">{r.problems.slice(0, 12).map((x) => <li key={x}>{x}</li>)}{r.problems.length > 12 && <li>… {r.problems.length - 12}개 더</li>}</ul>}
        {r.problems.length > 0 && <p className="muted">빠진 쪽은 빼고 넣고, 다음 zip으로 다시 보내요.</p>}
        <Fixes fixes={got.fixes} />
      </div>
    );
  }
  if (got.kind !== '만들기') return null;
  const rows = makePreview(got.check, wb.processed);
  const bad = rows.filter((r) => !r.ok).length;
  return (
    <div className="mv-got" aria-label="받은 것">
      <p className="mv-got-h">받은 것</p>
      <ul>
        {rows.map((r) => (
          <li key={r.what}>
            <span><i className={`mv-dot ${r.ok ? 'on' : 'bad'}`} role="img" aria-label={r.ok ? '검사 통과' : '검사 오류'} />{r.what}</span>
            <span className="muted">{r.detail}</span>
            {r.errors.length > 0 && <ul className="mv-errs">{r.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}{r.errors.length > 8 && <li>… {r.errors.length - 8}개 더</li>}</ul>}
          </li>
        ))}
      </ul>
      {Object.entries(got.impact ?? {}).filter(([, t]) => t).map(([c, t]) => <p key={c} className="mv-impact">{c} 다시 반영: {t}</p>)}
      {bad > 0 && <p className="muted">빨간 것은 빼고 반영하고, 다음에 다시 맡겨요.</p>}
      <OcrFixes got={Object.keys(got.check.fixes ?? {}).length} sent={task.kind === '만들기' ? task.fixes : undefined} errors={got.check.fixErrors} />
      <Fixes fixes={got.fixes} />
    </div>
  );
}

/** 글자 인식 교정: 보낸 목록 칸 중 AI가 고쳐 보낸 수. 안 왔거나 틀린 칸은 장 반영을 막지 않는다 */
function OcrFixes({ got, sent, errors = [] }: { got: number; sent: number | undefined; errors?: string[] }) {
  if (!sent && !got && !errors.length) return null;
  return (
    <>
      <p className="muted mv-fixes">교정 {got}{sent ? `/${sent}` : ''}곳</p>
      {errors.length > 0 && <ul className="mv-errs">{errors.slice(0, 6).map((e) => <li key={e}>{e}</li>)}{errors.length > 6 && <li>… {errors.length - 6}개 더</li>}</ul>}
    </>
  );
}

/** 사이트가 고쳐서 받은 형식 실수 — 몰래 바꾸지 않고 무엇을 고쳤는지 보인다 */
function Fixes({ fixes }: { fixes: string[] }) {
  if (!fixes.length) return null;
  return <p className="muted mv-fixes">고쳐서 받음 {fixes.length}: {fixes.join(' · ')}</p>;
}
