/**
 * 홈 — 1열 내 과목 · 가운데 LIVE 배너 + 스마트 큐 · 오른쪽 위 자료 관리 / 전체 학습 통계.
 * 사이트가 데이터 상태로 "지금 누를 버튼"을 고른다. 사용자가 찾아다니지 않게.
 */
import { useEffect, useState } from 'react';
import { BarChart3, FolderCog, Plus } from 'lucide-react';
import type { HomeScreenProps, SubjectTarget } from '../../app/contracts';
import { clockNow, localDate, currentExam, findNode, buildTree, liveSlot, progressUnitId, quizBuckets, unappliedLectures, unitsWithoutQuiz } from '../../core';
import { useAllSnapshots } from '../../data/DataProvider';
import type { SubjectSnapshot } from '../../types/schema';
import { Button, Chip } from '../../ui';
import { SubjectForm } from './SubjectForm';
import { DAYS, EXAM_TYPE_LABEL } from './labels';
import { StatsView } from './Stats';
import './home.css';

type Shortcut = { key: string; label: string; target: SubjectTarget };

/** 과목 카드의 원클릭 단축키. 앞에 있을수록 먼저 할 일 */
function shortcutsFor(snap: SubjectSnapshot): Shortcut[] {
  const subjectId = snap.subject.id;
  if (!snap.nodes.some((n) => n.kind === 'unit'))
    return snap.materials.length
      ? [{ key: 'skeleton', label: '🦴 목차·설명 만들기', target: { subjectId, vault: true } }]
      : [{ key: 'vault', label: '📦 자료 보관함에 강의노트 넣기', target: { subjectId, vault: true } }];
  const out: Shortcut[] = [];
  const b = quizBuckets(snap);
  const lec = unappliedLectures(snap.lectures);
  if (lec.length) out.push({ key: 'magic', label: `🪄 수업 기록 ${lec.length}건으로 설명 보충`, target: { subjectId, vault: lec[0]?.date ?? true } });
  if (b.wrong.length) out.push({ key: 'wrong', label: `❗ 미해결 오답 ${b.wrong.length}개 바로 풀기`, target: { subjectId, quiz: 'wrong' } });
  if (b.unsolved.length) out.push({ key: 'unsolved', label: `✍️ 안 푼 문제 ${b.unsolved.length}개 풀기`, target: { subjectId, quiz: 'unsolved' } });
  const empty = unitsWithoutQuiz(snap);
  if (empty.length) out.push({ key: 'empty', label: `⚔️ 문제 없는 단원 ${empty.length}개 — 문제 도전`, target: { subjectId, challenge: true } });
  return out;
}

function progressLabel(snap: SubjectSnapshot) {
  const id = progressUnitId(snap);
  return id ? findNode(buildTree(snap.nodes), id)?.label : undefined;
}

function useNow(ms: number) {
  const [now, setNow] = useState(() => clockNow());
  useEffect(() => { const t = window.setInterval(() => setNow(clockNow()), ms); return () => window.clearInterval(t); }, [ms]);
  return now;
}

function LiveBanner({ snap, onOpen, now }: { snap: SubjectSnapshot; onOpen: HomeScreenProps['onOpen']; now: Date }) {
  const slot = liveSlot(snap.subject, now)!;
  const label = progressLabel(snap);
  const subjectId = snap.subject.id;
  return (
    <div className="live">
      <button className="live-main" onClick={() => onOpen({ subjectId, nodeId: progressUnitId(snap) })}>
        <span className="live-dot" aria-hidden />
        <span className="live-tag">LIVE</span>
        <span className="live-text"><strong>{snap.subject.name}</strong> 실시간 수업 중{label && <> <span className="live-progress">({label} 진도)</span></>}</span>
        <span className="live-time">{slot.startTime}–{slot.endTime} · 목차로 →</span>
      </button>
      <Button size="small" className="live-memo" onClick={() => onOpen({ subjectId, nodeId: progressUnitId(snap), vault: localDate(now) })}>🎙 오늘 수업 기록</Button>
    </div>
  );
}

