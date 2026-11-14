/**
 * 📒 오답노트 = 문제집. 개념 탭처럼 목차 순서대로 쭉(1열에서 범위), 문제마다 번호 · 지문 한 줄 · 형식 · 내 기록(✔✖).
 * 누르면 3열에서 그 문제를 푼다.
 */
import { useEffect, useState } from 'react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import { useToast } from '../../../ui';
import { inQuizSet, latestResults, type QuizSet } from '../../../core';
import type { Id, Quiz, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';

const FORMAT_SHORT: Record<QuizFormat, string> = { ox: 'OX', mc3: '3지', mc5: '5지', short: '단답' };
const PICKS: (QuizFormat | 'all')[] = ['all', 'ox', 'mc3', 'mc5'];
/** 지문 첫 줄을 마크다운 기호 없이 */
const firstLine = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[*_`#>=$]/g, '').split('\n').map((x) => x.trim()).find(Boolean) ?? '(지문 없음)';

export function Workbook({ snap, units, title, picked, onPick }: { snap: SubjectSnapshot; units: TreeNode[]; title: string; picked: Id | null; onPick: (quiz: Quiz) => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [me, setMe] = useState<Id | null>(null);
  useEffect(() => { void port.currentUserId().then(setMe).catch(() => setMe(null)); }, [port]);
  const [mineOnly, setMineOnly] = useState(false);
  const [set, setSet] = useState<QuizSet>(null);
  async function act(f: () => Promise<void>, done: string) {
    try { await f(); await refresh(snap.subject.id); toast(done); }
    catch (e) { toast(e instanceof Error ? e.message : '처리하지 못했어요.', 'error'); }
  }
  const [format, setFormat] = useState<QuizFormat | 'all'>('all');
  const [wrongOnly, setWrongOnly] = useState(false);
  const unitIds = new Set(units.map((u) => u.id));
  const inScope = snap.quizzes.filter((q) => !q.retired && unitIds.has(q.nodeId));
  const latestAll = latestResults(snap.attempts);
  // 유형·틀린 것만으로 거른다 (개수는 거르기 전 범위 기준)
  // 한 번에 올린 문제는 생성 시각이 같아 서버 순서가 id(무작위)로 섞인다 → 묻는 항목의 본문 순서 · 올린 순서 · 유형 순으로 다시 줄 세운다
  const blockPos = new Map(snap.blocks.map((b) => [b.id, b.position]));
  const posOf = (q: Quiz) => blockPos.get(q.blockIds?.[0] ?? '') ?? '￿';
  const fmtRank = (f: QuizFormat) => ['ox', 'mc3', 'mc5', 'short'].indexOf(f);
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const live = [...inScope].sort((a, b) => cmp(posOf(a), posOf(b)) || cmp(a.createdAt, b.createdAt) || fmtRank(a.format) - fmtRank(b.format)).filter((q) => (format === 'all' || q.format === format) && (!wrongOnly || latestAll.get(q.id) === false) && (!mineOnly || (!!me && q.authorId === me)) && inQuizSet(q, set));
  const attemptsOf = new Map<Id, boolean[]>();
  for (const a of [...snap.attempts].sort((x, y) => Date.parse(x.at) - Date.parse(y.at))) attemptsOf.set(a.quizId, [...(attemptsOf.get(a.quizId) ?? []), a.isCorrect]);
  const starred = new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId));
  // 번호는 목차 순서대로 1부터 이어서
  const groups = units.map((u) => ({ unit: u, quizzes: live.filter((q) => q.nodeId === u.id) })).filter((g) => g.quizzes.length)
    .reduce<{ unit: TreeNode; quizzes: Quiz[]; from: number }[]>((acc, g) => [...acc, { ...g, from: (acc.at(-1)?.from ?? 1) + (acc.at(-1)?.quizzes.length ?? 0) }], []);

  return (
    <div className="wb">
      <h1 className="wb-title">{title}</h1>
      {/* 유형 먼저, 그다음 그 유형이 있는 문제집 (⚔️ 문제 도전과 같은 순서) */}
      <div className="wb-filters" role="group" aria-label="문제 거르기">
        {PICKS.map((f) => {
          const n = inScope.filter((q) => (f === 'all' || q.format === f) && (!wrongOnly || latestAll.get(q.id) === false)).length;
          return (
            <button key={f} aria-pressed={format === f} className={format === f ? 'on' : ''} disabled={!n && format !== f} onClick={() => { setFormat(f); setSet(null); }}>
              {f === 'all' ? '전부' : FORMAT_SHORT[f]} <b>{n}</b>
            </button>
          );
        })}
        <button aria-pressed={wrongOnly} className={`wb-wrong ${wrongOnly ? 'on' : ''}`} onClick={() => setWrongOnly(!wrongOnly)}>✖ 틀린 것만</button>
        {inScope.some((q) => me && q.authorId === me) && <button aria-pressed={mineOnly} className={mineOnly ? 'on' : ''} onClick={() => setMineOnly(!mineOnly)}>✍️ 내 문제</button>}
      </div>
      {inScope.some((q) => q.authorId) && (() => {
        const ofFormat = inScope.filter((q) => format === 'all' || q.format === format);
        const authors = [...new Set(ofFormat.map((q) => q.authorId).filter((x): x is Id => !!x))];
        const sets = [{ id: 'official' as QuizSet, label: 'WingWing 공식' },
          ...authors.map((id) => ({ id: id as QuizSet, label: `✍️ ${snap.authors?.find((a) => a.id === id)?.nickname ?? '친구'}` })),
          { id: null as QuizSet, label: '전부' }]
          .map((x) => ({ ...x, n: ofFormat.filter((q) => inQuizSet(q, x.id)).length })).filter((x) => x.n > 0 || x.id === null);
        return (
          <div className="wb-filters" role="radiogroup" aria-label="문제집">
            {sets.map((x) => <button key={String(x.id)} role="radio" aria-checked={set === x.id} className={set === x.id ? 'on' : ''} onClick={() => setSet(x.id)}>{x.label} <b>{x.n}</b></button>)}
          </div>
        );
      })()}
      {!groups.length && <p className="muted">{inScope.length ? '고른 조건에 맞는 문제가 없어요.' : '이 범위에는 아직 문제가 없어요. 문제가 들어오면 여기서 풀 수 있어요.'}</p>}
      {groups.map(({ unit, quizzes, from }) => (
        <section key={unit.id} className="wb-unit">
          <h2>{unit.label}</h2>
          <ol className="wb-list">
            {quizzes.map((q, i) => {
              const n = from + i;
              const tries = attemptsOf.get(q.id) ?? [];
              const last = latestAll.get(q.id);
              return (
                <li key={q.id}>
                  <button className={`wb-row ${picked === q.id ? 'on' : ''} ${last === false ? 'wrong' : ''}`} onClick={() => onPick(q)} aria-current={picked === q.id}>
                    <span className="wb-no">{n}.</span>
                    <span className="wb-q">{firstLine(q.question)}</span>
                    <span className="wb-fmt">{FORMAT_SHORT[q.format]}</span>
                    {q.authorId && <span className="wb-mine" title="친구가 만든 문제">✍️ {snap.authors?.find((x) => x.id === q.authorId)?.nickname ?? '친구'}</span>}
                    <span className="wb-rec" aria-label={tries.length ? `풀이 ${tries.length}번, 마지막 ${last ? '정답' : '오답'}` : '안 풀었음'}>
                      {starred.has(q.id) && <b className="wb-star">★</b>}
                      {tries.length ? tries.slice(-3).map((ok, i) => <i key={i} className={ok ? 'ok' : 'bad'}>{ok ? '✔' : '✖'}</i>) : <em>안 풀었음</em>}
                    </span>
                  </button>
                  {me && q.authorId === me && (
                    <span className="wb-mine-acts">
                      <span className="muted">내가 만든 문제 · 모두에게 보여요</span>
                      <button onClick={() => void act(() => port.retireMyQuiz(q.id), '내 문제에서 뺐어요')}>빼기</button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
