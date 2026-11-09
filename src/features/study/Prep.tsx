/**
 * 🛠️ 자료 준비 모드.
 * 2열 보드: 날짜별 수업 기록(라이브 메모·전사본) → 업그레이드 / 문제 없는 단원 → 문제 만들기.
 * 3열: 넣은 원본 자료와 최근 AI 반영(되돌리기).
 */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AIRoundTrip } from '../ai-roundtrip';
import { clockNow, localDate, unappliedLectures, unitsInScope } from '../../core';
import { queryKeys, useData, useRefreshSubject } from '../../data/DataProvider';
import type { Id, LectureSession, QuizFormat, SubjectSnapshot, TreeNode } from '../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../types/schema';
import { Button, Chip, useToast } from '../../ui';

type BoardProps = {
  snap: SubjectSnapshot;
  tree: TreeNode[];
  scopeId: Id | null;
  scopeTitle: string;
  lectureDate?: string;
  skeleton: React.ReactNode; // 뼈대가 없을 때 가운데 큰 버튼
};

export function PrepBoard({ snap, tree, scopeId, scopeTitle, lectureDate, skeleton }: BoardProps) {
  const hasTree = snap.nodes.some((n) => n.kind === 'unit');
  if (!hasTree) {
    return (
      <div className="prep-hero">
        <span className="prep-step">1단계</span>
        <h1>강의노트로 뼈대부터 만들어요</h1>
        <p className="muted">PDF를 고르면 프롬프트가 복사돼요. 내 AI에 <strong>PDF + 프롬프트</strong>를 넣고, 받은 답을 붙여넣으면 목차·설명·개념 Box가 생겨요.</p>
        {skeleton}
      </div>
    );
  }
  return (
    <div className="prep">
      <p className="prep-scope">범위 <strong>{scopeTitle}</strong> <span className="muted">— 1열 목차에서 바꿔요</span></p>
      <Lectures snap={snap} scopeId={scopeId} scopeTitle={scopeTitle} lectureDate={lectureDate} />
      <QuizMaker snap={snap} tree={tree} scopeId={scopeId} scopeTitle={scopeTitle} />
    </div>
  );
}

function Lectures({ snap, scopeId, scopeTitle, lectureDate }: { snap: SubjectSnapshot; scopeId: Id | null; scopeTitle: string; lectureDate?: string }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const [openId, setOpenId] = useState<Id | null>(() => snap.lectures.find((l) => l.date === lectureDate)?.id ?? null);
  const created = useRef(false);
  const today = localDate(clockNow());
  const sorted = [...snap.lectures].sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));

  async function add(date: string) {
    const lec = await port.saveLectureSession({ subjectId: snap.subject.id, date, liveScratchpad: '', transcriptText: '' });
    await refresh(snap.subject.id);
    setOpenId(lec.id);
  }

  // 홈의 "라이브 메모"로 왔는데 그날 기록이 없으면 하나 만든다
  useEffect(() => {
    if (!lectureDate || created.current || snap.lectures.some((l) => l.date === lectureDate)) return;
    created.current = true;
    void add(lectureDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어올 때 한 번만
  }, []);

  const pending = unappliedLectures(snap.lectures).length;
  return (
    <section className="prep-sec">
      <header className="prep-sec-head">
        <h2>🎙 날짜별 수업 기록</h2>
        {pending > 0 && <Chip tone="warn">미반영 {pending}</Chip>}
        <Button size="small" onClick={() => void add(today)}>+ 오늘 기록</Button>
      </header>
      <p className="prep-help muted">수업 중엔 라이브 메모를 막 적고, 끝나면 녹음 전사본을 붙여넣으세요. 그다음 업그레이드하면 범위 단원의 설명·개념이 새 버전이 돼요(포스트잇·내 수정은 그대로).</p>
      {sorted.length === 0 && <p className="muted">아직 수업 기록이 없어요.</p>}
      <ul className="lec-list">
        {sorted.map((lec) => (
          <LectureItem key={lec.id} lec={lec} open={openId === lec.id} onToggle={() => setOpenId(openId === lec.id ? null : lec.id)} scopeId={scopeId} scopeTitle={scopeTitle} />
        ))}
      </ul>
    </section>
  );
}

