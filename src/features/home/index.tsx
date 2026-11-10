/**
 * 홈 — 1열 과목 고르기 · 2열 LIVE 배너 + 고른 과목 카드 · 3열 🪄 마술봉 / 📊 통계.
 * 카드 오른쪽 위: [과목 정보 고치기] [🪄] [📊] [▶ 학습 시작]. 과목을 눌러도 학습으로 바로 넘어가지 않는다.
 */
import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { HomeScreenProps } from '../../app/contracts';
import { clockNow, localDate, currentExam, findNode, buildTree, liveSlot, progressUnitId, quizBuckets, unappliedLectures } from '../../core';
import { useAllSnapshots } from '../../data/DataProvider';
import type { SubjectSnapshot } from '../../types/schema';
import { Button, Chip } from '../../ui';
import { SubjectForm } from './SubjectForm';
import { DAYS, EXAM_TYPE_LABEL } from './labels';
import { SubjectStats } from './Stats';
import './home.css';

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

/** 2열: 고른 과목 한 장 — 정보·보관함 상태·바로가기, 오른쪽 위 [과목 정보 고치기] [🪄] [▶ 학습 시작] */
type Side = 'magic' | 'stats' | null;

function SubjectCard({ snap, side, onSide, onOpen }: { snap: SubjectSnapshot; side: Side; onSide: (s: Side) => void; onOpen: HomeScreenProps['onOpen'] }) {
  const [editing, setEditing] = useState(false);
  const b = quizBuckets(snap);
  const total = b.correct.length + b.wrong.length + b.unsolved.length;
  const units = snap.nodes.filter((n) => n.kind === 'unit').length;
  const waitMats = snap.materials.filter((m) => !m.appliedAt).length;
  const waitLecs = unappliedLectures(snap.lectures).length;
  const exam = currentExam(snap.exams);
  const label = progressLabel(snap);
  const subjectId = snap.subject.id;
  return (
    <section className="mg-card">
      <header className="mg-head">
        <h2>{snap.subject.name}</h2>
        <Button size="small" onClick={() => setEditing(true)}>과목 정보 고치기</Button>
        <button className={`icon-btn ${side === 'magic' ? 'on' : ''}`} onClick={() => onSide(side === 'magic' ? null : 'magic')} aria-pressed={side === 'magic'}
          aria-label="마술봉: 자료 넣고 목차·설명 채우기" title="🪄 ① 자료 보관함 ② 프롬프트 복사 ③ 답 붙여넣기">
          🪄{waitMats + waitLecs > 0 && <span className="icon-badge">{waitMats + waitLecs}</span>}
        </button>
        <button className={`icon-btn ${side === 'stats' ? 'on' : ''}`} onClick={() => onSide(side === 'stats' ? null : 'stats')} aria-pressed={side === 'stats'}
          aria-label="학습 통계" title="📊 이 과목의 학습 통계">📊</button>
        <Button size="small" variant="primary" onClick={() => onOpen({ subjectId, nodeId: progressUnitId(snap) })}>▶ 학습 시작</Button>
      </header>
      <dl className="mg-facts">
        <div><dt>시간표</dt><dd>{snap.subject.schedule.map((x) => `${DAYS[x.dayOfWeek]} ${x.startTime}–${x.endTime}`).join(', ') || '없음'}</dd></div>
        <div><dt>시험</dt><dd>{snap.exams.map((e) => `${e.name}(${EXAM_TYPE_LABEL[e.examType]}${e.date ? ` ${e.date.slice(5, 10).replace('-', '/')}` : ''})`).join(', ') || '없음'}{exam && snap.exams.length > 1 && <span className="muted"> · 다가오는 {exam.name}</span>}</dd></div>
        <div><dt>자료 보관함</dt><dd>
          {snap.materials.length ? snap.materials.map((m) => `${m.name} (${m.pageCount}쪽)`).join(', ') : '없음'}
          {snap.lectures.length > 0 && <> · 수업 기록 {snap.lectures.length}개</>}
          {waitMats + waitLecs > 0 && <> <Chip tone="accent">🪄 반영 대기 {waitMats + waitLecs}</Chip></>}
        </dd></div>
        <div><dt>목차</dt><dd>{units ? <>단원 {units}개{label && <> · 진도 {label}</>}</> : '아직 없어요 — 🪄에서 자료를 넣고 채워요'}</dd></div>
        <div><dt>문제</dt><dd>
          {total ? <>{total}개 · 정답 {Math.round((b.correct.length / total) * 100)}%</> : '아직 없어요 — 학습 화면 ⚔️ 문제 도전에서 만들어요'}
          {b.wrong.length > 0 && <> <button className="rep-link" onClick={() => onOpen({ subjectId, view: 'notes', quiz: 'wrong' })}>❗ 오답 {b.wrong.length}개 풀기</button></>}
        </dd></div>
      </dl>
      {total > 0 && (
        <div className="qc-bar" role="img" aria-label={`정답 ${b.correct.length}, 오답 ${b.wrong.length}, 미풀이 ${b.unsolved.length}`}>
          {b.correct.length > 0 && <span className="ok" style={{ flexGrow: b.correct.length }} />}
          {b.wrong.length > 0 && <span className="warn" style={{ flexGrow: b.wrong.length }} />}
          {b.unsolved.length > 0 && <span className="none" style={{ flexGrow: b.unsolved.length }} />}
        </div>
      )}
      {editing && <SubjectForm snap={snap} onClose={() => setEditing(false)} />}
    </section>
  );
}

