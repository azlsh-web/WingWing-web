/**
 * 출처 쪽 보기 — 교재 원본에서 그 쪽만 사이트 안 창에 그린다.
 * 원본은 수십 MB라 통째로 받지 않는다: pdf.js에 "필요한 바이트만" 직접 범위 요청(Range)으로 건넨다.
 * (Supabase가 Accept-Ranges 헤더를 브라우저에 보여 주지 않아 pdf.js 기본 방식은 파일 전체를 받는다 → 범위 요청을 우리가 한다)
 * 어느 과목이든 같은 규칙: 책 쪽 + pageOffset = PDF 쪽, 큰 원본은 fileParts 조각에서 그 쪽을 찾는다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ExternalLink, X } from 'lucide-react';
import type { Material } from '../../../types/schema';
import { pageLabel } from '../../../core';
import { useData } from '../../../data/DataProvider';
import { Loading } from '../../../ui';
import { pdfDecoderOptions } from '../pdfDecoders';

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

/** 서명 URL은 매번 달라지므로 자료·조각 단위로 문서를 기억한다 (같은 창에서 쪽을 넘길 때 다시 받지 않게) */
const docs = new Map<string, Promise<PDFDocumentProxy>>();

async function openRanged(url: string): Promise<PDFDocumentProxy> {
  const m = await pdfjs();
  // blob:(mock)·data:는 이미 메모리에 있다
  if (!/^https?:/i.test(url)) return m.getDocument({ url, ...pdfDecoderOptions }).promise;
  const head = await fetch(url, { method: 'HEAD' }).catch(() => null);
  const length = Number(head?.headers.get('content-length') ?? 0);
  if (!head?.ok || !length) return m.getDocument({ url, ...pdfDecoderOptions }).promise; // 길이를 모르면 예전처럼 통째로

  class Ranged extends m.PDFDataRangeTransport {
    requestDataRange(begin: number, end: number) {
      void fetch(url, { headers: { Range: `bytes=${begin}-${end - 1}` } })
        .then(async (r) => {
          if (r.status !== 206) throw new Error(`범위 요청 실패 ${r.status}`);
          this.onDataRange(begin, new Uint8Array(await r.arrayBuffer()));
        })
        .catch((e: unknown) => console.error('[출처 쪽]', e));
    }
  }
  return m.getDocument({ range: new Ranged(length, null), rangeChunkSize: CHUNK, disableAutoFetch: true, disableStream: true, ...pdfDecoderOptions }).promise;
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
  const [original, setOriginal] = useState<{ url: string; from: number; material: Material }>();
  const originalUrl = original?.material === material && original.from === from ? original.url : '';
  const fileUrls = useRef(new Map<string, Promise<string>>());
  const getFileUrl = useCallback((part = 0) => {
    const urls = fileUrls.current;
    const key = JSON.stringify([material.id, material.storagePath, part]);
    const existing = urls.get(key);
    if (existing) return existing;
    const url = port.getMaterialFileUrl(material, part).then((value) => {
      if (!value) throw new Error('원본 파일이 없어요');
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
      if (alive) setOriginal({ url: originalUrl.href, from, material });
    }).catch(() => { if (alive) setOriginal(undefined); });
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
        <button className="pv-btn" disabled={!originalUrl} onClick={() => window.open(originalUrl, '_blank', 'noopener')} title="원본 파일에서 해당 쪽 열기"><ExternalLink size={15} aria-hidden /> 원본</button>
        <button className="pv-btn" onClick={onClose} aria-label="닫기" title="닫기 (Esc)"><X size={16} aria-hidden /></button>
      </header>
      <div className="pv-pages">
        {shown.map((page) => <PageCanvas key={page} material={material} page={page} getFileUrl={getFileUrl} />)}
      </div>
    </dialog>
  );
}

function PageCanvas({ material, page, getFileUrl }: { material: Material; page: number; getFileUrl: (part?: number) => Promise<string> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'loading' | 'done' | 'error'>('loading');

  useEffect(() => {
    let alive = true;
    let task: { cancel: () => void } | null = null;
    (async () => {
      const pdfPage = page + (material.pageOffset ?? 0); // 책 쪽 → PDF 쪽
      const { part, local } = locate(material, pdfPage);
      const key = `${material.id}:${part ?? 0}`;
      let doc = docs.get(key);
      if (!doc) {
        doc = getFileUrl(part).then(openRanged);
        docs.set(key, doc);
        doc.catch(() => docs.delete(key));
      }
      const pdf = await doc;
      const p = await pdf.getPage(local);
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
      await render.promise;
      if (alive) setState('done');
    })().catch((e: unknown) => {
      if (!alive) return;
      console.error('[출처 쪽]', e);
      setState('error');
    });
    return () => { alive = false; task?.cancel(); };
  }, [material, page, getFileUrl]);

  return (
    <figure className={`pv-page ${state}`}>
      {/* 그리는 동안은 쪽 크기 종이 자리에 빛이 지나간다 (글자 안내 대신) */}
      <canvas ref={canvas} aria-label={`${page}쪽`} className={state === 'loading' ? 'ui-skel' : undefined} />
      {state === 'loading' && <Loading what={`${page}쪽`} className="pv-wait" />}
      {state === 'error' && <p className="pv-note">{page}쪽을 불러오지 못했어요. 위의 "원본"으로 열어 보세요.</p>}
      <figcaption className="muted">{page}쪽</figcaption>
    </figure>
  );
}