function LectureItem({ lec, open, onToggle, scopeId, scopeTitle }: { lec: LectureSession; open: boolean; onToggle: () => void; scopeId: Id | null; scopeTitle: string }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [memo, setMemo] = useState(lec.liveScratchpad);
  const [transcript, setTranscript] = useState(lec.transcriptText);
  const [saving, setSaving] = useState(false);
  const dirty = memo !== lec.liveScratchpad || transcript !== lec.transcriptText;
  const empty = !lec.liveScratchpad.trim() && !lec.transcriptText.trim();

  async function save() {
    if (!dirty || saving) return;
    setSaving(true);
    try { await port.saveLectureSession({ id: lec.id, subjectId: lec.subjectId, date: lec.date, liveScratchpad: memo, transcriptText: transcript }); await refresh(lec.subjectId); }
    catch { toast('기록을 저장하지 못했어요.', 'error'); }
    finally { setSaving(false); }
  }

  const status = lec.appliedAt ? <Chip tone="ok">반영됨</Chip> : empty ? <Chip>비어 있음</Chip> : <Chip tone="warn">미반영</Chip>;
  return (
    <li className={`lec ${open ? 'open' : ''}`}>
      <button className="lec-head" aria-expanded={open} onClick={onToggle}>
        <span className="lec-date">{lec.date.slice(5).replace('-', '/')}</span>
        {status}
        <span className="lec-preview muted">{(lec.liveScratchpad || lec.transcriptText).replace(/\s+/g, ' ').slice(0, 60) || '메모·전사본을 넣어 주세요'}</span>
      </button>
      {open && (
        <div className="lec-body">
          <div className="lec-fields">
            <label className="ui-field">라이브 메모<textarea className="ui-input" rows={5} value={memo} placeholder="목차 신경 쓰지 말고 막 적기" onChange={(e) => setMemo(e.target.value)} onBlur={() => void save()} /></label>
            <label className="ui-field">녹음 전사본<textarea className="ui-input" rows={5} value={transcript} placeholder="클로바노트 등에서 복사해 붙여넣기" onChange={(e) => setTranscript(e.target.value)} onBlur={() => void save()} /></label>
          </div>
          <div className="lec-actions">
            {dirty && <Button size="small" onClick={() => void save()} disabled={saving}>{saving ? '저장 중…' : '저장'}</Button>}
            <AIRoundTrip
              input={{ subjectId: lec.subjectId, action: 'UPGRADE_FROM_LECTURE', lectureSessionId: lec.id, scopeNodeIds: scopeId ? [scopeId] : undefined }}
              label={`⤴ ${scopeTitle} 업그레이드`}
              hint={dirty ? '먼저 저장해 주세요' : lec.appliedAt ? '한 번 더 반영할 수도 있어요' : undefined}
              disabled={dirty || (!lec.liveScratchpad.trim() && !lec.transcriptText.trim())}
              variant={lec.appliedAt ? 'default' : 'primary'}
            />
          </div>
        </div>
      )}
    </li>
  );
}

