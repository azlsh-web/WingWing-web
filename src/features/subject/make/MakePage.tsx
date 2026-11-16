/**
 * 🪄 마술봉 v3 (docs/MAGIC_V3.md, 화면 승인 2026-11-16) — 과목 주인이 브라우저만으로 과목을 만든다.
 *   원본 넣기 → 할 일 카드 하나(1 zip 받기 · 2 AI에 보내기 · 3 결과 zip 넣기) → 받은 것 미리보기 → [반영]
 * 할 일은 사이트의 할 일 함수(todo.ts)가 정하고, 화면은 그것을 그대로 보인다: zip 받기 전 "이번에 보내는 것", 넣은 뒤 "받은 것".
 * 맡긴 일(sent)은 서버 작업대에 둬서 다른 날·기기에서 결과를 넣어도 보낸 그대로와 견준다.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useData, useRefreshSubject, useSubjectSnapshot } from '../../../data/DataProvider';
import type { Id, Material, SubjectSnapshot } from '../../../types/schema';
import { Button, Modal } from '../../../ui';
import { downloadBlob, makeZip, readZipEntries } from '../magic/zip';
import { useUploads } from '../magic/uploads';
import { applyMake, applyRead } from './apply3';
import { useIntake } from './intake';
import type { Bin } from './judge';
import { MagicView, type ChapterRow, type LectureRow, type SourceFile, type TaskView } from './MagicView';
import { checkMake, type MakeCheck } from './makeresult';
import { buildMakeZip, makeGuideVersions } from './makezip';
import { canvasBlob, forgetPdfs, renderPage } from './pdfpages';
import { assignShorts, isPdf } from './process';
import { QuizInbox } from './QuizInbox';
import { checkRead, type ReadCheck } from './readresult';
import { buildReadZip, READ_GUIDE } from './readzip';
import { makePreview, mmdd, readPreview, sendList } from './summary';
import { hasConcepts, nextTask, unreadPages, type Task } from './todo';
import { byChapter, nextRun, readWorkbench, type Workbench } from './workbench';
import './make.css';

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

/** 넣은 결과 zip을 검사한 것 — [반영]을 누를 때까지 화면에만 둔다 */
type Got =
  | { kind: '가공'; check: ReadCheck; images: Record<string, Blob> }
  | { kind: '만들기'; check: MakeCheck };

