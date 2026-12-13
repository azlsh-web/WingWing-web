/**
 * 스캔 교재: 이번에 만들 장의 쪽 범위 고르기 (DECISIONS 2026-12-08 — 교재 전체를 미리 가공하지 않는다).
 * 스캔본은 글자가 없어 사이트가 목차를 못 읽는다 → 사람이 쪽을 넣고, 첫 쪽·끝 쪽을 바로 그려 보여 줘 맞는지 눈으로 확인한다.
 * 한 장을 가공해 찍힌 쪽 차이(pageOffset)를 알면 교재 목차의 쪽 번호를 그대로 넣는다.
 */
import { useEffect, useState } from 'react';
import { useData } from '../../../data/DataProvider';
import type { Material } from '../../../types/schema';
import { Button, Loading, Skel } from '../../../ui';
import { renderPage } from './pdfpages';
import { toPdfRange, type ScanBook } from './todo';
import type { PageRange } from './workbench';
import './ScanRange.css';

const THUMB = 220;

export function ScanRange({ books, disabled, onAdd }: { books: ScanBook[]; disabled: boolean; onAdd: (m: Material, r: PageRange) => void }) {
  return <>{books.map((b) => <OneBook key={b.m.id} book={b} disabled={disabled} onAdd={(r) => onAdd(b.m, r)} />)}</>;
}

function OneBook({ book, disabled, onAdd }: { book: ScanBook; disabled: boolean; onAdd: (r: PageRange) => void }) {
  const o = book.offset ?? 0;
  const last = book.chosen.reduce((n, r) => Math.max(n, r.through), 0);
  // 다음 장 자리부터 30쪽을 미리 채워 둔다 (고친 값은 그대로)
  const start = Math.min(last + 1, book.m.pageCount) - o;
  const [from, setFrom] = useState(String(start));
  const [through, setThrough] = useState(String(Math.min(start + 29, book.m.pageCount - o)));
  const got = toPdfRange(book, Number(from), Number(through));
  const unit = book.offset !== undefined ? '교재 쪽' : 'PDF 쪽';
  return (
    <div className="sr" aria-label={`${book.m.name} 이번에 만들 장의 쪽`}>
      <p className="sr-h">📖 {book.m.name} <span className="muted">스캔본 · 이번에 만들 장의 쪽만 가공해요</span></p>
      <div className="sr-body">
        <div className="sr-thumbs">
          <Thumb m={book.m} page={typeof got === 'string' ? null : got.from} />
          <Thumb m={book.m} page={typeof got === 'string' ? null : got.through} />
        </div>
        <div className="sr-form">
          <label className="sr-row">
            <span>{unit}</span>
            <input className="ui-input sr-num" type="number" inputMode="numeric" value={from} disabled={disabled} onChange={(e) => setFrom(e.target.value)} aria-label="첫 쪽" />
            <span>~</span>
            <input className="ui-input sr-num" type="number" inputMode="numeric" value={through} disabled={disabled} onChange={(e) => setThrough(e.target.value)} aria-label="끝 쪽" />
          </label>
          {typeof got === 'string'
            ? <p className="sr-bad">{got}</p>
            : <p className="muted">{book.offset !== undefined ? `PDF ${got.from}~${got.through}쪽 · ` : ''}{got.through - got.from + 1}쪽 · 왼쪽 첫 쪽·끝 쪽이 그 장의 처음과 끝인지 봐요</p>}
          {book.chosen.length > 0 && <p className="muted">가공한 쪽: {book.chosen.map((r) => `${r.from - o}~${r.through - o}`).join(', ')}</p>}
          <div><Button variant="primary" disabled={disabled || typeof got === 'string'} onClick={() => typeof got !== 'string' && onAdd(got)}>이 쪽 가공하기</Button></div>
        </div>
      </div>
    </div>
  );
}

/** PDF 쪽 하나를 작게 그린다 — 숫자를 바꿀 때마다 잠깐 기다렸다가 */
function Thumb({ m, page }: { m: Material; page: number | null }) {
  const port = useData();
  const [img, setImg] = useState<{ page: number; url: string } | null>(null);
  // 그리지 못한 쪽 — 전에는 회색 자리만 계속 돌아 끝없이 기다리는 것처럼 보였다
  const [failed, setFailed] = useState<number | null>(null);
  useEffect(() => {
    if (page === null) return;
    let off = false;
    const t = window.setTimeout(() => {
      renderPage(port, m, page, THUMB * 2)
        .then((c) => { if (!off) setImg({ page, url: c.toDataURL('image/jpeg', 0.7) }); })
        .catch(() => { if (!off) { setImg(null); setFailed(page); } });
    }, 350);
    return () => { off = true; window.clearTimeout(t); };
  }, [port, m, page]);
  if (page !== null && img?.page === page) return <figure className="sr-thumb"><img src={img.url} alt={`PDF ${page}쪽`} /><figcaption>PDF {page}</figcaption></figure>;
  if (page !== null && failed === page) return <figure className="sr-thumb sr-thumb-bad" role="status"><span>쪽 그림을 못 그렸어요. 쪽 번호는 그대로 고를 수 있어요.</span><figcaption>PDF {page}</figcaption></figure>;
  return <Loading what={page ? `PDF ${page}쪽` : '쪽'} className="sr-thumb"><Skel w={THUMB / 1.6} h={THUMB / 1.6 * 1.4} /></Loading>;
}
