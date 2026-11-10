/**
 * 홈 — 1열 과목 고르기 · 2열 LIVE 배너 + 과목 카드 전부(고른 과목은 맨 위로 올라와 반짝인다) · 3열 🪄 마술봉 / 📊 통계.
 * 카드: 이름 [✏️] … [▶ 학습 시작] [🪄], 아래 수업·시험과 오른쪽 간단 통계(누르면 3열 자세히). 과목을 눌러도 학습으로 바로 넘어가지 않는다.
 */
import { useEffect, useState } from 'react';
import { Pencil, Play, Plus, Trash2 } from 'lucide-react';
import type { HomeScreenProps } from '../../app/contracts';
import { clockNow, localDate, findNode, buildTree, liveSlot, progressUnitId, quizBuckets, unappliedLectures } from '../../core';
import { useAllSnapshots, useData } from '../../data/DataProvider';
import { useQueryClient } from '@tanstack/react-query';
import type { SubjectSnapshot } from '../../types/schema';
import { Button, Modal, useToast } from '../../ui';
import { SubjectForm } from './SubjectForm';
import { DEMO_NAME, createDemoSubject } from './demo';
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
/** " 10/21 13:00–14:15" · " 10/21 시간 미정" · "" (날짜 없음) — 내 시간대로 */
function examWhen(e: SubjectSnapshot['exams'][number]) {
  if (!e.date) return '';
  const d = new Date(e.date);
  const p = (n: number) => String(n).padStart(2, '0');
  const hm = (x: Date) => `${p(x.getHours())}:${p(x.getMinutes())}`;
  const day = ` ${p(d.getMonth() + 1)}/${p(d.getDate())}`;
  if (e.timeTbd) return `${day} 시간 미정`;
  return `${day} ${hm(d)}${e.endDate ? `–${hm(new Date(e.endDate))}` : ''}`;
}

/** 같은 시간 수업은 요일을 묶어 "화·목 10:30–11:45" */
function scheduleText(schedule: SubjectSnapshot['subject']['schedule']) {
  const groups = new Map<string, string[]>();
  for (const x of schedule) groups.set(`${x.startTime}–${x.endTime}`, [...(groups.get(`${x.startTime}–${x.endTime}`) ?? []), DAYS[x.dayOfWeek]!]);
  return [...groups].map(([time, days]) => `${days.join('·')} ${time}`).join(', ');
}

type Side = { kind: 'magic' | 'stats'; subjectId: string } | null;

/** 과목 카드: 이름 [✏️] … [▶ 학습 시작] [🪄] / 수업·시험 + 오른쪽 간단 통계(누르면 3열 자세히) */
function SubjectCard({ snap, picked, flash, side, onSide, onOpen }: {
  snap: SubjectSnapshot; picked: boolean; flash: boolean; side: Side; onSide: (s: Side) => void; onOpen: HomeScreenProps['onOpen'];
}) {
  const [editing, setEditing] = useState(false);
  const subjectId = snap.subject.id;
  const b = quizBuckets(snap);
  const total = b.correct.length + b.wrong.length + b.unsolved.length;
  const waiting = snap.materials.filter((m) => !m.appliedAt).length + unappliedLectures(snap.lectures).length;
  const on = (kind: 'magic' | 'stats') => side?.kind === kind && side.subjectId === subjectId;
  const toggle = (kind: 'magic' | 'stats') => onSide(on(kind) ? null : { kind, subjectId });
  return (
    <section className={`mg-card ${picked ? 'picked' : ''} ${flash ? 'flash' : ''}`} aria-label={snap.subject.name}>
      <header className="mg-head">
        <h2>{snap.subject.name}</h2>
        <button className="mg-edit" onClick={() => setEditing(true)} aria-label="과목 정보 고치기" title="과목 정보 고치기"><Pencil size={15} aria-hidden /></button>
        <span className="mg-spacer" />
        <button className="icon-btn primary" onClick={() => onOpen({ subjectId, nodeId: progressUnitId(snap) })} aria-label="학습 시작" title="학습 시작"><Play size={16} aria-hidden /></button>
        <button className={`icon-btn ${on('magic') ? 'on' : ''}`} onClick={() => toggle('magic')} aria-pressed={on('magic')}
          aria-label="마술봉: 자료 넣고 목차·설명 채우기" title="🪄 ① 자료 보관함 ② 프롬프트 복사 ③ 답 붙여넣기">
          🪄{waiting > 0 && <span className="icon-badge">{waiting}</span>}
        </button>
      </header>
      <div className="mg-body">
        <dl className="mg-facts">
          <div><dt>수업</dt><dd>{scheduleText(snap.subject.schedule) || '없음'}</dd></div>
          <div><dt>시험</dt><dd>{snap.exams.map((e) => `${e.name}(${EXAM_TYPE_LABEL[e.examType]}${examWhen(e)})`).join(', ') || '없음'}</dd></div>
        </dl>
        <button className={`mg-stat ${on('stats') ? 'on' : ''}`} onClick={() => toggle('stats')} aria-pressed={on('stats')} title="학습 통계 자세히 보기">
          {total ? (
            <>
              <span className="mg-stat-line"><strong>{Math.round((b.correct.length / total) * 100)}%</strong> 정답{b.wrong.length > 0 && <em> · 오답 {b.wrong.length}</em>}</span>
              <span className="qc-bar" aria-hidden>
                {b.correct.length > 0 && <span className="ok" style={{ flexGrow: b.correct.length }} />}
                {b.wrong.length > 0 && <span className="warn" style={{ flexGrow: b.wrong.length }} />}
                {b.unsolved.length > 0 && <span className="none" style={{ flexGrow: b.unsolved.length }} />}
              </span>
            </>
          ) : <span className="mg-stat-line muted">📊 아직 푼 문제 없음</span>}
        </button>
      </div>
      {editing && <SubjectForm snap={snap} onClose={() => setEditing(false)} />}
    </section>
  );
}