function QueueCard({ snap, onOpen }: { snap: SubjectSnapshot; onOpen: HomeScreenProps['onOpen'] }) {
  const shortcuts = shortcutsFor(snap);
  const b = quizBuckets(snap);
  const total = b.correct.length + b.wrong.length + b.unsolved.length;
  const exam = currentExam(snap.exams);
  const label = progressLabel(snap);
  const units = snap.nodes.filter((n) => n.kind === 'unit').length;
  return (
    <article className="qc">
      <header className="qc-head">
        <button className="qc-name" onClick={() => onOpen({ subjectId: snap.subject.id, nodeId: progressUnitId(snap) })}>{snap.subject.name}</button>
        {exam && <Chip>{exam.name} · {EXAM_TYPE_LABEL[exam.examType]}</Chip>}
      </header>
      <p className="qc-meta">
        {units ? <>단원 {units}개{label && <> · 진도 <strong>{label}</strong></>}</> : '아직 뼈대가 없어요'}
        {total > 0 && <> · 정답 {Math.round((b.correct.length / total) * 100)}%</>}
      </p>
      {total > 0 && (
        <div className="qc-bar" role="img" aria-label={`정답 ${b.correct.length}, 오답 ${b.wrong.length}, 미풀이 ${b.unsolved.length}`}>
          {b.correct.length > 0 && <span className="ok" style={{ flexGrow: b.correct.length }} />}
          {b.wrong.length > 0 && <span className="warn" style={{ flexGrow: b.wrong.length }} />}
          {b.unsolved.length > 0 && <span className="none" style={{ flexGrow: b.unsolved.length }} />}
        </div>
      )}
      <div className="qc-actions">
        {shortcuts.length === 0 && <span className="muted qc-clear">✅ 밀린 일 없음 — 개념을 복습해 보세요</span>}
        {shortcuts.map((s, i) => (
          <Button key={s.key} variant={i === 0 ? 'primary' : 'default'} size={i === 0 ? 'normal' : 'small'} onClick={() => onOpen(s.target)}>{s.label}</Button>
        ))}
      </div>
    </article>
  );
}

