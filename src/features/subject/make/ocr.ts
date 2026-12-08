/**
 * 글자 0자 PDF를 브라우저가 읽는다 (DECISIONS 2026-12-08 글자 인식) — tesseract.js 정확판 한글+영어, 쪽 폭 2000px.
 * 엔진·모델(약 6MB)은 0자 PDF를 읽을 때만 사이트의 /ocr/에서 받는다(첫 화면 번들에 안 들어간다). 인식은 엔진의 Web Worker들이 한다.
 * 읽은 쪽은 몇 쪽씩 바로 materials.pages에 저장한다 — 탭이 닫혀도 다음에 남은 쪽부터 이어서.
 */
import type { Scheduler } from 'tesseract.js';
import type { DataPort } from '../../../data/port';
import type { Material, MaterialPage } from '../../../types/schema';
import { applyFixes, pageFromOcr, parseFixId, stripPage, type OcrLine } from './ocrtext';
import { renderPage } from './pdfpages';
import type { Processed } from './workbench';

/** 쪽을 이 폭으로 그려 읽는다 (1300px 84% · 2000px 91% · 2800px 88% — 28쪽 측정) */
export const OCR_WIDTH = 2000;
/** 쪽 머리·꼬리 띠 높이 (쪽 높이 비율) */
const STRIP = 0.07;
/** 이만큼 읽을 때마다 저장 */
const SAVE_EVERY = 10;

type Engine = { scheduler: Scheduler; n: number };
let engine: Promise<Engine> | null = null;

/** PC는 작업자 4개(28쪽 1분 30초), 폰은 메모리 때문에 2개 */
function workerCount() {
  const cores = navigator.hardwareConcurrency || 2;
  const phone = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  return Math.max(1, Math.min(phone ? 2 : 4, cores - 1));
}

function getEngine(): Promise<Engine> {
  engine ??= (async () => {
    const T = await import('tesseract.js');
    const base = `${location.origin}/ocr`;
    const opts = { workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, gzip: true };
    const scheduler = T.createScheduler();
    const n = workerCount();
    const workers = await Promise.all(Array.from({ length: n }, () => T.createWorker(['kor', 'eng'], T.OEM.LSTM_ONLY, opts)));
    for (const w of workers) scheduler.addWorker(w);
    return { scheduler, n };
  })();
  engine.catch(() => { engine = null; });
  return engine;
}

/** 다 읽었으면 작업자를 끈다 (메모리를 돌려준다) */
export async function stopOcr() {
  const e = engine;
  engine = null;
  if (e) await (await e).scheduler.terminate().catch(() => {});
}

function crop(src: HTMLCanvasElement, y: number, h: number) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = h;
  c.getContext('2d')!.drawImage(src, 0, y, src.width, h, 0, 0, src.width, h);
  return c;
}

/** 쪽 하나 읽기. strip = 쪽 머리·꼬리 띠만(장·쪽 번호 찾기, 쪽당 0.6초), full = 쪽 전체(쪽당 약 10초) */
async function readOne(port: DataPort, m: Material, page: number, mode: 'strip' | 'full'): Promise<MaterialPage> {
  const { scheduler } = await getEngine();
  const canvas = await renderPage(port, m, page, OCR_WIDTH);
  if (mode === 'strip') {
    const h = Math.round(canvas.height * STRIP);
    const [top, bottom] = await Promise.all([crop(canvas, 0, h), crop(canvas, canvas.height - h, h)].map((c) => scheduler.addJob('recognize', c)));
    return stripPage(page, top!.data.text, bottom!.data.text);
  }
  const { data } = await scheduler.addJob('recognize', canvas, {}, { text: true, blocks: true });
  const lines: OcrLine[] = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => ({
    text: l.text,
    words: l.words.map((w) => ({ t: w.text, b: [w.bbox.x0, w.bbox.y0, w.bbox.x1, w.bbox.y1] as [number, number, number, number], c: w.confidence })),
  }))));
  return pageFromOcr(page, lines, canvas.width, canvas.height);
}