const BIN_OF: Record<Material['kind'], Bin> = { textbook: 'textbook', slides: 'slides', 'past-exam': 'past-exam', other: 'other' };
const when = (iso: string) => { const d = new Date(iso); return `${d.getMonth() + 1}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function Make({ snap, initial, onBack, onOpenSubject, onSaved }: { snap: SubjectSnapshot; initial: { data: Record<string, unknown>; updatedAt: string | null }; onBack: () => void; onOpenSubject: (nodeId?: Id) => void; onSaved: () => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const [wb, setWb] = useState<Workbench>(() => readWorkbench(initial.data));
  const base = useRef(initial.updatedAt);
  const [busy, setBusy] = useState('');
  const [sourceBusy, setSourceBusy] = useState('');
  // 방금 끝난 일 + 다음 할 일 — 다음 일을 시작할 때까지 아래 막대에 남는다
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [got, setGot] = useState<Got | null>(null);
  const [confirm, setConfirm] = useState<string[] | null>(null);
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
  const intake = useIntake({ snap, onBusy: setSourceBusy, onDone: (text) => setNotice({ tone: 'ok', text }) });
  // 자료가 늘면 짧은 이름(교재·노트1 …)을 붙인다 — 저장은 무언가를 할 때 함께
  const proc = useMemo(() => assignShorts(wb.processed, mats), [wb.processed, mats]);
  const wbp: Workbench = { ...wb, processed: proc };
  const lectureDates = snap.lectures.filter((l) => l.transcriptText.trim()).map((l) => l.date).sort();
  // 맡겨 둔 일이 있으면 그 일, 없으면 지금 할 일
  const task: Task | null = wb.sent?.task ?? nextTask({ materials: mats, wb: wbp, lectures: lectureDates });

  async function save(next: Workbench) {
    const r = await port.saveWorkbench(subject.id, next as unknown as Record<string, unknown>, base.current);
    base.current = r.updatedAt;
    setWb(next);
    onSaved();
  }
  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setNotice(null);
    try { await fn(); }
    catch (e) { setNotice({ tone: 'bad', text: `하지 못했어요: ${e instanceof Error ? e.message : '알 수 없는 오류'}` }); }
    finally { setBusy(''); }
  }

  // ── 1 zip 받기 (다시 받기도 같은 일·같은 번호로)
  const getZip = () => run('zip 만드는 중…', async () => {
    if (!task) return;
    const n = wb.sent?.n ?? nextRun(wb);
    const files: { name: string; blob: Blob }[] = [];
    if (task.kind === '가공') {
      const plan = buildReadZip({ subject: subject.name, run: n, asks: task.asks, materials: mats, processed: proc });
      for (const [name, text] of Object.entries(plan.texts)) files.push({ name, blob: new Blob([text]) });
      for (const [i, pg] of plan.pages.entries()) {
        setBusy(`쪽 그리는 중 ${i + 1}/${plan.pages.length}`);
        const m = mats.find((x) => x.id === pg.materialId)!;
        files.push({ name: pg.path, blob: await canvasBlob(await renderPage(port, m, pg.pdfPage), 'image/jpeg') });
      }
      for (const c of plan.copies) {
        const m = mats.find((x) => x.id === c.materialId)!;
        const url = await port.getMaterialFileUrl(m);
        // 원본을 보관하지 않은 글 파일은 뽑아 둔 글자로
        files.push({ name: c.path, blob: url ? await (await fetch(url)).blob() : new Blob([(await port.getMaterialPages(m.id)).map((p) => p.text).join('\n\n')]) });
      }
    } else {
      const lectureTexts = Object.fromEntries(snap.lectures.map((l) => [l.date, l.transcriptText]));
      const texts = buildMakeZip({ subject: subject.name, run: n, task, wb: wbp, materials: mats, lectureTexts });
      for (const [name, text] of Object.entries(texts)) files.push({ name, blob: new Blob([text]) });
    }
    setBusy('zip 묶는 중…');
    const zip = await makeZip(files);
    const at = new Date().toISOString();
    let next: Workbench = { ...wbp, sent: { n, at, kind: task.kind, task } };
    if (!wb.sent) {
      const what = task.kind === '가공' ? `쪽 ${task.asks.reduce((k, a) => k + (a.pdfPages?.length ?? 1), 0)}` : [task.chapters.join('·'), task.lectures.map(mmdd).join('·')].filter(Boolean).join(' / 수업 ');
      next = { ...next, runs: [...wb.runs, { n, at, kind: task.kind, ai: task.ai, chapters: task.kind === '만들기' ? task.chapters : [], guides: task.kind === '가공' ? `가공 판 ${READ_GUIDE.version}` : makeGuideVersions(), plan: what }] };
    }
    await save(next);
    setGot(null);
    downloadBlob(zip, `${subject.name}_${task.kind}_${n}.zip`);
    setNotice({ tone: 'ok', text: `✓ zip을 받았어요 → ${task.ai}에 그 zip과 한 줄을 보내고, 돌려받은 zip을 3에 넣어요` });
  });

  // ── 3 결과 zip 넣기 → 검사 → 받은 것 미리보기
  const takeResult = (files: File[]) => run('결과 읽는 중…', async () => {
    const sent = wb.sent;
    if (!sent) throw new Error('먼저 1에서 zip을 받아 AI에 보내요');
    const texts: Record<string, string> = {};
    const images: Record<string, Blob> = {};
    const put = async (name: string, blob: Blob) => {
      if (/\.(md|json|txt)$/i.test(name)) texts[name] = await blob.text();
      else if (/\.(png|jpe?g|webp)$/i.test(name)) images[name] = blob;
    };
    for (const f of files) {
      if (/\.zip$/i.test(f.name)) for (const e of await readZipEntries(f)) await put(e.name, e.blob);
      else await put(f.name, f);
    }
    if (sent.task.kind === '가공') {
      setGot({ kind: '가공', images, check: checkRead({ run: sent.n, asks: sent.task.asks, materials: mats, processed: proc, texts, images: Object.keys(images) }) });
    } else {
      const t = sent.task;
      const madeConcepts = Object.fromEntries(t.made.map((c) => [c, wb.results[c]?.['개념.md'] ?? wb.results[c]?.['뼈대.md'] ?? '']));
      setGot({ kind: '만들기', check: checkMake({ run: sent.n, chapters: t.chapters, lectures: t.lectures, processed: proc, madeConcepts, texts }) });
    }
  });

  // ── [반영]
  const apply = () => run('반영하는 중…', async () => {
    if (!got || !wb.sent) return;
    const n = wb.sent.n;
    let next: Workbench;
    let text: string;
    if (got.kind === '가공') {
      next = await applyRead(port, snap, wbp, got.check, mats, got.images, setBusy);
      // 교재의 쪽 차이는 자료에도 적는다 (공부 화면의 출처 쪽 보기가 쓴다)
      for (const m of mats) {
        const off = next.processed.materials[m.id]?.pageOffset;
        if (off !== undefined && off !== m.pageOffset) await port.updateMaterial(m.id, { pageOffset: off });
      }
      const left = got.check.problems.length;
      next = { ...next, runs: next.runs.map((r) => (r.n === n ? { ...r, result: `쪽 ${got.check.pages.length} · 그림 ${got.check.figures.length}${left ? ` · 빠짐 ${left}` : ''}` } : r)) };
      text = `✓ 쪽 ${got.check.pages.length}개 · 그림 ${got.check.figures.length}개를 넣었어요${left ? ` — 빠진 쪽은 다음 zip으로 다시 보내요` : ''}`;
    } else {
      const r = await applyMake(port, subject.id, wbp, got.check, mats, snap.lectures, setBusy);
      next = { ...r.wb, runs: r.wb.runs.map((x) => (x.n === n ? { ...x, result: `반영 ${[...r.done.chapters, ...r.done.lectures.map(mmdd)].join('·')}${r.done.skipped.length ? ` · 뺌 ${r.done.skipped.join('·')}` : ''}` } : x)) };
      delete next.sent;
      text = `✓ ${[...r.done.chapters, ...r.done.lectures.map((d) => `${mmdd(d)} 수업`)].join(' · ')}을 반영했어요${r.done.skipped.length ? ` — 뺀 것: ${r.done.skipped.join(', ')}` : ''} → "공부 화면 보기"로 확인해요`;
    }
    await save(next);
    setGot(null);
    await refresh(subject.id);
    setNotice({ tone: 'ok', text });
  });
  // 이미 반영한 장을 다시 반영하면 그 장의 펜·포스트잇이 사라진다 — 한 번 묻는다
  const askApply = () => {
    const again = got?.kind === '만들기' ? got.check.chapters.filter((c) => wb.applied[c.chapter] && c.parsed && !c.report?.errors.length && !c.missing.length).map((c) => c.chapter) : [];
    if (again.length) setConfirm(again);
    else void apply();
  };

  // ── 화면에 넘길 모양
  const files = Object.fromEntries((['textbook', 'slides', 'past-exam', 'lecture', 'other'] as Bin[]).map((b) => [b, [] as SourceFile[]])) as Record<Bin, SourceFile[]>;
  for (const m of mats) files[BIN_OF[m.kind]].push({ id: m.id, name: m.name, tone: (isPdf(m) ? unreadPages(proc, m).length > 0 : !proc.readIds.includes(m.id)) ? 'wait' : 'ok' });
  const seen = new Set(proc.lecturesSeen ?? []);
  for (const d of lectureDates) files.lecture.push({ id: d, name: `${mmdd(d)} 수업`, tone: seen.has(d) ? 'ok' : 'wait' });
  const chapters: ChapterRow[] = Object.keys(proc.chapters).sort(byChapter).map((c) => {
    const r = wb.results[c] ?? {};
    return { key: c, title: proc.chapters[c]!.title, concept: hasConcepts(wbp, c), explain: Object.keys(r).some((f) => /^(설명|펫쌤)_/.test(f)), quiz: !!r['문제.md'] };
  });
  const lectures: LectureRow[] = lectureDates.map((d) => ({ id: d, date: mmdd(d), done: seen.has(d) }));
  const view: TaskView | null = task && {
    ai: task.ai,
    title: task.kind === '가공' ? '자료 가공 — 글과 그림 나누기' : [task.chapters.length ? `${task.chapters.join('·')} 만들기` : '', task.lectures.length ? `수업 ${task.lectures.length}개 블록` : ''].filter(Boolean).join(' + '),
    why: task.kind === '가공'
      ? '넣은 파일을 ChatGPT가 쪽마다 글로 옮기고 그림을 잘라요. 장 나누기와 쪽 번호는 사이트가 계산해요.'
      : '개념 박스 · 세 쌤 설명 · 문제를 만들고, 수업마다 교수님 말씀을 그 개념 아래 블록으로 붙여요.',
    ...(wb.sent ? { gotZipAt: when(wb.sent.at) } : {}),
    sending: sendList(task, mats, proc, snap.lectures),
  };

  return (
    <>
      <MagicView subjectName={subject.name} files={files} lectures={lectures} chapters={chapters} task={view} busy={!!working}
        onBack={onBack} onOpenStudy={Object.keys(wb.applied).length ? () => onOpenSubject() : undefined}
        onSourceFiles={(bin, f) => void intake.take(bin, f)} onGetZip={() => void getZip()} onResult={(f) => void takeResult(f)}
        extra={intake.extra}
        preview={got && wb.sent && <Preview got={got} task={wb.sent.task} wb={wbp} mats={mats} busy={!!working} onApply={askApply} onCancel={() => setGot(null)} />}
        footer={<QuizInbox subjectId={subject.id} />} />
      <StatusBar working={working} notice={notice} onClose={() => setNotice(null)} />
      <Modal open={!!confirm} title="이미 반영한 장을 다시 반영할까요?" onClose={() => setConfirm(null)}
        actions={<><Button variant="ghost" onClick={() => setConfirm(null)}>취소</Button><Button variant="danger" onClick={() => { setConfirm(null); void apply(); }}>다시 반영</Button></>}>
        <p>{confirm?.join(', ')}을 다시 반영하면 그 장의 펜·포스트잇이 사라지고 오답노트가 새로 시작해요. 수업 블록은 다시 붙어요.</p>
      </Modal>
    </>
  );
}

/** 받은 것 미리보기 → [반영]. 틀린 것은 빼고 반영하고, 다음 할 일로 남는다 */
function Preview({ got, task, wb, mats, busy, onApply, onCancel }: { got: Got; task: Task; wb: Workbench; mats: Material[]; busy: boolean; onApply: () => void; onCancel: () => void }) {
  const rejected = got.check.rejected;
  if (rejected) return <div className="mv-got" role="alert"><p className="mv-reject">{rejected}</p></div>;
  const actions = (can: boolean, note: string) => (
    <div className="mv-got-act">
      <Button variant="primary" className="mv-big" disabled={busy || !can} onClick={onApply}>반영</Button>
      <Button variant="ghost" disabled={busy} onClick={onCancel}>넣지 않기</Button>
      {note && <span className="muted">{note}</span>}
    </div>
  );
  if (got.kind === '가공' && task.kind === '가공') {
    const r = readPreview(got.check, task, wb.processed, mats);
    return (
      <div className="mv-got" aria-label="받은 것">
        <p className="mv-got-h">받은 것 <span className="muted">쪽 {r.pages}/{r.expected} · 그림 {r.figures}</span></p>
        {r.chapters.length > 0 && <ul>{r.chapters.map((l) => <li key={l.what}><span>{l.what}</span><span className="muted">{l.detail}</span></li>)}</ul>}
        {r.notChapters.length > 0 && <p className="muted">장이 아닌 것: {r.notChapters.join(', ')}</p>}
        {r.problems.length > 0 && <ul className="mv-errs">{r.problems.slice(0, 12).map((p) => <li key={p}>{p}</li>)}{r.problems.length > 12 && <li>… {r.problems.length - 12}개 더</li>}</ul>}
        {actions(r.pages > 0, r.problems.length ? '빠진 쪽은 빼고 넣고, 다음 zip으로 다시 보내요' : '')}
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
      {actions(rows.some((r) => r.ok), bad ? '빨간 것은 빼고 반영하고, 다음에 다시 맡겨요' : '')}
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
