/**
 * 문제 고르기 — 왼쪽 줄 OX · 3지 · 5지를 누르면 뜬다. 유형은 누른 버튼이 정하니 묻지 않는다('All' 없음).
 * 예전 ⚔️ 고르기와 같은 모양(사용자 2026-11-27): 맨 위 세 칸 단계표 + 한 화면에 하나씩
 *   ① 범위 → ② 문제집(작성자와 차수 + 내 문제 만들기) → ③ 도전(안 푼 · X · ★ · 모두) → 펫쌤 "도전!" 팝업에서 [클로즈북 | 오픈북] 고르고 [시작].
 * 늘 ① 범위부터 열고 그때 보던 개념 박스 하나를 고른다.
 * 그 위에 ▶ 이어 풀기(이 유형에서 풀던 것) — 있을 때만. 누르면 같은 펫쌤 팝업을 거친다.
 */
import { useState } from 'react';
import { ArrowLeft, Play, Plus, X } from 'lucide-react';
import { quizBuckets, unitsInScope } from '../../../core';
import type { Id, PetVoice, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { DEFAULT_VOICE, QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { Button, Modal, OnOff, TreeCheck } from '../../../ui';
import { PetFace } from '../notes/Pet';
import { PETS } from '../notes/pets';
import { useSubjectView } from '../notes/view';
import type { RailFormat } from '../railFormat';
import { BUCKETS, bookBuckets, booksInScope, bucketCount, pickedBook, type Book, type Bucket, type QuizBooks } from './books';
import { FormatIcon } from './FormatIcon';
import type { PickMemory } from './pickMemory';
import { useSolveFocus } from './useSolveFocus';
import './QuizPick.css';

/** 시작할 수 있게 다 고른 값 */
export type PickReady = { scopeIds: Id[]; book: Book; bucket: Bucket; openBook: boolean; shuffle?: boolean };

type Step = 1 | 2 | 3;
/** 팝업에서 쓰는 말: 안 푼 · 틀린 · ★ 표시한 · 모든 */
const WHAT: Record<Bucket, string> = { unsolved: '안 푼', wrong: '틀린', bookmarked: '★ 표시한', all: '모든' };
// 펫쌤 말투대로 (딱쌤·다정쌤 존댓말, 야야쌤 반말)
const ASK: Record<PetVoice, (what: string, n: number) => string> = {
  ttak: (what, n) => `${what} 문제 ${n}개. 도전해 볼까요?`,
  dajeong: (what, n) => `${what} 문제가 ${n}개 있어요. 같이 도전해 볼까요?`,
  yaya: (what, n) => `${what} 문제 ${n}개! 도전해 볼래?`,
};
const ASK_RESUME: Record<PetVoice, (at: number, n: number) => string> = {
  ttak: (at, n) => `${n}문제 중 ${at}번째부터 이어서 풀까요?`,
  dajeong: (at, n) => `지난번에 ${n}문제 중 ${at}번째까지 왔어요. 이어서 풀어 볼까요?`,
  yaya: (at, n) => `${n}문제 중 ${at}번째부터! 이어서 풀래?`,
};

export function QuizPick({ snap, tree, format, me, books, value, scopeTitle, onChange, bookDefault, resume, onResume, onStart, onMake, onClose }: {
  snap: SubjectSnapshot;
  tree: TreeNode[];
  format: RailFormat;
  me: Id | null;
  books: QuizBooks;
  /** 지금 골라진 값 (처음엔 범위 = 보던 개념 박스) */
  value: PickMemory;
  /** 골라진 범위 이름 (단계표) */
  scopeTitle: string;
  onChange: (next: PickMemory) => void;
  /** 팝업 [클로즈북 | 오픈북]의 처음 값 — 다가오는 시험 설정 */
  bookDefault: boolean;
  /** 이 유형에서 풀던 것: 범위 이름 · 문제집 · 몇 번째(1부터) / 모두 · 그때 풀이 방식 */
  resume?: { where: string; label: string; at: number; total: number; openBook: boolean };
  onResume: (openBook: boolean) => void;
  onStart: (ready: PickReady) => void;
  /** ＋ 내 문제 만들기 (지금 범위 · 이 유형) */
  onMake: () => void;
  onClose?: () => void;
}) {
  const panel = useSolveFocus();
  const voice = useSubjectView().voice ?? DEFAULT_VOICE;
  const [step, setStep] = useState<Step>(1);
  const [ask, setAsk] = useState<{ book: Book; bucket: Bucket; n: number } | null>(null); // 시작 팝업
  const [askResume, setAskResume] = useState(false);
  const [open, setOpen] = useState(value.openBook ?? bookDefault);
  const [shuffle, setShuffle] = useState(false);
  const unitIds = value.scopeIds.length ? new Set(unitsInScope(tree, value.scopeIds).map((u) => u.id)) : undefined;
  const all = unitIds ? quizBuckets(snap, unitIds, format) : null;
  const total = all ? bucketCount(all, 'all') : 0;
  const visible = all ? booksInScope(all, books) : [];
  const currentBook = pickedBook(visible, value.book, me);
  const buckets = currentBook && all ? bookBuckets(all, currentBook, books) : null;
  const name = QUIZ_FORMAT_LABEL[format];
  // 팝업 간추림: 이어 풀기면 지난번 문제집, 아니면 지금 고른 것
  const sumBook = askResume && resume ? resume.label : ask ? books.labels.get(ask.book)?.label : undefined;
  const closeAsk = () => { setAsk(null); setAskResume(false); setShuffle(false); };
  function go() {
    if (askResume) { onResume(open); return; }
    if (!ask || !value.scopeIds.length) return;
    onChange({ ...value, openBook: open }); // 다음에 팝업을 열면 이번 방식이 처음 값
    onStart({ scopeIds: value.scopeIds, book: ask.book, bucket: ask.bucket, openBook: open, shuffle });
  }

  // 단계표: 세 칸을 늘 보여 주고, 지나온 단계만 고른 것을 쓴다. 지나온 칸을 누르면 그 화면으로
  const crumbs: { at: Step; name: string; value?: string }[] = [
    { at: 1, name: '범위', value: step > 1 ? scopeTitle : undefined },
    { at: 2, name: '문제집', value: step > 2 && currentBook ? books.labels.get(currentBook)?.label : undefined },
    { at: 3, name: '도전', value: ask ? BUCKETS.find((x) => x.id === ask.bucket)?.label : undefined },
  ];

  return <section className={`qp fp fp-s${step}`} aria-label={`${name} 문제 고르기`} ref={panel}>
    {resume && <button type="button" className="fp-resume" onClick={() => { setOpen(resume.openBook); setAskResume(true); }}
      aria-label={`이어 풀기: ${resume.where} · ${resume.label} · ${resume.total}문제 중 ${resume.at}번째부터`}>
      <Play size={18} aria-hidden /><span>이어 풀기</span>
      <span className="fp-resume-tags" aria-hidden><span>{resume.where}</span><span>{resume.label}</span></span>
      <b aria-hidden>{resume.at} / {resume.total}</b>
    </button>}
    <header className="qp-head fp-head">
      {step > 1 && <Button size="small" variant="ghost" aria-label="뒤로" onClick={() => setStep((step - 1) as Step)}><ArrowLeft size={16} aria-hidden /></Button>}
      <ol className="fp-steps" aria-label="고른 것">
        {crumbs.map((c) => {
          const inner = <><small>{c.name}</small><span>{c.value ?? ' '}</span></>;
          const cls = c.at === step ? 'now' : c.at > step ? 'later' : '';
          return <li key={c.at} className={cls} aria-current={c.at === step ? 'step' : undefined}>
            {c.at < step ? <button type="button" onClick={() => setStep(c.at)} aria-label={`${c.name} ${c.value ?? ''} 다시 고르기`}>{inner}</button> : <div>{inner}</div>}
          </li>;
        })}
      </ol>
      {onClose && <Button size="small" variant="ghost" onClick={onClose} aria-label="문제 고르기 닫기"><X size={16} aria-hidden /></Button>}
    </header>
    <div className="fp-list">
      {step === 1 && <>
        <div className="fp-scope">
          <TreeCheck tree={tree} value={value.scopeIds} onChange={(ids) => onChange({ ...value, scopeIds: ids })} label="문제 범위" />
        </div>
        {/* 다 해제하면 고를 문제가 없다. 목차는 위 칸 안에서만 스크롤되고, [다음]은 그 아래 따로 있다 */}
        <div className="fp-foot"><Button variant="primary" className="fp-next" disabled={!value.scopeIds.length} onClick={() => setStep(2)}>{value.scopeIds.length ? `다음 · 문제 ${total}개` : '범위를 골라 주세요'}</Button></div>
      </>}
      {/* 지난번에 고른 문제집 · 도전은 켜진 채로 보인다 — 다시 누르면 다음으로 */}
      {step === 2 && <div className="fp-books" role="group" aria-label="문제집">
        {visible.map((b) => (
          <button key={b.id} type="button" className={`fp-book-btn ${currentBook === b.id ? 'on' : ''}`} aria-pressed={currentBook === b.id}
            onClick={() => { onChange({ ...value, book: b.id }); setStep(3); }}>
            <span>{b.label}</span><b>{b.count}</b>
          </button>
        ))}
        <button type="button" className="fp-make" onClick={onMake} aria-label={`${name} 내 문제 만들기`} title="내 문제 만들기"><Plus size={18} aria-hidden /></button>
      </div>}
      {step === 3 && buckets && currentBook && <div className="fp-buckets" role="group" aria-label="도전">{BUCKETS.map((x) => {
        const n = bucketCount(buckets, x.id);
        return <button key={x.id} type="button" className={value.bucket === x.id ? 'on' : ''} aria-pressed={value.bucket === x.id} disabled={!n}
          onClick={() => { onChange({ ...value, book: currentBook, bucket: x.id }); setOpen(value.openBook ?? bookDefault); setAsk({ book: currentBook, bucket: x.id, n }); }}>
          <span>{x.label}</span><strong>{n}</strong>
        </button>;
      })}</div>}
    </div>
    {/* 바로 시작하지 않고 펫쌤이 한 번 묻는다. 두 줄: [도전! · 유형 · 문제집 · 클로즈북|오픈북] / [대사 · 취소|시작] */}
    <Modal open={!!ask || askResume} title="도전!" onClose={closeAsk}
      aside={(ask || askResume) && <div className="fp-ask-sum">
        <span className="fp-ask-tags"><span title={name} aria-label={name}><FormatIcon format={format} size={18} /></span>{sumBook && <span>{sumBook}</span>}</span>
        <div className="fp-ask-options">
          <OnOff label="풀이 방식" names={['클로즈북', '오픈북']} on={open} onChange={setOpen} />
          {!askResume && <OnOff label="문제 순서" names={['개념 순', '무작위']} on={shuffle} onChange={setShuffle} />}
        </div>
      </div>}>
      {(ask || askResume) && <div className="fp-ask">
        <PetFace voice={voice} size={56} />
        <p className="fp-ask-bubble"><b>{PETS[voice].name}</b><br />{askResume && resume ? ASK_RESUME[voice](resume.at, resume.total) : ask ? ASK[voice](WHAT[ask.bucket], ask.n) : ''}</p>
        <div className="fp-ask-go"><Button onClick={closeAsk}>취소</Button><Button variant="primary" onClick={go}>시작</Button></div>
      </div>}
    </Modal>
  </section>;
}