/** 이 쪽들을 이만큼 읽었나 — full은 strip보다 위 */
export const ocrDone = (pg: MaterialPage | undefined, mode: 'strip' | 'full') => !!pg?.ocr && (mode === 'strip' || pg.ocr === 'full');

/**
 * 자료 m의 쪽들을 읽어 저장한다. 이미 그만큼 읽은 쪽은 건너뛴다(이어서 하기). 돌려주는 것 = 그 쪽들의 글(이미 있던 것 포함).
 * onProgress(읽은 쪽, 모두) — 화면의 진행 막대.
 */
export async function ocrPages(port: DataPort, m: Material, pages: number[], mode: 'strip' | 'full', onProgress: (done: number, total: number) => void): Promise<MaterialPage[]> {
  const have = new Map((await port.getMaterialPages(m.id)).map((p) => [p.page, p]));
  const todo = pages.filter((p) => !ocrDone(have.get(p), mode));
  let done = pages.length - todo.length;
  onProgress(done, pages.length);
  if (todo.length) {
    // 원본 파일이 없으면(글자만 저장된 자료) 엔진을 켜기 전에 멈춘다 — 부르는 쪽이 AI 가공으로 돌린다
    if (!m.storagePath) throw new Error(`${m.name}: 원본 파일이 없어요`);
    const { n } = await getEngine();
    let unsaved: MaterialPage[] = [];
    const flush = async () => { if (!unsaved.length) return; const batch = unsaved; unsaved = []; await port.saveMaterialPages(m.id, batch); };
    // 작업자 수의 두 배만큼 쪽을 미리 그려 둔다 (전부 한꺼번에 그리면 메모리가 찬다)
    let next = 0;
    const lane = async () => {
      while (next < todo.length) {
        const page = todo[next++]!;
        const got = await readOne(port, m, page, mode);
        have.set(page, got);
        unsaved.push(got);
        done += 1;
        onProgress(done, pages.length);
        if (unsaved.length >= SAVE_EVERY) await flush();
      }
    };
    await Promise.all(Array.from({ length: Math.min(n * 2, todo.length) }, lane));
    await flush();
  }
  return pages.map((p) => have.get(p) ?? { page: p, text: '' });
}

/**
 * 받은 교정(교정.json — 번호 → 고친 글)을 쪽 글에 넣는다: materials.pages를 고치고, 작업대에 옮겨 둔 쪽 글(pageText)도 같이 고친다
 * (다음 만들기 zip이 옛 글을 쓰지 않게). 번호가 맞지 않거나 자리가 바뀐 칸은 건너뛴다. 돌려주는 것 = 넣은 곳 수와 고친 작업대 가공 데이터.
 */
export async function applyOcrFixes(port: DataPort, p: Processed, fixes: Record<string, string>): Promise<{ applied: number; processed: Processed }> {
  const want = new Map<string, { short: string; pages: Set<number> }>();
  for (const id of Object.keys(fixes)) {
    const f = parseFixId(id);
    const pm = f && Object.values(p.materials).find((x) => x.short === f.short);
    if (!f || !pm) continue;
    const w = want.get(pm.materialId) ?? { short: f.short, pages: new Set<number>() };
    w.pages.add(f.pdfPage);
    want.set(pm.materialId, w);
  }
  let applied = 0;
  const pageText = { ...p.pageText };
  for (const [mid, { short, pages }] of want) {
    const nums = [...pages];
    const got = await port.getMaterialPages(mid, Math.min(...nums), Math.max(...nums));
    const changed: MaterialPage[] = [];
    for (const pg of got) {
      if (!pages.has(pg.page)) continue;
      const r = applyFixes(short, pg, fixes);
      if (!r.applied) continue;
      applied += r.applied;
      changed.push(r.page);
      if (pageText[mid]?.[String(pg.page)] !== undefined) pageText[mid] = { ...pageText[mid], [String(pg.page)]: r.page.text };
    }
    if (changed.length) await port.saveMaterialPages(mid, changed);
  }
  return { applied, processed: { ...p, pageText } };
}