function ManageView({ snapshots, onOpen }: { snapshots: SubjectSnapshot[]; onOpen: HomeScreenProps['onOpen'] }) {
  const [editing, setEditing] = useState<SubjectSnapshot | null>(null);
  return (
    <div className="mg">
      <h1 className="home-title">자료 관리</h1>
      <p className="muted">과목 정보와 그 과목에 넣은 원본 자료·수업 기록을 한눈에 봐요. 자료는 과목 화면 1열 아래 <strong>📦 자료 보관함</strong>에 넣고, 🦴·🪄·⚔️ 버튼으로 AI에 맡겨요.</p>
      {snapshots.map((snap) => {
        const lec = unappliedLectures(snap.lectures).length;
        const quizzes = snap.quizzes.filter((q) => !q.retired).length;
        return (
          <section key={snap.subject.id} className="mg-card">
            <header className="mg-head">
              <h2>{snap.subject.name}</h2>
              <Button size="small" onClick={() => setEditing(snap)}>과목 정보 고치기</Button>
              <Button size="small" variant="primary" onClick={() => onOpen({ subjectId: snap.subject.id, vault: true })}>📦 자료 보관함</Button>
            </header>
            <dl className="mg-facts">
              <div><dt>시간표</dt><dd>{snap.subject.schedule.map((s) => `${DAYS[s.dayOfWeek]} ${s.startTime}–${s.endTime}`).join(', ') || '없음'}</dd></div>
              <div><dt>시험</dt><dd>{snap.exams.map((e) => `${e.name}(${EXAM_TYPE_LABEL[e.examType]}${e.date ? ` ${e.date.slice(5, 10).replace('-', '/')}` : ''})`).join(', ') || '없음'}</dd></div>
              <div><dt>원본 자료</dt><dd>{snap.materials.length ? snap.materials.map((m) => `${m.name} (${m.pageCount}쪽)`).join(', ') : '없음'}</dd></div>
              <div><dt>수업 기록</dt><dd>{snap.lectures.length}개{lec > 0 && <> · <Chip tone="warn">미반영 {lec}</Chip></>}</dd></div>
              <div><dt>문제</dt><dd>{quizzes}개 · 단원 {snap.nodes.filter((n) => n.kind === 'unit').length}개</dd></div>
            </dl>
          </section>
        );
      })}
      {editing && <SubjectForm snap={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function HomeScreen({ view, onView, onOpen }: HomeScreenProps) {
  const { snapshots, pending } = useAllSnapshots();
  const [creating, setCreating] = useState(false);
  const now = useNow(30_000);
  const live = snapshots.filter((s) => liveSlot(s.subject, now));
  const today = `${now.getMonth() + 1}월 ${now.getDate()}일 (${DAYS[now.getDay()]})`;

  return (
    <div className="home">
      <header className="home-top">
        <button className="home-brand" onClick={() => onView('queue')}>WingWing</button>
        <nav className="home-nav" aria-label="홈 메뉴">
          <Button variant={view === 'manage' ? 'primary' : 'ghost'} size="small" aria-pressed={view === 'manage'} onClick={() => onView(view === 'manage' ? 'queue' : 'manage')}><FolderCog size={15} aria-hidden />자료 관리</Button>
          <Button variant={view === 'stats' ? 'primary' : 'ghost'} size="small" aria-pressed={view === 'stats'} onClick={() => onView(view === 'stats' ? 'queue' : 'stats')}><BarChart3 size={15} aria-hidden />전체 학습 통계</Button>
        </nav>
      </header>

      <aside className="home-side" aria-label="내 과목">
        <h2 className="side-title">내 과목</h2>
        <ul className="side-list">
          {snapshots.map((snap) => {
            const b = quizBuckets(snap);
            const isLive = live.includes(snap);
            return (
              <li key={snap.subject.id}>
                <button onClick={() => onOpen({ subjectId: snap.subject.id, nodeId: progressUnitId(snap) })}>
                  <span className="side-name">{isLive && <span className="live-dot small" aria-label="수업 중" />}{snap.subject.name}</span>
                  {b.wrong.length > 0 && <span className="side-count" title="미해결 오답">{b.wrong.length}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <Button variant="ghost" className="side-add" onClick={() => setCreating(true)}><Plus size={16} aria-hidden />새 과목</Button>
      </aside>

      <main className="home-main">
        {view === 'queue' && (
          <>
            {live.map((snap) => <LiveBanner key={snap.subject.id} snap={snap} onOpen={onOpen} now={now} />)}
            <div className="home-heading">
              <h1 className="home-title">지금 할 일</h1>
              <span className="muted">{today}</span>
            </div>
            {pending && !snapshots.length && <p className="muted" role="status">불러오는 중…</p>}
            {!pending && !snapshots.length && (
              <div className="home-empty">
                <h2>첫 과목을 만들어 보세요</h2>
                <p className="muted">과목 → 강의노트로 뼈대 → 수업 기록으로 업그레이드 → 문제 풀이 순서로 진행돼요.</p>
                <Button variant="primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden />새 과목</Button>
              </div>
            )}
            <div className="qc-list">
              {snapshots.map((snap) => <QueueCard key={snap.subject.id} snap={snap} onOpen={onOpen} />)}
            </div>
          </>
        )}
        {view === 'manage' && <ManageView snapshots={snapshots} onOpen={onOpen} />}
        {view === 'stats' && <StatsView snapshots={snapshots} />}
      </main>

      {creating && <SubjectForm onClose={() => setCreating(false)} onCreated={(id) => onOpen({ subjectId: id, vault: true })} />}
    </div>
  );
}
