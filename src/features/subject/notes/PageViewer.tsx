/**
 * 출처 쪽 보기 — 교재 원본에서 그 쪽만 사이트 안 창에 그린다.
 * 원본은 수십 MB라 통째로 받지 않는다: pdf.js에 "필요한 바이트만" 직접 범위 요청(Range)으로 건넨다.
 * (Supabase가 Accept-Ranges 헤더를 브라우저에 보여 주지 않아 pdf.js 기본 방식은 파일 전체를 받는다 → 범위 요청을 우리가 한다)
 * 어느 과목이든 같은 규칙: 책 쪽 + pageOffset = PDF 쪽, 큰 원본은 fileParts 조각에서 그 쪽을 찾는다.
 * 실패 (2026-12-13): 범위 요청이 깨지거나 너무 오래 걸리면 빛만 돌리지 않고 "N쪽을 불러오지 못했어요" + 다시 시도.
 *   원본 파일이 없는 자료면 다시 시도 · 원본 버튼 없이 "원본 파일이 없어 이 쪽을 볼 수 없어요"(누를 수 없는 원본 버튼을 가리키던 문구를 고침).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ExternalLink, RotateCw, X } from 'lucide-react';
import type { Material } from '../../../types/schema';
import { pageLabel } from '../../../core';
import { useData } from '../../../data/DataProvider';
import { Loading } from '../../../ui';
import { pdfDecoderOptions } from '../pdfDecoders';
import { MissingFile, PAGE_WAIT_MS, failureKind, within } from './pageLoad';

/** 한 번에 그리는 최대 쪽 수 (출처가 넓게 잡혀도 창이 무거워지지 않게) */
const MAX_PAGES = 8;
const CHUNK = 256 * 1024;

type Pdfjs = typeof import('pdfjs-dist');
let lib: Promise<Pdfjs> | null = null;
function pdfjs(): Promise<Pdfjs> {
  lib ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([m, w]) => {
    m.GlobalWorkerOptions.workerSrc = w.default;
    return m;
  });
  return lib;
}

/** 연 문서 + 그 문서의 범위 요청이 깨졌다는 신호 (pdf.js는 범위 요청 실패를 모르고 끝없이 기다린다 — 그래서 따로 알린다) */
type OpenDoc = { pdf: PDFDocumentProxy; broken: Promise<never> };

/** 서명 URL은 매번 달라지므로 자료·조각 단위로 문서를 기억한다 (같은 창에서 쪽을 넘길 때 다시 받지 않게) */
const docs = new Map<string, Promise<OpenDoc>>();

async function openRanged(url: string): Promise<OpenDoc> {
  const m = await pdfjs();
  let fail: (e: Error) => void = () => undefined;
  const broken = new Promise<never>((_, no) => { fail = no; });
  broken.catch(() => undefined); // 기다리는 쪽이 없을 때 처리 안 된 거절로 남지 않게
  // blob:(mock)·data:는 이미 메모리에 있다
  if (!/^https?:/i.test(url)) return { pdf: await m.getDocument({ url, ...pdfDecoderOptions }).promise, broken };
  const head = await fetch(url, { method: 'HEAD' }).catch(() => null);
  const length = Number(head?.headers.get('content-length') ?? 0);
  if (!head?.ok || !length) return { pdf: await m.getDocument({ url, ...pdfDecoderOptions }).promise, broken }; // 길이를 모르면 예전처럼 통째로

  class Ranged extends m.PDFDataRangeTransport {
    requestDataRange(begin: number, end: number) {
      void fetch(url, { headers: { Range: `bytes=${begin}-${end - 1}` } })
        .then(async (r) => {
          if (r.status !== 206) throw new Error(`범위 요청 실패 ${r.status}`);
          this.onDataRange(begin, new Uint8Array(await r.arrayBuffer()));
        })
        .catch((e: unknown) => {
          console.error('[출처 쪽]', e);
          fail(e instanceof Error ? e : new Error(String(e)));
        });
    }
  }
  const pdf = await Promise.race([
    m.getDocument({ range: new Ranged(length, null), rangeChunkSize: CHUNK, disableAutoFetch: true, disableStream: true, ...pdfDecoderOptions }).promise,
    broken,
  ]);
  return { pdf, broken };
}

/** PDF 쪽 → (조각 순번, 조각 안 쪽) */
function locate(m: Material, pdfPage: number): { part?: number; local: number } {
  const part = m.fileParts?.findIndex((p) => pdfPage >= p.from && pdfPage <= p.through) ?? -1;
  if (part < 0) return { local: pdfPage };
  return { part, local: pdfPage - m.fileParts![part]!.from + 1 };
}

export type PageTarget = { material: Material; from: number; through?: number };