export function HomeScreen({ onOpen, renderMagic }: HomeScreenProps) {
  const { snapshots, pending } = useAllSnapshots();
  const [creating, setCreating] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [side, setSide] = useState<Side>(null);
  const now = useNow(30_000);
  const live = snapshots.filter((x) => liveSlot(x.subject, now));
  const picked = snapshots.find((x) => x.subject.id === pickedId) ?? snapshots[0];
  const subjectId = picked?.subject.id;

  return (
    <div className={`home ${side && picked ? 'with-side' : ''}`}>
      <header className="home-top">
        <span className="home-brand">WingWing</span>
      </header>

      <aside className="home-side" aria-label="내 과목">
        <h2 className="side-title">내 과목</h2>
        <ul className="side-list">
          {snapshots.map((x) => (
            <li key={x.subject.id}>
              <button className={subjectId === x.subject.id ? 'on' : ''} aria-current={subjectId === x.subject.id} onClick={() => setPickedId(x.subject.id)}>
                <span className="side-name">{live.includes(x) && <span className="live-dot small" aria-label="수업 중" />}{x.subject.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <Button variant="ghost" className="side-add" onClick={() => setCreating(true)}><Plus size={16} aria-hidden />새 과목</Button>
      </aside>

      <main className="home-main">
        {live.map((x) => <LiveBanner key={x.subject.id} snap={x} onOpen={onOpen} now={now} />)}
        {pending && !snapshots.length && <p className="muted" role="status">불러오는 중…</p>}
        {!pending && !snapshots.length && (
          <div className="home-empty">
            <h2>첫 과목을 만들어 보세요</h2>
            <p className="muted">과목을 만들고 🪄에서 교재·강의노트를 넣으면 목차와 설명이 채워져요.</p>
            <Button variant="primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden />새 과목</Button>
          </div>
        )}
        {picked && <SubjectCard key={picked.subject.id} snap={picked} side={side} onSide={setSide} onOpen={onOpen} />}
      </main>

      {picked && side && (
        <aside className="home-col3 col-scroll" aria-label={side === 'magic' ? '마술봉' : '학습 통계'}>
          {side === 'magic'
            ? renderMagic(picked.subject.id, () => setSide(null), (nodeId) => onOpen({ subjectId: picked.subject.id, nodeId }))
            : <SubjectStats snap={picked} onClose={() => setSide(null)} />}
        </aside>
      )}

      {creating && <SubjectForm onClose={() => setCreating(false)} onCreated={(id) => { setPickedId(id); setSide('magic'); }} />}
    </div>
  );
}
