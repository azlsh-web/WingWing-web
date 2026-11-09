/**
 * 그림 확인 화면: AI가 짚은 영역을 보고 끌어서 고친 뒤, 잘라서 올린다.
 * 직접 영역을 잘라 그림을 더 넣을 수도 있다. 원본 PDF는 브라우저에서만 읽는다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useData } from '../../data/DataProvider';
import type { Asset, BBox, Id } from '../../types/schema';
import { Button } from '../../ui';
import { cropFigures, resolveCrop, uploadFigures, type CropItem, type CroppedFigure } from './crop';
import { FULL_PAGE, bboxFromPoints, dragBBox, nextUserKey, nudgeBBox, type Handle } from './geometry';
import { openPdf, type LoadedPdf } from './pdf';
import './FigureReview.css';

export type FigureReviewProps = {
  subjectId: Id;
  /** 사용자가 고른 PDF. 올리지 않고 브라우저에서만 읽는다 */
  file: File;
  /** ApplyPlan.figures 그대로 */
  figures: CropItem[];
  materialId?: Id;
  /** 과목에 이미 있는 그림 key. 직접 추가하는 그림의 key가 겹치지 않게 (과목 스냅숏의 것은 알아서 읽는다) */
  existingKeys?: string[];
  /** 모두 올린 뒤. figures는 사용자가 고친 쪽·영역·캡션이 반영된 목록 */
  onDone: (result: { assets: Asset[]; figures: CropItem[] }) => void;
  onCancel?: () => void;
};

type Item = {
  key: string;
  caption: string;
  page: number;
  /** null = 페이지 전체 */
  bbox: BBox | null;
  origin: 'ai' | 'user';
  /** AI가 처음 준 값 (되돌리기용) */
  initial?: { page: number; bbox: BBox | null };
  warning?: string;
};

const PREVIEW_WIDTH = 1200;

type Phase = { kind: 'loading' } | { kind: 'ready' } | { kind: 'error'; message: string } | { kind: 'working'; label: string; done: number; total: number };

/** 쪽 미리보기 이미지를 한 번만 그려서 나눠 쓴다 */
function usePageImages(doc: LoadedPdf | null) {
  const urls = useRef(new Map<number, string>());
  const requested = useRef(new Set<number>());
  const [, bump] = useState(0);

  useEffect(() => {
    const map = urls.current;
    const req = requested.current;
    return () => {
      for (const u of map.values()) URL.revokeObjectURL(u);
      map.clear();
      req.clear();
    };
  }, [doc]);

  const request = useCallback(
    (page: number) => {
      if (!doc || requested.current.has(page)) return;
      requested.current.add(page);
      doc
        .renderPage(page, PREVIEW_WIDTH)
        .then((blob) => {
          urls.current.set(page, URL.createObjectURL(blob));
          bump((n) => n + 1);
        })
        .catch(() => requested.current.delete(page));
    },
    [doc],
  );
  return { get: (page: number) => urls.current.get(page), request };
}