export function PageViewer({ target, onClose }: { target: PageTarget; onClose: () => void }) {
  const port = useData();
  const { material, from } = target;
  const through = Math.max(from, target.through ?? from);
  const shown = Array.from({ length: Math.min(MAX_PAGES, through - from + 1) }, (_, i) => from + i);
  const ref = useRef<HTMLDialogElement>(null);
  const [original, setOriginal] = useState<{ url: string; missing: boolean; from: number; material: Material }>();
  const here = original?.material === material && original.from === from ? original : undefined;
  const originalUrl = here?.url ?? '';
  /** 원본 파일이 없는 자료 — 원본 버튼을 감추고 쪽마다 그 까닭을 적는다 */
  const missing = !material.storagePath || !!here?.missing;
  const fileUrls = useRef(new Map<string, Promise<string>>());
  const getFileUrl = useCallback((part = 0) => {
    const urls = fileUrls.current;
    const key = JSON.stringify([material.id, material.storagePath, part]);
    const existing = urls.get(key);
    if (existing) return existing;
    const url = port.getMaterialFileUrl(material, part).then((value) => {
      if (!value) throw new MissingFile();
      return value;
    }).catch((error: unknown) => {
      urls.delete(key);
      throw error;
    });
    urls.set(key, url);
    return url;
  }, [material, port]);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    let alive = true;
    const { part, local } = locate(material, from + (material.pageOffset ?? 0));
    void getFileUrl(part).then((url) => {
      const originalUrl = new URL(url);
      // 서명은 유지하고 다운로드 지정만 빼야 PDF 뷰어가 해당 쪽을 열 수 있다.
      if (originalUrl.protocol === 'https:' || originalUrl.protocol === 'http:') {
        originalUrl.searchParams.delete('download');
      }
      originalUrl.hash = 'page=' + local;
      if (alive) setOriginal({ url: originalUrl.href, missing: false, from, material });
    }).catch((e: unknown) => { if (alive) setOriginal({ url: '', missing: failureKind(e) === 'missing', from, material }); });
    return () => { alive = false; };
  }, [material, from, getFileUrl]);

  const title = `${material.name.replace(/\.[a-z0-9]+$/i, '')} ${pageLabel(from, target.through)}`;
  return (
    <dialog ref={ref} className="pv" onClose={onClose} aria-label={title}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); /* 바깥(어두운 곳)을 누르면 닫는다 */ }}>
      <header className="pv-head">
        <strong>{title}</strong>
        {through - from + 1 > MAX_PAGES && <span className="muted">앞 {MAX_PAGES}쪽만</span>}
        <span className="pv-spacer" />
        {!missing && <button className="pv-btn" disabled={!originalUrl} onClick={() => window.open(originalUrl, '_blank', 'noopener')} title="원본 파일에서 해당 쪽 열기"><ExternalLink size={15} aria-hidden /> 원본</button>}
        <button className="pv-btn" onClick={onClose} aria-label="닫기" title="닫기 (Esc)"><X size={16} aria-hidden /></button>
      </header>
      <div className="pv-pages">
        {shown.map((page) => <PageCanvas key={page} material={material} page={page} getFileUrl={getFileUrl} canOpenOriginal={!!originalUrl} />)}
      </div>
    </dialog>
  );
}

function PageCanvas({ material, page, getFileUrl, canOpenOriginal }: {
  material: Material; page: number; getFileUrl: (part?: number) => Promise<string>;
  /** 위의 "원본" 버튼을 누를 수 있나 — 누를 수 있을 때만 실패 문구에서 가리킨다 */
  canOpenOriginal: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'loading' | 'done' | 'error' | 'missing'>('loading');
  /** 다시 시도할 때마다 하나씩 — 바뀌면 처음부터 다시 연다 */
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    let task: { cancel: () => void } | null = null;
    const pdfPage = page + (material.pageOffset ?? 0); // 책 쪽 → PDF 쪽
    const { part, local } = locate(material, pdfPage);
    const key = `${material.id}:${part ?? 0}`;
    let mine: Promise<OpenDoc> | undefined;
    (async () => {
      if (!material.storagePath) throw new MissingFile();
      mine = docs.get(key);
      if (!mine) {
        mine = getFileUrl(part).then(openRanged);
        docs.set(key, mine);
      }
      const { pdf, broken } = await within(mine, PAGE_WAIT_MS);
      const p = await within(pdf.getPage(local), PAGE_WAIT_MS, broken);
      const el = canvas.current;
      if (!alive || !el) return;
      // 창 폭에 맞추고, 화면 밀도만큼 더 촘촘히 그려 글자가 흐리지 않게
      const width = Math.min(860, (el.parentElement?.clientWidth ?? 800));
      const base = p.getViewport({ scale: 1 });
      const scale = width / base.width;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const vp = p.getViewport({ scale: scale * dpr });
      el.width = Math.floor(vp.width);
      el.height = Math.floor(vp.height);
      el.style.width = `${Math.floor(vp.width / dpr)}px`;
      el.style.aspectRatio = `${vp.width} / ${vp.height}`;
      const render = p.render({ canvas: el, viewport: vp });
      task = render;
      await within(render.promise, PAGE_WAIT_MS, broken);
      if (alive) setState('done');
    })().catch((e: unknown) => {
      // 깨진 문서는 기억에서 빼 둔다 — 다시 시도하면 새로 연다
      if (mine && docs.get(key) === mine) docs.delete(key);
      if (!alive) return;
      console.error('[출처 쪽]', e);
      setState(failureKind(e));
    });
    return () => { alive = false; task?.cancel(); };
  }, [material, page, getFileUrl, attempt]);

  const retry = () => { setState('loading'); setAttempt((n) => n + 1); };
  return (
    <figure className={`pv-page ${state}`}>
      {/* 그리는 동안은 쪽 크기 종이 자리에 빛이 지나간다 (글자 안내 대신) */}
      <canvas ref={canvas} aria-label={`${page}쪽`} className={state === 'loading' ? 'ui-skel' : undefined} />
      {state === 'loading' && <Loading what={`${page}쪽`} className="pv-wait" />}
      {state === 'error' && (
        <div className="pv-note" role="alert">
          <p>{page}쪽을 불러오지 못했어요.{canOpenOriginal ? ' 위의 "원본"으로 열어 볼 수도 있어요.' : ' 인터넷 연결을 확인하고 다시 시도해 주세요.'}</p>
          <button type="button" className="pv-btn" onClick={retry}><RotateCw size={14} aria-hidden /> 다시 시도</button>
        </div>
      )}
      {state === 'missing' && <p className="pv-note">원본 파일이 없어 {page}쪽을 볼 수 없어요.</p>}
      <figcaption className="muted">{page}쪽</figcaption>
    </figure>
  );
}
