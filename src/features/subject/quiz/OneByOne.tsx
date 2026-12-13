/**
 * 문제집 한 문제씩 보기 (설정 → 문제 풀기 → 한 문제씩, 이 기기만). 기본은 목록 그대로다.
 * 예전 ajou-bio-study · 지운 풀이 판(QuizPanel)의 듀오링고식 흐름을 문제집 카드 위에 되살렸다 (사용자 2026-12-13):
 *  - 위: 지금 단원 · 몇 번째 · 진행률 막대(이번에 푼 만큼 찬다)
 *  - 가운데: 문제집 카드 하나 (답 · 기록 · 내리기 · 신고는 목록과 같다)
 *  - 아래: 단원 진행도 점 위에 펫쌤, 다음 점에 간식. 맞히고 [다음]을 누르면 펫쌤이 간식으로 뛰어가 먹는다.
 *    단원이 바뀌면 펫쌤이 [다음] 속으로 뛰어들고 다음 단원 이름이 지나간 뒤 반대쪽 단추에서 나온다.
 *  - 다 넘기면 이번 결과(O · △ · X)와 [X 다시] [★ 다시] [전체 다시]
 * 기록은 문제집과 같은 곳에 쓴다 — DB · 서버는 그대로.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { DEFAULT_VOICE, type Id, type SolveResult } from '../../../types/schema';
import { Button, NodeLabel } from '../../../ui';
import { PETS } from '../notes/pets';
import { useSubjectView } from '../notes/view';
import type { ScrollCommand } from '../notes/Reading';
import { playSfx } from '../sound/audio';
import { jumpIndex, tallyResults, trackStart, type OneItem } from './oneByOneItems';

const SYMBOLS: Record<SolveResult, string> = { o: 'O', peek: '△', x: 'X' };
/** 단원 넘김: 펫쌤이 단추 속으로 → 다음 단원 이름이 지나감 → 반대쪽 단추에서 튀어나와 첫 점에 앉음 */
type Turn = { phase: 'out' | 'name' | 'in'; dir: 1 | -1; to: number; label: string };
const TURN_OUT_MS = 530;
const TURN_NAME_MS = 2000;
const TURN_IN_MS = 600;
const EAT_MS = 1900;
const still = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** el 가운데에서 to 가운데까지(px) */
function gap(el: Element, to: Element) {
  const a = el.getBoundingClientRect(), b = to.getBoundingClientRect();
  return { x: b.left + b.width / 2 - (a.left + a.width / 2), y: b.top + b.height / 2 - (a.top + a.height / 2) };
}
/** 단추가 펫쌤을 삼키거나 내보낼 때 꿀꺽 */
const gulp = (b: Element | undefined) => b?.animate?.([{ transform: 'none' }, { transform: 'scale(1.08)', offset: .4 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });

export function OneByOne({ items, resetKey, active, jump, onActiveUnit, resultNow, pastResult, starred, onRetry, renderQuestion }: {
  items: OneItem[];
  /** 필터가 바뀌면 처음 문제부터 */
  resetKey: string;
  active: boolean;
  /** 목차 · [N문제 풀기] · 방금 만든 문제 — 그 단원 첫 문제(문제 자리가 있으면 그 문제)로 */
  jump: ScrollCommand | null;
  onActiveUnit: (id: Id | null) => void;
  /** 이번에 푼 결과 (다시 답하기 전까지) */
  resultNow: (item: OneItem) => SolveResult | undefined;
  /** 지난번까지의 마지막 결과 — 이번에 안 푼 점에 흐리게 */
  pastResult: (item: OneItem) => SolveResult | undefined;
  starred: ReadonlySet<Id>;
  /** 끝 화면의 다시 풀기: 그 문제들의 이번 답을 비운다 */
  onRetry: (items: OneItem[]) => void;
  renderQuestion: (item: OneItem) => ReactNode;
}) {
  const pet = PETS[useSubjectView().voice ?? DEFAULT_VOICE];
  // 다시 풀기는 고른 문제만 (null = 문제집 전체). 지금 문제는 id로 잡아 목록이 바뀌어도 그 문제에 머문다
  const [run, setRun] = useState<Id[] | null>(null);
  const [cur, setCur] = useState<{ id: Id | null; index: number }>({ id: null, index: 0 });
  const [ended, setEnded] = useState(false);
  const [eating, setEating] = useState(false);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [slide, setSlide] = useState<'next' | 'prev' | null>(null);
  const [resetFor, setResetFor] = useState(resetKey);
  if (resetFor !== resetKey) {
    setResetFor(resetKey); setRun(null); setCur({ id: null, index: 0 }); setEnded(false); setEating(false); setTurn(null); setSlide(null);
  }
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const wantFocus = useRef(false);

  const byId = new Map(items.map((item) => [item.quiz.id, item]));
  const again = run ? run.flatMap((id) => byId.get(id) ?? []) : [];
  // 다시 풀던 문제가 모두 빠졌으면(내려짐 · 필터) 문제집 전체로
  const list = again.length ? again : items;
  const found = cur.id ? list.findIndex(({ quiz }) => quiz.id === cur.id) : -1;
  const at = found >= 0 ? found : Math.max(0, Math.min(cur.index, list.length - 1));
  const item = list[at];
  const result = item ? resultNow(item) : undefined;
  const correct = result === 'o';
  const over = ended || !item;
  const go = (index: number) => {
    const next = list[index];
    if (next) setCur({ id: next.quiz.id, index });
  };

  // 목차 · [N문제 풀기]: 명령마다 한 번만 (문제집 목록의 스크롤 명령과 같은 규칙). 보이는 동안 · 문제가 있을 때만
  const [jumpedFor, setJumpedFor] = useState<number | null>(null);
  if (active && jump && items.length && jumpedFor !== jump.nonce) {
    setJumpedFor(jump.nonce);
    const to = jumpIndex(items, jump.unitId ?? null, jump.blockId);
    if (to >= 0) {
      setRun(null); setEnded(false); setTurn(null); setEating(false); setSlide(null);
      setCur({ id: items[to]!.quiz.id, index: to });
    }
  }

  // 지금 보는 단원 = 지금 문제의 단원 (목차 표시 · 범위)
  const unitId = over ? null : item.node.id;
  useEffect(() => { if (active && unitId) onActiveUnit(unitId); }, [active, unitId, onActiveUnit]);

  // 누른 이동만 초점 · 자리를 옮긴다 — 처음 열 때 필터 판 같은 곳의 초점을 빼앗지 않는다
  const currentId = over ? null : item.quiz.id;
  useEffect(() => {
    if (!wantFocus.current || turn) return;
    wantFocus.current = false;
    const el = section.current;
    if (!el) return;
    if (el.getBoundingClientRect().top < 0 || (el.closest('.col-scroll')?.getBoundingClientRect().top ?? 0) > el.getBoundingClientRect().top) {
      el.scrollIntoView({ block: 'start' });
    }
    el.querySelector<HTMLElement>('.solve-question, .ob-end')?.focus({ preventScroll: true });
  }, [currentId, ended, turn]);

  // 아래 칸(진행도 · 이전 · 다음)은 문제집 칸의 보이는 바닥에 붙인다. 칸 아래 여백만큼 내려야 그 틈으로 문제 글이 비치지 않는다 (작은 폰, 사용자 12-13)
  useLayoutEffect(() => {
    const el = foot.current;
    const pane = el?.closest<HTMLElement>('.col-scroll');
    if (!el || !pane) return;
    const fit = () => { el.style.bottom = `-${getComputedStyle(pane).paddingBottom}`; };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [ended]);

  useEffect(() => { if (ended) playSfx('done'); }, [ended]);
  useEffect(() => {
    if (!eating) return;
    playSfx('snack');
    const timer = window.setTimeout(() => setEating(false), EAT_MS);
    return () => window.clearTimeout(timer);
  }, [eating]);
  useEffect(() => { if (turn?.phase === 'out') playSfx('flip'); }, [turn?.phase]);

  // 단원 넘김 한 단계씩. 그리기 전에 움직임을 걸어야 펫쌤 · 점이 한 번 번쩍 보이지 않는다
  useLayoutEffect(() => {
    if (!turn) return;
    const buttons = nav.current?.querySelectorAll('button');
    const door = (d: number) => buttons?.[d > 0 ? buttons.length - 1 : 0];
    const face = track.current?.querySelector('.solve-pet');
    const fade = (selector: string, frames: Keyframe[], options: (j: number) => KeyframeAnimationOptions) =>
      track.current?.querySelectorAll(selector).forEach((el, j) => el.animate?.(frames, options(j)));
    let timer = 0;
    if (turn.phase === 'out') {
      const d = door(turn.dir);
      if (face && d) {
        const v = gap(face, d);
        face.animate?.([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-14px)', opacity: 1, offset: .3 }, { transform: `translate(${v.x}px,${v.y}px) scale(.2)`, opacity: 0 }],
          { duration: 520, easing: 'cubic-bezier(.5,0,.75,.4)', fill: 'forwards' });
      }
      fade('.solve-dot, .solve-snack, .solve-more', [{ opacity: 1 }, { opacity: 0 }], () => ({ duration: 320, fill: 'forwards' }));
      timer = window.setTimeout(() => { gulp(d); go(turn.to); setTurn({ ...turn, phase: 'name' }); }, TURN_OUT_MS);
    } else if (turn.phase === 'name') {
      timer = window.setTimeout(() => setTurn({ ...turn, phase: 'in' }), TURN_NAME_MS - 50);
    } else {
      const d = door(-turn.dir);
      gulp(d);
      if (face && d) {
        const v = gap(face, d);
        face.animate?.([{ transform: `translate(${v.x}px,${v.y}px) scale(.2)`, opacity: 0 }, { transform: 'translateY(-16px) scale(1.06)', opacity: 1, offset: .62 }, { transform: 'none', opacity: 1 }],
          { duration: TURN_IN_MS, easing: 'cubic-bezier(.3,.7,.4,1)' });
      }
      fade('.solve-dot, .solve-snack, .solve-more', [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'none' }],
        (j) => ({ duration: 260, delay: 260 + j * 45, easing: 'ease-out', fill: 'backwards' }));
      timer = window.setTimeout(() => setTurn(null), TURN_IN_MS - 40);
    }
    return () => window.clearTimeout(timer);
    // go는 그릴 때마다 새로 만들어진다 — 단계(turn)가 바뀔 때만 다음 단계로
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);
  // 넘기는 중에 또 누르면 기다리지 않고 바로 끝낸다
  function skipTurn() {
    if (!turn) return;
    track.current?.getAnimations?.({ subtree: true }).forEach((a) => a.cancel());
    go(turn.to); setTurn(null);
  }

  function move(direction: 1 | -1) {
    if (turn) { skipTurn(); return; }
    if (!item) return;
    wantFocus.current = true;
    const to = at + direction;
    if (to >= list.length) { setEating(false); setEnded(true); return; }
    if (to < 0) return;
    const next = list[to]!;
    setSlide(direction > 0 ? 'next' : 'prev');
    // 다른 단원으로 넘어가면 넘김 연출 (동작 줄이기면 바로)
    if (next.node.id !== item.node.id && !still()) {
      setEating(false);
      setTurn({ phase: 'out', dir: direction, to, label: next.node.label });
      return;
    }
    // 맞히고 같은 단원 다음 문제로 가면 펫쌤이 간식을 먹는다
    setEating(direction > 0 && correct && next.node.id === item.node.id);
    go(to);
  }
  // 키보드: ← · →로 이전 · 다음, 숫자로 선지 (입력칸에서는 그대로 글자)
  function onKey(event: KeyboardEvent) {
    const el = event.target as HTMLElement;
    if (el.closest('input, textarea, dialog, [role="dialog"], [contenteditable="true"]') || event.altKey || event.ctrlKey || event.metaKey || over) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); move(1); return; }
    if (event.key === 'ArrowLeft') { event.preventDefault(); if (at > 0) move(-1); return; }
    if (turn) return;
    const n = Number(event.key);
    if (item.quiz.format !== 'short' && Number.isInteger(n) && n >= 1 && n <= item.quiz.choices.length) {
      const button = section.current?.querySelectorAll<HTMLButtonElement>('.solve-choices button:not(.solve-look)')[n - 1];
      if (button && !button.disabled) { event.preventDefault(); button.click(); }
    }
  }
  function retry(again: OneItem[]) {
    if (!again.length) return;
    onRetry(again);
    wantFocus.current = true;
    setRun(again.map(({ quiz }) => quiz.id));
    setCur({ id: again[0]!.quiz.id, index: 0 });
    setEnded(false); setEating(false); setTurn(null); setSlide(null);
  }

  const results = list.map(resultNow);
  const done = results.filter(Boolean).length;
  const snack = <img src={pet.snack.img} alt={pet.snack.name} draggable={false} />;

  if (over) {
    const tally = tallyResults(results);
    const wrong = list.filter((_, i) => results[i] === 'x');
    const marked = list.filter(({ quiz }) => starred.has(quiz.id));
    return (
      <section className="read-box ob ob-is-end" aria-label="한 문제씩 풀기" ref={section}>
        <div className="solve-end ob-end" tabIndex={-1}>
          <img className={`solve-end-pet ${tally.x ? 'pat' : 'joy'}`} src={pet.img} alt={tally.x ? `${pet.name}이 토닥여요` : `${pet.name}이 기뻐해요`} draggable={false} />
          <p className="ob-end-title">{list.length}문제를 끝까지 넘겼어요</p>
          <div className="solve-tally" aria-label={`O ${tally.o}, △ ${tally.peek}, X ${tally.x}`}>
            <span className="o">O <b>{tally.o}</b></span><span className="peek">△ <b>{tally.peek}</b></span><span className="x">X <b>{tally.x}</b></span>
          </div>
          <div className="ob-end-actions">
            <Button disabled={!wrong.length} onClick={() => retry(wrong)}>X 다시</Button>
            <Button disabled={!marked.length} onClick={() => retry(marked)}>★ 다시</Button>
            <Button variant="primary" disabled={!list.length} onClick={() => retry(list)}>전체 다시</Button>
          </div>
        </div>
      </section>
    );
  }

  const unitList = list.filter(({ node }) => node.id === item.node.id);
  const unitAt = unitList.findIndex(({ quiz }) => quiz.id === item.quiz.id);
  const start = trackStart(unitAt, unitList.length, 5);
  const phoneStart = trackStart(unitAt, unitList.length, 3);
  const last = at === list.length - 1;
  const answered = result !== undefined;
  return (
    <section className="read-box ob" aria-label="한 문제씩 풀기" ref={section} onKeyDown={onKey}>
      <header className="ob-head">
        <span className="solve-where"><NodeLabel label={item.node.label} /></span>
        <span className="solve-count">{at + 1} / {list.length}</span>
      </header>
      <div className="ob-bar" role="progressbar" aria-label="이번에 푼 문제" aria-valuemin={0} aria-valuemax={list.length} aria-valuenow={done}
        aria-valuetext={`${list.length}문제 중 ${done}문제`}>
        <i style={{ width: `${list.length ? (done / list.length) * 100 : 0}%` }} />
      </div>
      <div className={`ob-body ${turn ? 'is-hold' : ''}`} inert={turn ? true : undefined}>
        {item.topic && <p className="read-topic">{item.topic}</p>}
        <div key={item.key + ':' + at} className={`ob-card ${slide ? `from-${slide}` : ''}`}>{renderQuestion(item)}</div>
      </div>
      <div className="ob-foot" ref={foot}>
        <div className={`solve-track ${turn?.phase === 'name' ? 'is-name' : ''}`} ref={track} aria-label={`단원 진행도 ${unitAt + 1} / ${unitList.length}`}>
          {turn?.phase === 'name' && <span className="solve-turn-name"><b style={{ animationDuration: `${TURN_NAME_MS}ms` }}><NodeLabel label={turn.label} /></b></span>}
          {start > 0 && <span className="solve-more" aria-hidden>…</span>}
          {unitList.map((entry, i) => {
            const mine = results[list.indexOf(entry)];
            // 이번에 아직 안 풀었으면 지난번 결과를 흐리게 — 어디까지 풀었는지 이어 볼 수 있게
            const before = mine ? undefined : pastResult(entry);
            const shown = mine ?? before;
            const now = i === unitAt;
            return (
              <span key={entry.key} className={`solve-slot ${i < start || i >= start + 5 ? 'outside' : ''} ${i < phoneStart || i >= phoneStart + 3 ? 'phone-outside' : ''}`}>
                <span className={`solve-dot ${shown ?? ''} ${before ? 'past' : ''}`} aria-label={`${i + 1} ${shown ? `${before ? '지난번 ' : ''}${SYMBOLS[shown]}` : '○'}`} aria-current={now ? 'step' : undefined} />
                {now && <span className={`solve-pet ${correct ? 'joy' : answered ? 'pat' : ''} ${eating ? 'eating' : ''}`}>
                  <img src={pet.img} alt={pet.name} draggable={false} />
                  {correct && <span className="solve-heart" aria-hidden>♥</span>}
                  {answered && !correct && <span className="solve-pat" aria-hidden>♡</span>}
                  {eating && <span className="solve-bite" aria-hidden>{snack}</span>}
                </span>}
                {i === unitAt + 1 && <span className={`solve-snack ${correct ? 'wanted' : ''}`} aria-hidden>{snack}</span>}
              </span>
            );
          })}
          {start + 5 < unitList.length && <span className="solve-more" aria-hidden>…</span>}
        </div>
        <nav className="solve-nav" ref={nav} aria-label="문제 넘기기">
          <Button variant="ghost" disabled={at === 0} onClick={() => move(-1)}>‹ 이전</Button>
          <Button variant={answered ? 'primary' : 'ghost'} onClick={() => move(1)}>{last ? '결과 보기 ›' : answered ? '다음 ›' : '건너뛰기 ›'}</Button>
        </nav>
      </div>
    </section>
  );
}