function QuizMaker({ snap, tree, scopeId, scopeTitle }: { snap: SubjectSnapshot; tree: TreeNode[]; scopeId: Id | null; scopeTitle: string }) {
  const [format, setFormat] = useState<QuizFormat>('mc5');
  const units = unitsInScope(tree, scopeId ? [scopeId] : undefined);
  const covered = new Set(snap.quizzes.filter((q) => !q.retired).flatMap((q) => [q.nodeId, ...q.coveredNodeIds]));
  const empty = units.filter((u) => !covered.has(u.id));
  const unapplied = unappliedLectures(snap.lectures).length;
  const scopeNodeIds = scopeId ? [scopeId] : undefined;

  return (
    <section className="prep-sec">
      <header className="prep-sec-head">
        <h2>🧩 문제 만들기</h2>
        {empty.length > 0 && <Chip tone="warn">문제 없는 단원 {empty.length}</Chip>}
      </header>
      {unapplied > 0 && <p className="prep-warn">미반영 수업 기록이 {unapplied}개 있어요. 먼저 업그레이드하면 그 내용까지 문제에 들어가요. 그냥 만들어도 돼요.</p>}
      {empty.length > 0 ? (
        <ul className="prep-units">{empty.map((u) => <li key={u.id}>{u.label}</li>)}</ul>
      ) : <p className="muted prep-help">이 범위의 단원은 모두 문제가 있어요. 새 문제를 더 만들 수 있어요(겹치는 문제는 빼고 만들어요).</p>}
      <div className="prep-format" role="radiogroup" aria-label="문제 형식">
        {(Object.keys(QUIZ_FORMAT_LABEL) as QuizFormat[]).map((f) => (
          <button key={f} role="radio" aria-checked={format === f} onClick={() => setFormat(f)}>{QUIZ_FORMAT_LABEL[f]}</button>
        ))}
      </div>
      <div className="prep-actions">
        {empty.length > 0 && (
          <AIRoundTrip input={{ subjectId: snap.subject.id, action: 'APPEND_QUIZZES', scopeNodeIds, quizFormat: format, quizMode: 'empty-only' }} label={`🧩 빈 단원 ${empty.length}개에 ${QUIZ_FORMAT_LABEL[format]} 만들기`} variant="primary" />
        )}
        <AIRoundTrip input={{ subjectId: snap.subject.id, action: 'APPEND_QUIZZES', scopeNodeIds, quizFormat: format, quizMode: 'all' }} label={`➕ ${scopeTitle}에 새 문제 더 만들기`} variant={empty.length ? 'default' : 'primary'} />
      </div>
    </section>
  );
}

const ACTION_LABEL = { UPSERT_SKELETON: '뼈대', UPGRADE_FROM_LECTURE: '수업 반영', APPEND_QUIZZES: '문제' };

export function PrepSide({ snap }: { snap: SubjectSnapshot }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const { data: jobs = [] } = useQuery({ queryKey: queryKeys.jobs(snap.subject.id), queryFn: () => port.listApplyJobs(snap.subject.id) });
  const [busy, setBusy] = useState<Id | null>(null);

  async function undo(id: Id) {
    setBusy(id);
    try { await port.undoApplyJob(id); await refresh(snap.subject.id); toast('되돌렸어요.'); }
    catch { toast('되돌리지 못했어요.', 'error'); }
    finally { setBusy(null); }
  }

  return (
    <div className="side">
      <section>
        <h3 className="side-h">📄 넣은 원본 자료</h3>
        {snap.materials.length === 0 ? <p className="muted side-p">아직 없어요. 1열 아래 버튼으로 추가해요.</p> : (
          <ul className="side-ul">{snap.materials.map((m) => <li key={m.id}><span>{m.name}</span><em>{m.pageCount}쪽 · {m.createdAt.slice(5, 10).replace('-', '/')}</em></li>)}</ul>
        )}
      </section>
      <section>
        <h3 className="side-h">↺ 최근 AI 반영</h3>
        {jobs.length === 0 ? <p className="muted side-p">아직 없어요.</p> : (
          <ul className="side-ul">
            {jobs.slice(0, 8).map((j) => (
              <li key={j.id} className={j.undoneAt ? 'undone' : ''}>
                <span>{ACTION_LABEL[j.action]} · {new Date(j.appliedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                <em>단원 {j.createdIds.nodes.length} · 버전 {j.createdIds.revisions.length} · 문제 {j.createdIds.quizzes.length}</em>
                {j.undoneAt ? <em>되돌림</em> : <Button size="small" variant="ghost" disabled={busy === j.id} onClick={() => void undo(j.id)}>되돌리기</Button>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
