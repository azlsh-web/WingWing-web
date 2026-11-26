/**
 * ⚔️ 문제 고르기 — ① 범위 → ② 유형 → ③ 문제집(+ 내 문제 만들기) → ④ 도전(안 푼·X·★·모두) → 펫쌤 팝업에서 [클로즈북 | 오픈북] 고르고 [시작].
 * 그 위에 ▶ 이어 풀기(지난 도전을 풀던 문제부터) — 지난 도전이 있을 때만. 누르면 같은 펫쌤 팝업을 거친다.
 * 맨 위는 네 칸 단계표: 칸마다 위에 작은 단계 이름, 아래에 고른 것(고르고 넘어간 단계만). 지금 칸은 밑줄
 */
import { useState } from 'react';
import { ArrowLeft, Play, Plus } from 'lucide-react';
import type { QuizFilter } from '../../../app/contracts';
import { quizBuckets, type QuizSet } from '../../../core';
import type { Id, PetVoice, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { DEFAULT_VOICE, QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { Button, Modal, OnOff, TreeCheck } from '../../../ui';
import { PetFace } from '../notes/Pet';
import { PETS } from '../notes/pets';
import { useSubjectView } from '../notes/view';
import './FormatPick.css';
import { FormatIcon } from './FormatIcon';
import { useSolveFocus } from './useSolveFocus';

type Step = 1 | 2 | 3 | 4;
type Filter = 'unsolved' | 'wrong' | 'bookmarked' | 'all';
const FORMATS: (QuizFormat | null)[] = [null, 'ox', 'mc3', 'mc5']; // 2×2: All·OX / 3지·5지
const FILTERS: { id: Filter; label: string; what: string }[] = [
  { id: 'unsolved', label: '안 푼', what: '안 푼' }, { id: 'wrong', label: 'X', what: '틀린' },
  { id: 'bookmarked', label: '★', what: '★ 표시한' }, { id: 'all', label: '모두', what: '모든' },
];
const formatLabel = (f: QuizFormat | null) => (f ? QUIZ_FORMAT_LABEL[f] : 'All');
/** 유형 표시: All은 글자, 나머지는 아이콘만 (사용자 2026-11-25). 이름은 부르는 쪽 aria-label·title로 */
const TypeMark = ({ format, size }: { format: QuizFormat | null; size: number }) =>
  format === null ? <strong className="fp-all">All</strong> : <FormatIcon format={format} size={size} />;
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

export function FormatPick({ snap, unitIds, tree, scopeIds, onScope, startFormat, openBook: bookDefault = false, onPick, onMake, resume, onResume }: {
  snap: SubjectSnapshot; unitIds?: Set<Id>; scopeTitle?: string;
  /** 범위 고르기 (여러 곳). 비우면 과목 전체 */
  tree?: TreeNode[]; scopeIds?: Id[]; onScope?: (ids: Id[]) => void;
  /** 풀기·만들기에서 돌아올 때 고르던 유형 — ③ 문제집부터 다시 보여 준다 */
  startFormat?: QuizFormat | null;
  /** 시작 팝업 스위치의 처음 값 — 다가오는 시험 설정(또는 이번에 고른 것) */
  openBook?: boolean;
  onPick: (format: QuizFormat | null, set: QuizSet, filter: QuizFilter | undefined, openBook: boolean) => void;
  onMake?: (format: QuizFormat | null) => void; // 닫기 버튼은 두지 않는다 — ⚔️를 다시 누르면 닫힌다
  /** 지난 도전: 유형·문제집, 몇 번째(1부터) / 모두 몇 문제, 그때 풀이 방식 */
  resume?: { format: QuizFormat | null; set: QuizSet; at: number; total: number; openBook: boolean };
  onResume?: (openBook: boolean) => void;
}) {
  const panel = useSolveFocus();
  const voice = useSubjectView().voice ?? DEFAULT_VOICE;
  const hasScope = !!(tree && tree.length > 0 && scopeIds && onScope);
  const first: Step = hasScope ? 1 : 2;
  // picked: ②에서 실제로 누른 유형 (undefined = 아직 안 고름 → 아무 칸도 켜지 않는다). null = 모두
  const [picked, setFormat] = useState<QuizFormat | null | undefined>(startFormat);
  const format = picked ?? null;
  const [step, setStep] = useState<Step>(startFormat !== undefined ? 3 : first);
  const [book, setBook] = useState<{ id: QuizSet; short: string }>({ id: null, short: '모두' });
  const [ask, setAsk] = useState<(typeof FILTERS)[number] & { n: number } | null>(null); // 시작 팝업
  const [open, setOpen] = useState(bookDefault);
  const [askResume, setAskResume] = useState(false);
  const buckets = (f: QuizFormat | null, s?: QuizSet) => quizBuckets(snap, unitIds, f, s);
  const count = (f: QuizFormat | null, s?: QuizSet) => {
    const b = buckets(f, s);
    return b.unsolved.length + b.wrong.length + b.correct.length;
  };
  const all = buckets(format);
  const authors = [...new Set([...all.unsolved, ...all.wrong, ...all.correct].flatMap((q) => q.authorId ? [q.authorId] : []))];
  const nick = (id: string) => snap.authors?.find((a) => a.id === id)?.nickname ?? '친구';
  const books: { id: QuizSet; label: string; short: string }[] = [
    { id: 'official', label: 'WingWing 공식', short: '공식' },
    ...authors.map((id) => ({ id, label: `✍️ ${nick(id)}`, short: nick(id) })),
    { id: null, label: '모두', short: '모두' },
  ];
  const bookShort = (id: QuizSet) => (id === 'official' ? '공식' : id ? nick(id) : '모두');
  // 팝업 간추림: 이어 풀기면 지난번 것, 아니면 지금 고른 것
  const sumFormat = askResume && resume ? resume.format : format;
  const sumBook = askResume && resume ? bookShort(resume.set) : book.short;
  const closeAsk = () => { setAsk(null); setAskResume(false); };

  // 단계표: 네 칸을 늘 보여 주고, 지나온 단계만 고른 것을 쓴다. 지나온 칸을 누르면 그 화면으로
  const crumbs: { at: Step; name: string; value?: string }[] = [
    { at: 1, name: '과목', value: snap.subject.name },
    { at: 2, name: '유형', value: step > 2 ? formatLabel(format) : undefined },
    { at: 3, name: '문제집', value: step > 3 ? book.short : undefined },
    { at: 4, name: '도전', value: ask?.label },
  ];

  return <section className={`qp fp fp-s${step}`} aria-label="문제 고르기" ref={panel}>
    {resume && onResume && <button type="button" className="fp-resume" onClick={() => { setOpen(resume.openBook); setAskResume(true); }}
      aria-label={`이어 풀기: ${formatLabel(resume.format)} · ${bookShort(resume.set)} · ${resume.total}문제 중 ${resume.at}번째부터`}>
      <Play size={18} aria-hidden /><span>이어 풀기</span>
      <span className="fp-resume-tags" aria-hidden><TypeMark format={resume.format} size={18} /><span>{bookShort(resume.set)}</span></span>
      <b aria-hidden>{resume.at} / {resume.total}</b>
    </button>}
    <header className="qp-head fp-head">
      {step > first && <Button size="small" variant="ghost" aria-label="뒤로" onClick={() => setStep((step - 1) as Step)}><ArrowLeft size={16} aria-hidden /></Button>}
      <ol className="fp-steps" aria-label="고른 것">
        {crumbs.map((c) => {
          const inner = <><small>{c.name}</small><span>{c.value ?? ' '}</span></>;
          const cls = c.at === step ? 'now' : c.at > step ? 'later' : '';
          return <li key={c.at} className={cls} aria-current={c.at === step ? 'step' : undefined}>
            {c.at < step && c.at >= first ? <button type="button" onClick={() => setStep(c.at)} aria-label={`${c.name} ${c.value ?? ''} 다시 고르기`}>{inner}</button> : <div>{inner}</div>}
          </li>;
        })}
      </ol>
    </header>
    <div className="fp-list">
      {step === 1 && hasScope && <>
        <div className="fp-scope">
          <TreeCheck tree={tree!} value={scopeIds!} onChange={onScope!} label="문제 범위" />
        </div>
        {/* 다 해제하면 고를 문제가 없다. 목차는 위 칸 안에서만 스크롤되고, [다음]은 그 아래 따로 있다 */}
        <div className="fp-foot"><Button variant="primary" className="fp-next" disabled={!scopeIds!.length} onClick={() => setStep(2)}>{scopeIds!.length ? `다음 · 문제 ${count(null)}개` : '범위를 골라 주세요'}</Button></div>
      </>}
      {step === 2 && <div className="fp-types" role="group" aria-label="유형">{FORMATS.map((x) => (
        // 0개여도 고를 수 있다 — ③에서 [+]로 그 유형 문제를 만들 수 있어서. 개수는 ③④에서 보인다
        <button key={String(x)} type="button" className={picked === x ? 'on' : ''} aria-pressed={picked === x} aria-label={formatLabel(x)} title={formatLabel(x)} onClick={() => { setFormat(x); setStep(3); }}>
          <TypeMark format={x} size={36} />
        </button>
      ))}</div>}
      {step === 3 && <div className="fp-books" role="group" aria-label="문제집">
        {books.map((b) => {
          const n = count(format, b.id);
          return <button key={String(b.id)} type="button" className="fp-book-btn" disabled={!n} onClick={() => { setBook({ id: b.id, short: b.short }); setStep(4); }}>
            <span>{b.label}</span><b>{n}</b>
          </button>;
        })}
        {onMake && <button type="button" className="fp-make" onClick={() => onMake(format)} aria-label={`${formatLabel(format)} 내 문제 만들기`} title="내 문제 만들기"><Plus size={18} aria-hidden /></button>}
      </div>}
      {step === 4 && <div className="fp-buckets" role="group" aria-label="도전">{FILTERS.map((x) => {
        const n = x.id === 'all' ? count(format, book.id) : buckets(format, book.id)[x.id].length;
        return <button key={x.id} disabled={!n} onClick={() => setAsk({ ...x, n })}><span>{x.label}</span><strong>{n}</strong></button>;
      })}</div>}
    </div>
    {/* 바로 시작하지 않고 펫쌤이 한 번 묻는다. [취소] 왼쪽, [시작] 오른쪽 */}
    <Modal open={!!ask || askResume} title="도전!" onClose={closeAsk}
      actions={<><Button onClick={closeAsk}>취소</Button><Button variant="primary" onClick={() => { if (askResume) onResume?.(open); else if (ask) onPick(format, book.id, ask.id, open); }}>시작</Button></>}>
      {(ask || askResume) && <div className="fp-ask">
        <PetFace voice={voice} size={56} />
        <p className="fp-ask-bubble"><b>{PETS[voice].name}</b><br />{askResume && resume ? ASK_RESUME[voice](resume.at, resume.total) : ask ? ASK[voice](ask.what, ask.n) : ''}</p>
      </div>}
      {/* 고른 것 간추림: 유형 · 문제집 (도전·개수는 말풍선에 있다) + 풀이 방식 스위치 */}
      {(ask || askResume) && <div className="fp-ask-sum">
        <span className="fp-ask-tags"><span title={formatLabel(sumFormat)} aria-label={formatLabel(sumFormat)}><TypeMark format={sumFormat} size={18} /></span><span>{sumBook}</span></span>
        <OnOff label="풀이 방식" names={['클로즈북', '오픈북']} on={open} onChange={setOpen} />
      </div>}
    </Modal>
  </section>;
}