export function HomeScreen({ onOpen, renderMagic }: HomeScreenProps) {
  const { snapshots, pending } = useAllSnapshots();
  const [creating, setCreating] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [flash, setFlash] = useState(0); // 고를 때마다 바뀌어 카드 반짝임을 다시 돌린다
  const [side, setSide] = useState<Side>(null);
  const [managing, setManaging] = useState(false);
  const [deleting, setDeleting] = useState<SubjectSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const port = useData();
  const client = useQueryClient();
  const toast = useToast();
  const now = useNow(30_000);

  async function makeDemo() {
    setBusy(true);
    try {
      const id = await createDemoSubject(port);
      await client.invalidateQueries();
      pick(id);
      toast('체험 과목을 만들었어요. ▶로 들어가 보세요.');
    } catch (e) {
      toast(e instanceof Error ? e.message : '체험 과목을 만들지 못했어요.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function removeSubject(snap: SubjectSnapshot) {
    setBusy(true);
    try {
      await port.deleteSubject(snap.subject.id);
      if (pickedId === snap.subject.id) setPickedId(null);
      if (side?.subjectId === snap.subject.id) setSide(null);
      await client.invalidateQueries();
      toast(`${snap.subject.name} 과목을 지웠어요.`);
      setDeleting(null);
    } catch {
      toast('과목을 지우지 못했어요. 다시 시도해 주세요.', 'error');
    } finally {
      setBusy(false);
    }
  }
  const live = snapshots.filter((x) => liveSlot(x.subject, now));
  // 고른 과목을 2열 맨 위로 올리고, 나머지는 원래 순서대로
  const ordered = pickedId ? [...snapshots].sort((a, b) => Number(b.subject.id === pickedId) - Number(a.subject.id === pickedId)) : snapshots;
  const sideSnap = side ? snapshots.find((x) => x.subject.id === side.subjectId) : undefined;
  const pick = (id: string) => {
    setPickedId(id);
    setFlash((n) => n + 1);
    document.querySelector('.home-main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="home">
      <header className="home-top">
        <span className="home-brand">WingWing</span>
      </header>

      <aside className="home-side" aria-label="내 과목">
        <div className="side-head">
          <h2 className="side-title">내 과목</h2>
          {snapshots.length > 0 && (managing
            ? <Button size="small" variant="primary" onClick={() => setManaging(false)}>완료</Button>
            : <button className="side-edit" onClick={() => setManaging(true)} aria-label="과목 고치기" title="과목 지우기"><Pencil size={14} aria-hidden /></button>)}
        </div>
        <ul className="side-list">
          {snapshots.map((x) => (
            <li key={x.subject.id}>
              <button className={pickedId === x.subject.id ? 'on' : ''} aria-current={pickedId === x.subject.id} onClick={() => pick(x.subject.id)}>
                <span className="side-name">{live.includes(x) && <span className="live-dot small" aria-label="수업 중" />}{x.subject.name}</span>
              </button>
              {managing && <button className="side-del" onClick={() => setDeleting(x)} aria-label={`${x.subject.name} 지우기`} title="과목 지우기"><Trash2 size={15} aria-hidden /></button>}
            </li>
          ))}
        </ul>
        <Button variant="ghost" className="side-add" onClick={() => setCreating(true)}><Plus size={16} aria-hidden />과목 추가</Button>
        {!snapshots.some((x) => x.subject.name === DEMO_NAME) && (
          <Button variant="ghost" className="side-demo" disabled={busy} onClick={() => void makeDemo()} title="모든 기능을 확인할 수 있게 예시 데이터를 채운 과목을 만들어요">
            {busy ? '체험 과목 만드는 중…' : '🧪 체험 과목 만들기'}
          </Button>
        )}
      </aside>

      <Modal open={!!deleting} title="과목을 지울까요?" onClose={() => !busy && setDeleting(null)}
        actions={<>
          <Button variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>취소</Button>
          <Button variant="danger" disabled={busy} onClick={() => deleting && void removeSubject(deleting)}>{busy ? '지우는 중…' : '영구히 지우기'}</Button>
        </>}>
        <p><strong>{deleting?.subject.name}</strong>의 목차·설명·포스트잇·문제·풀이 기록·자료 보관함이 모두 지워져요. 되돌릴 수 없어요.</p>
      </Modal>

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
        {ordered.map((x) => {
          const isPicked = x.subject.id === pickedId;
          // 고른 카드는 key에 flash를 섞어 다시 그려지게 해 반짝임을 처음부터 돌린다
          return <SubjectCard key={isPicked ? `${x.subject.id}:${flash}` : x.subject.id} snap={x} picked={isPicked} flash={isPicked && flash > 0}
            side={side} onSide={setSide} onOpen={onOpen} />;
        })}
      </main>

      {!(sideSnap && side) && <aside className="home-col3-empty" aria-hidden />}
      {sideSnap && side && (
        <aside className="home-col3 col-scroll" aria-label={side.kind === 'magic' ? '마술봉' : '학습 통계'}>
          {side.kind === 'magic'
            ? renderMagic(sideSnap.subject.id, () => setSide(null), (nodeId) => onOpen({ subjectId: sideSnap.subject.id, nodeId }))
            : <SubjectStats snap={sideSnap} onClose={() => setSide(null)} />}
        </aside>
      )}

      {creating && <SubjectForm onClose={() => setCreating(false)} onCreated={(id) => { pick(id); setSide({ kind: 'magic', subjectId: id }); }} />}
    </div>
  );
}
