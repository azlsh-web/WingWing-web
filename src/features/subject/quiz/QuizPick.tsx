/**
 * 문제 패널 (설계 지도 F3 · F4, 사용자 2026-11-27) — 왼쪽 줄 OX · 3지 · 5지를 누르면 뜬다. 유형은 누른 버튼이 정한다('All' 없음).
 * 줄: ▶ 이어서(있으면) → 범위 → 문제집(공식 · 친구 · 내 것 · ＋) → 묶음(안 푼 · X · ★ · 모두) → 방식(클로즈북 · 오픈북) + ▶ 시작.
 * 하나를 고르면 바로 아래 줄이 펼쳐진다. 고른 값은 부르는 쪽이 기억해(유형마다 · 과목마다) 두 번째부터는 다 펼쳐진 채 뜬다.
 * 0개인 문제집 · 묶음은 흐리고, 기억한 값이 0개가 되면 그 아래 줄은 접힌다. 시작은 판 안 버튼 — 펫쌤 확인 팝업은 없다.
 */
import { useEffect, useRef } from 'react';
import { Play, Plus } from 'lucide-react';
import { unitsInScope } from '../../../core';
import type { Id, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { TreeCheck } from '../../../ui';
import type { RailFormat } from '../railFormat';
import { BOOKS, BUCKETS, bookBuckets, bucketCount, type Book, type Bucket } from './books';
import type { PickMemory } from './pickMemory';
import { useSolveFocus } from './useSolveFocus';
import './QuizPick.css';

/** 고른 값이 시작할 수 있는 모양이면 그 값, 아니면 null */
export type PickReady = { scopeIds: Id[]; book: Book; bucket: Bucket; openBook: boolean };

export function QuizPick({ snap, tree, format, me, value, onChange, bookDefault, resume, onResume, onStart, onMake }: {
  snap: SubjectSnapshot;
  tree: TreeNode[];
  format: RailFormat;
  me: Id | null;
  /** 지금 고른 값 (처음 열면 범위 = 보던 장) */
  value: PickMemory;
  onChange: (next: PickMemory) => void;
  /** 방식의 처음 값 — 다가오는 시험 설정 */
  bookDefault: boolean;
  /** 이 유형에서 풀던 것: 범위 이름 · 몇 번째(1부터) / 모두 */
  resume?: { where: string; at: number; total: number };
  onResume: () => void;
  onStart: (ready: PickReady) => void;
  /** ＋ 내 문제 만들기 (지금 범위 · 이 유형) */
  onMake: () => void;
}) {
  const panel = useSolveFocus();
  const scope = useRef<HTMLDivElement>(null);
  const unitIds = value.scopeIds.length ? new Set(unitsInScope(tree, value.scopeIds).map((u) => u.id)) : null;
  const count = (book: Book) => (unitIds ? bucketCount(bookBuckets(snap, unitIds, format, book, me), 'all') : 0);
  // 기억한 값이라도 지금 0개면 고르지 않은 것으로 — 그 아래 줄은 접힌다
  const book = value.book && unitIds && count(value.book) > 0 ? value.book : undefined;
  const buckets = book && unitIds ? bookBuckets(snap, unitIds, format, book, me) : null;
  const bucket = value.bucket && buckets && bucketCount(buckets, value.bucket) > 0 ? value.bucket : undefined;
  const openBook = value.openBook ?? bookDefault;
  const set = (patch: Partial<PickMemory>) => onChange({ ...value, ...patch });

  // 처음 열 때 골라진 범위(보던 장)가 보이게 범위 칸 안에서만 굴린다
  useEffect(() => {
    const box = scope.current;
    const on = box?.querySelector<HTMLInputElement>('input:checked, input:indeterminate');
    if (box && on) box.scrollTop = Math.max(0, on.offsetTop - box.offsetTop - 8);
  }, []);

  const name = QUIZ_FORMAT_LABEL[format];
  return <section className="qk" aria-label={`${name} 문제 고르기`} ref={panel}>
    {resume && <button type="button" className="qk-resume" onClick={onResume} aria-label={`이어서: ${resume.where} ${resume.total}문제 중 ${resume.at}번째부터`}>
      <Play size={16} aria-hidden /><span>이어서</span><span className="qk-resume-where">{resume.where}</span><b>{resume.at}/{resume.total}</b>
    </button>}

    <div className="qk-row">
      <span className="qk-label">범위</span>
      <div className="qk-scope" ref={scope}><TreeCheck tree={tree} value={value.scopeIds} onChange={(ids) => set({ scopeIds: ids })} label="문제 범위" /></div>
    </div>

    {unitIds && <div className="qk-row">
      <span className="qk-label">문제집</span>
      <div className="qk-chips" role="group" aria-label="문제집">
        {BOOKS.map((b) => {
          const n = count(b.id);
          return <button key={b.id} type="button" className={book === b.id ? 'on' : ''} aria-pressed={book === b.id} disabled={!n}
            aria-label={`${b.label} ${n}문제`} onClick={() => set({ book: b.id })}>{b.label}</button>;
        })}
        <button type="button" className="qk-make" onClick={onMake} aria-label={`${name} 내 문제 만들기`} title="내 문제 만들기"><Plus size={16} aria-hidden /></button>
      </div>
    </div>}

    {buckets && <div className="qk-row">
      <span className="qk-label">묶음</span>
      <div className="qk-chips" role="group" aria-label="묶음">
        {BUCKETS.map((b) => {
          const n = bucketCount(buckets, b.id);
          return <button key={b.id} type="button" className={bucket === b.id ? 'on' : ''} aria-pressed={bucket === b.id} disabled={!n}
            onClick={() => set({ bucket: b.id })}><span>{b.label}</span><b>{n}</b></button>;
        })}
      </div>
    </div>}

    {book && bucket && <>
      <div className="qk-row">
        <span className="qk-label">방식</span>
        <div className="qk-chips" role="group" aria-label="풀이 방식">
          {([false, true] as const).map((open) => (
            <button key={String(open)} type="button" className={openBook === open ? 'on' : ''} aria-pressed={openBook === open} onClick={() => set({ openBook: open })}>
              {open ? '오픈북' : '클로즈북'}
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="qk-go" onClick={() => onStart({ scopeIds: value.scopeIds, book, bucket, openBook })}><Play size={16} aria-hidden />시작</button>
    </>}
  </section>;
}
