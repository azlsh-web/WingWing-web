/**
 * 📒 오답노트 = 문제집. 개념 탭처럼 목차 순서대로 쭉(1열에서 범위), 문제마다 번호 · 지문 한 줄 · 형식 · 내 기록(✔✖).
 * 누르면 3열에서 그 문제를 푼다.
 */
import { useEffect, useState } from 'react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import { useToast } from '../../../ui';
import { latestResults } from '../../../core';
import type { Id, Quiz, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';

const FORMAT_SHORT: Record<QuizFormat, string> = { ox: 'OX', mc3: '3지', mc5: '5지', short: '단답' };
const PICKS: (QuizFormat | 'all')[] = ['all', 'ox', 'mc3', 'mc5'];
/** 지문 첫 줄을 마크다운 기호 없이 */
const firstLine = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[*_`#>=$]/g, '').split('\n').map((x) => x.trim()).find(Boolean) ?? '(지문 없음)';

const SHARE_LABEL = { private: '나만', requested: '공유 신청 중', shared: '공유됨', rejected: '공유 거절(나만)' } as const;

export function Workbook({ snap, units, title, picked, onPick }: { snap: SubjectSnapshot; units: TreeNode[]; title: string; picked: Id | null; onPick: (quiz: Quiz) => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [me, setMe] = useState<Id | null>(null);
  useEffect(() => { void port.currentUserId().then(setMe).catch(() => setMe(null)); }, [port]);
  const [mineOnly, setMineOnly] = useState(false);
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
  const live = inScope.filter((q) => (format === 'all' || q.format === format) && (!wrongOnly || latestAll.get(q.id) === false) && (!mineOnly || (!!me && q.authorId === me)));
  const attemptsOf = new Map<Id, boolean[]>();
  for (const a of [...snap.attempts].sort((x, y) => Date.parse(x.at) - Date.parse(y.at))) attemptsOf.set(a.quizId, [...(attemptsOf.get(a.quizId) ?? []), a.isCorrect]);
  const starred = new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId));
  // 번호는 목차 순서대로 1부터 이어서
  const groups = units.map((u) => ({ unit: u, quizzes: live.filter((q) => q.nodeId === u.id) })).filter((g) => g.quizzes.length)
    .reduce<{ unit: TreeNode; quizzes: Quiz[]; from: number }[]>((acc, g) => [...acc, { ...g, from: (acc.at(-1)?.from ?? 1) + (acc.at(-1)?.quizzes.length ?? 0) }], []);

  return (
    <div className="wb">
      <h1 className="wb-title">{title}</h1>
      <div className="wb-filters" role="group" aria-label="문제 거르기">
        {PICKS.map((f) => {
          const n = inScope.filter((q) => (f === 'all' || q.format === f) && (!wrongOnly || latestAll.get(q.id) === false)).length;
          return (
            <button key={f} aria-pressed={format === f} className={format === f ? 'on' : ''} disabled={!n && format !== f} onClick={() => setFormat(f)}>
              {f === 'all' ? '전부' : FORMAT_SHORT[f]} <b>{n}</b>
            </button>
          );
        })}
        <button aria-pressed={wrongOnly} className={`wb-wrong ${wrongOnly ? 'on' : ''}`} onClick={() => setWrongOnly(!wrongOnly)}>✖ 틀린 것만</button>
        {inScope.some((q) => me && q.authorId === me) && <button aria-pressed={mineOnly} className={mineOnly ? 'on' : ''} onClick={() => setMineOnly(!mineOnly)}>✍️ 내 문제</button>}
      </div>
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
                    {me && q.authorId === me && <span className={`wb-mine share-${q.share ?? 'private'}`} title={SHARE_LABEL[q.share ?? 'private']}>✍️</span>}
                    <span className="wb-rec" aria-label={tries.length ? `풀이 ${tries.length}번, 마지막 ${last ? '정답' : '오답'}` : '안 풀었음'}>
                      {starred.has(q.id) && <b className="wb-star">★</b>}
                      {tries.length ? tries.slice(-3).map((ok, i) => <i key={i} className={ok ? 'ok' : 'bad'}>{ok ? '✔' : '✖'}</i>) : <em>안 풀었음</em>}
                    </span>
                  </button>
                  {me && q.authorId === me && q.share !== 'shared' && (
                    <span className="wb-mine-acts">
                      <span className="muted">{SHARE_LABEL[q.share ?? 'private']}</span>
                      {q.share === 'requested'
                        ? <button onClick={() => void act(() => port.setMyQuizShare(q.id, 'private'), '공유 신청을 취소했어요')}>신청 취소</button>
                        : <button onClick={() => void act(() => port.setMyQuizShare(q.id, 'requested'), '공유를 신청했어요. 관리자가 확인하면 모두의 문제가 돼요')}>공유 신청</button>}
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