export function FigureReview({ subjectId, file, figures, materialId, existingKeys = [], onDone, onCancel }: FigureReviewProps) {
  const port = useData();
  const [doc, setDoc] = useState<LoadedPdf | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState(0);
  const [aspects, setAspects] = useState<Map<number, number>>(new Map());
  const uploaded = useRef(new Set<string>());
  const assetsSoFar = useRef<Asset[]>([]);
  const { get: pageUrl, request: requestPage } = usePageImages(doc);

  // PDF 열기 (figures는 처음 한 번만 반영: 이후 편집은 사용자 몫)
  const initialFigures = useRef(figures);
  useEffect(() => {
    let alive = true;
    let opened: LoadedPdf | null = null;
    openPdf(file)
      .then((d) => {
        opened = d;
        if (!alive) return d.close();
        setDoc(d);
        setItems(
          initialFigures.current.map((f) => {
            const r = resolveCrop(f, d.pageCount);
            return {
              key: f.finalKey,
              caption: f.caption,
              page: r.page,
              bbox: r.bbox,
              origin: 'ai',
              initial: { page: r.page, bbox: r.bbox },
              ...(r.warning ? { warning: r.warning } : {}),
            };
          }),
        );
        setPhase({ kind: 'ready' });
      })
      .catch((e: unknown) => alive && setPhase({ kind: 'error', message: `PDF를 열 수 없습니다: ${e instanceof Error ? e.message : String(e)}` }));
    return () => {
      alive = false;
      opened?.close();
    };
  }, [file]);

  // 목록에 보이는 쪽은 미리 그려 둔다 (렌더링은 한 쪽씩 줄을 선다)
  const current = items[selected];
  useEffect(() => {
    if (!doc) return;
    if (current) requestPage(current.page);
    for (const it of items) requestPage(it.page);
  }, [doc, items, current, requestPage]);

  // 쪽 비율 (오버레이 자리를 이미지보다 먼저 잡아 깜빡임을 없앤다)
  useEffect(() => {
    if (!doc || !current || aspects.has(current.page)) return;
    let alive = true;
    void doc.pageSize(current.page).then((s) => alive && setAspects((m) => new Map(m).set(current.page, s.width / s.height)));
    return () => {
      alive = false;
    };
  }, [doc, current, aspects]);

  const patch = (i: number, p: Partial<Item>) => setItems((list) => list.map((it, j) => (j === i ? { ...it, ...p, warning: undefined } : it)));

  // 호출하는 쪽이 빠뜨려도 user_N이 겹치지 않게 과목의 그림 key를 직접 읽는다
  const [subjectKeys, setSubjectKeys] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    port
      .getSnapshot(subjectId)
      .then((snap) => alive && setSubjectKeys(snap.assets.map((a) => a.key)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [port, subjectId]);

  const allKeys = useMemo(() => [...existingKeys, ...subjectKeys, ...items.map((i) => i.key)], [existingKeys, subjectKeys, items]);

  function addUserFigure() {
    const page = current?.page ?? 1;
    const it: Item = { key: nextUserKey(allKeys), caption: '', page, bbox: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, origin: 'user' };
    setItems((list) => [...list, it]);
    setSelected(items.length);
  }

  function removeSelected() {
    if (!current || current.origin !== 'user') return;
    setItems((list) => list.filter((_, j) => j !== selected));
    setSelected((s) => Math.max(0, s - 1));
  }

  async function finish() {
    if (!doc) return;
    const cropItems: CropItem[] = items.map((it) => ({
      key: it.key,
      finalKey: it.key,
      page: it.page,
      caption: it.caption || it.key,
      ...(it.bbox ? { bbox: it.bbox } : {}),
    }));
    try {
      const todo = cropItems.filter((c) => !uploaded.current.has(c.finalKey));
      setPhase({ kind: 'working', label: '그림 자르는 중', done: 0, total: todo.length });
      const cropped: CroppedFigure[] = await cropFigures(doc, todo, {
        onProgress: (done, total) => setPhase({ kind: 'working', label: '그림 자르는 중', done, total }),
      });
      setPhase({ kind: 'working', label: '올리는 중', done: 0, total: cropped.length });
      let n = 0;
      await uploadFigures(port, {
        subjectId,
        ...(materialId ? { materialId } : {}),
        figures: cropped,
        skipKeys: uploaded.current,
        onUploaded: (a) => {
          uploaded.current.add(a.key);
          assetsSoFar.current.push(a);
          setPhase({ kind: 'working', label: '올리는 중', done: ++n, total: cropped.length });
        },
      });
      setPhase({ kind: 'ready' });
      onDone({ assets: assetsSoFar.current, figures: cropItems });
    } catch (e) {
      // 올린 것은 기억해 두었다가 다시 누르면 나머지만 올린다
      setPhase({ kind: 'error', message: `그림을 만들지 못했습니다: ${e instanceof Error ? e.message : String(e)} 다시 누르면 남은 것만 이어서 합니다.` });
    }
  }

  if (phase.kind === 'loading') return <p className="pdf-review-status">PDF를 여는 중…</p>;
  if (!doc) return <p className="pdf-review-status error">{phase.kind === 'error' ? phase.message : 'PDF를 열 수 없습니다.'}</p>;

  const busy = phase.kind === 'working';
  const warnCount = items.filter((i) => i.warning).length;

  return (
    <section className="pdf-review" aria-label="그림 확인">
      <header className="pdf-review-head">
        <h2>그림 확인 · {items.length}개</h2>
        <p className="muted">
          {doc.name} ({doc.pageCount}쪽). 영역을 끌어서 고치세요. 영역 상자에서 방향키로 옮기고, Shift+방향키로 크기를 바꿉니다.
          {warnCount > 0 && <strong className="pdf-review-warn"> 확인이 필요한 그림 {warnCount}개</strong>}
        </p>
      </header>

      <div className="pdf-review-body">
        <ol className="pdf-review-list">
          {items.map((it, i) => (
            <li key={it.key}>
              <button className={`pdf-review-item ${i === selected ? 'selected' : ''}`} onClick={() => setSelected(i)} aria-current={i === selected}>
                <Thumb url={pageUrl(it.page)} bbox={it.bbox} aspect={aspects.get(it.page)} />
                <span className="pdf-review-item-text">
                  <span className="pdf-review-key">
                    {it.key} · {it.page}쪽{!it.bbox && ' · 전체'}
                  </span>
                  <span className="pdf-review-caption">{it.caption || '(캡션 없음)'}</span>
                  {it.warning && <span className="pdf-review-warn">⚠ 확인 필요</span>}
                </span>
              </button>
            </li>
          ))}
          {items.length === 0 && <li className="muted">AI가 찾은 그림이 없습니다. 직접 추가할 수 있습니다.</li>}
        </ol>

        {current ? (
          <div className="pdf-review-main">
            {current.warning && (
              <p className="pdf-review-warn" role="alert">
                ⚠ {current.warning}
              </p>
            )}
            <div className="pdf-review-tools">
              <Button size="small" disabled={busy || current.page <= 1} onClick={() => patch(selected, { page: current.page - 1 })} aria-label="이전 쪽">
                ◀
              </Button>
              <label className="pdf-review-page">
                <input
                  type="number"
                  min={1}
                  max={doc.pageCount}
                  value={current.page}
                  disabled={busy}
                  onChange={(e) => {
                    const p = Math.round(Number(e.target.value));
                    if (p >= 1 && p <= doc.pageCount) patch(selected, { page: p });
                  }}
                  aria-label="쪽 번호"
                />
                / {doc.pageCount}쪽
              </label>
              <Button size="small" disabled={busy || current.page >= doc.pageCount} onClick={() => patch(selected, { page: current.page + 1 })} aria-label="다음 쪽">
                ▶
              </Button>
              <Button size="small" disabled={busy || !current.bbox} onClick={() => patch(selected, { bbox: null })}>
                페이지 전체
              </Button>
              {current.origin === 'ai' && current.initial && (
                <Button size="small" disabled={busy} onClick={() => patch(selected, { page: current.initial!.page, bbox: current.initial!.bbox })}>
                  AI 영역으로
                </Button>
              )}
              {current.origin === 'user' && (
                <Button size="small" variant="danger" disabled={busy} onClick={removeSelected}>
                  이 그림 빼기
                </Button>
              )}
            </div>
            <label className="pdf-review-caption-edit">
              캡션
              <input value={current.caption} disabled={busy} onChange={(e) => setItems((l) => l.map((it, j) => (j === selected ? { ...it, caption: e.target.value } : it)))} />
            </label>
            <CropEditor
              url={pageUrl(current.page)}
              aspect={aspects.get(current.page)}
              bbox={current.bbox}
              disabled={busy}
              onChange={(b) => patch(selected, { bbox: b })}
            />
          </div>
        ) : (
          <div className="pdf-review-main muted">왼쪽에서 그림을 고르세요.</div>
        )}
      </div>

      <footer className="pdf-review-foot">
        <Button onClick={addUserFigure} disabled={busy}>
          ＋ 직접 영역 잘라 추가
        </Button>
        <span className="pdf-review-spacer" />
        {phase.kind === 'error' && (
          <span className="pdf-review-status error" role="alert">
            {phase.message}
          </span>
        )}
        {busy && (
          <span className="pdf-review-status" role="status">
            {phase.label} {phase.done}/{phase.total}
          </span>
        )}
        {onCancel && (
          <Button onClick={onCancel} disabled={busy}>
            취소
          </Button>
        )}
        <Button variant="primary" onClick={() => void finish()} disabled={busy || items.length === 0}>
          그림 {items.length}개 만들기
        </Button>
      </footer>
    </section>
  );
}

/** 목록 썸네일: 그림을 미리 자르지 않고 CSS로 쪽 이미지의 해당 영역만 보인다 */
function Thumb({ url, bbox, aspect }: { url: string | undefined; bbox: BBox | null; aspect: number | undefined }) {
  const b = bbox ?? FULL_PAGE;
  const style = url
    ? {
        backgroundImage: `url(${url})`,
        backgroundSize: `${100 / b.w}% ${100 / b.h}%`,
        backgroundPosition: `${b.w >= 1 ? 0 : (b.x / (1 - b.w)) * 100}% ${b.h >= 1 ? 0 : (b.y / (1 - b.h)) * 100}%`,
        aspectRatio: aspect ? String((b.w * aspect) / b.h) : undefined,
      }
    : undefined;
  return <span className={`pdf-thumb ${url ? '' : 'loading'}`} style={style} aria-hidden="true" />;
}

const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** 쪽 위에 영역 상자. 상자를 끌면 이동, 손잡이를 끌면 크기, 빈 곳을 끌면 새 영역 */
function CropEditor({ url, aspect, bbox, disabled, onChange }: {
  url: string | undefined;
  aspect: number | undefined;
  bbox: BBox | null;
  disabled: boolean;
  onChange: (b: BBox | null) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: Handle | 'draw'; x0: number; y0: number; start: BBox } | null>(null);
  const [draft, setDraft] = useState<BBox | null>(null);
  const shown = draft ?? bbox;

  const point = (e: PointerEvent) => {
    const r = frame.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0 || !frame.current) return;
    const target = e.target as HTMLElement;
    const handle = (target.dataset.handle as Handle | undefined) ?? (target.dataset.box ? 'move' : 'draw');
    const p = point(e);
    if (handle !== 'draw' && !bbox) return;
    drag.current = { handle, x0: p.x, y0: p.y, start: bbox ?? FULL_PAGE };
    frame.current.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    if (d.handle === 'draw') setDraft(bboxFromPoints(d.x0, d.y0, p.x, p.y));
    else setDraft(dragBBox(d.start, d.handle, p.x - d.x0, p.y - d.y0));
  }

  function onPointerUp() {
    if (!drag.current) return;
    drag.current = null;
    // 너무 작게 그린 것(그냥 클릭)은 무시한다
    if (draft) onChange(draft);
    setDraft(null);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (disabled || !bbox) return;
    const next = nudgeBBox(bbox, e.key, e.shiftKey);
    if (next) {
      e.preventDefault();
      onChange(next);
    }
  }

  return (
    <div
      ref={frame}
      className={`pdf-crop ${disabled ? 'disabled' : ''}`}
      style={{ aspectRatio: aspect ? String(aspect) : undefined }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {url ? <img src={url} alt="" draggable={false} /> : <span className="pdf-crop-loading">쪽을 그리는 중…</span>}
      {shown ? (
        <>
          <div className="pdf-crop-shade" style={shadeStyle(shown)} aria-hidden="true" />
          <div
            className="pdf-crop-box"
            data-box="1"
            tabIndex={0}
            role="group"
            aria-roledescription="자르기 영역"
            aria-label={`자를 영역: 왼쪽 ${pct(shown.x)}, 위 ${pct(shown.y)}, 너비 ${pct(shown.w)}, 높이 ${pct(shown.h)}. 방향키로 이동, Shift+방향키로 크기 조절`}
            style={{ left: pct(shown.x), top: pct(shown.y), width: pct(shown.w), height: pct(shown.h) }}
            onKeyDown={onKeyDown}
          >
            {HANDLES.map((h) => (
              <span key={h} className={`pdf-crop-handle ${h}`} data-handle={h} aria-hidden="true" />
            ))}
          </div>
        </>
      ) : (
        <p className="pdf-crop-hint">페이지 전체를 씁니다. 쪽 위를 끌어서 영역을 지정할 수 있습니다.</p>
      )}
    </div>
  );
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/** 영역 밖을 어둡게: 큰 테두리 그림자 대신 clip-path로 구멍을 낸다 */
function shadeStyle(b: BBox) {
  const l = pct(b.x);
  const t = pct(b.y);
  const r = pct(b.x + b.w);
  const btm = pct(b.y + b.h);
  return {
    clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l} ${t}, ${l} ${btm}, ${r} ${btm}, ${r} ${t}, ${l} ${t})`,
  };
}
