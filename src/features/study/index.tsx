/**
 * 과목 화면 — 위쪽 탭 [📖 학습 | 📒 오답노트].
 * 학습: 1열 목차(숙련도 링, ✨ 방금 바뀐 단원) + 맨 아래 🪄 마술봉(① 파일 넣기 ② 프롬프트 복사 ③ 답 붙여넣기)
 *       2열 브릿지↔개념 Box · 3열 포스트잇 ↔ ⚔️ 문제 도전(고른 범위의 새 문제를 그 자리에서 만들어 바로 풀기)
 * 오답노트: 지금까지 만든 문제 전부를 틀린·안 푼·별표·전부로 다시 푼다.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { SubjectScreenProps } from '../../app/contracts';
import { ancestorsOf, buildTree, computeMastery, currentExam, findNode, quizBuckets, unappliedLectures, unitsInScope } from '../../core';
import { useAssetUrls, useSubjectSnapshot } from '../../data/DataProvider';
import type { Id, SubjectSnapshot } from '../../types/schema';
import { Button } from '../../ui';
import { Challenge } from './Challenge';
import { Postits } from './Postits';
import { QuizPanel } from './QuizPanel';
import { unitsWithContent } from './content';
import { Reading } from './Reading';
import { Toc } from './Toc';
import { MagicPanel } from './VaultModal';
import { useUploads } from './uploads';
import './study.css';

const EXAM_LABEL = { 'open-book': '오픈북', 'closed-book': '클로즈북', undecided: '방식 미정' } as const;

/** 3열: 포스트잇 / ⚔️ 도전(범위 고르고 만들기) / 방금 만든 문제 풀기 */
type Side = { kind: 'postit' } | { kind: 'magic' } | { kind: 'challenge'; scope: Id[]; visit: number } | { kind: 'solve'; ids: Id[]; visit: number };

/** 가장 최근 AI 반영으로 생기거나 바뀐 단원 — 목차에 ✨ 표시 */
function freshUnits(snap: SubjectSnapshot): Set<Id> {
  const revs = snap.blocks.filter((b) => b.kind !== 'postit').map((b) => ({ b, r: snap.revisions[b.id] })).filter((x) => x.r?.applyJobId);
  const latest = revs.reduce<{ job?: string; at: string }>((acc, x) => (x.r!.createdAt > acc.at ? { job: x.r!.applyJobId, at: x.r!.createdAt } : acc), { at: '' });
  return new Set(revs.filter((x) => x.r!.applyJobId === latest.job).map((x) => x.b.nodeId));
}

export function SubjectScreen({ target, onHome }: SubjectScreenProps) {
  const { data: snap, isError, refetch } = useSubjectSnapshot(target.subjectId);
  const urls = useAssetUrls(target.subjectId);
  // 마술봉 창을 닫아도 계속 도는 파일 처리 — 1열 아래에 진행 상황을 보여 준다
  const uploads = useUploads(target.subjectId).filter((j) => j.status === 'waiting' || j.status === 'reading' || j.status === 'saving');
  const [tab, setTab] = useState<'study' | 'notes'>(target.view ?? (target.quiz ? 'notes' : 'study'));
  const [selectedId, setSelectedId] = useState<Id | null>(target.nodeId ?? null);
  const [focusUnitId, setFocusUnitId] = useState<Id | null>(target.nodeId ?? null);
  const [activeUnitId, setActiveUnitId] = useState<Id | null>(target.nodeId ?? null);
  const [side, setSide] = useState<Side>(target.challenge ? { kind: 'challenge', scope: [], visit: 0 } : target.vault ? { kind: 'magic' } : { kind: 'postit' });
  const [layout, setLayout] = useState<'open' | 'closed' | null>(null);

  const tree = useMemo(() => (snap ? buildTree(snap.nodes) : []), [snap]);
  const mastery = useMemo(() => (snap ? computeMastery(tree, snap.quizzes, snap.attempts) : new Map()), [snap, tree]);
  const fresh = useMemo(() => (snap ? freshUnits(snap) : new Set<Id>()), [snap]);
  const onActiveUnit = useCallback((id: Id) => setActiveUnitId(id), []);
  // 2열 단원 오른쪽 [🟨]를 누르면 그 단원 포스트잇을 3열에 새로 쓰기 시작한다
  const [postitAsk, setPostitAsk] = useState<{ unitId: Id; n: number } | null>(null);
  const draftDirty = useRef(false);
  // 빈 초안은 사용자가 2열을 직접 스크롤하면 닫는다 (다른 단원을 읽는데 예전 단원 칸이 남지 않게)
  const dropEmptyDraft = useCallback(() => { if (!draftDirty.current) setPostitAsk(null); }, []);
  const addPostit = useCallback((id: Id) => {
    setActiveUnitId(id);
    setSide({ kind: 'postit' });
    setPostitAsk((p) => ({ unitId: id, n: (p?.n ?? 0) + 1 }));
  }, []);

  if (isError) return <div className="subject-msg">과목을 불러오지 못했어요. <Button size="small" onClick={() => void refetch()}>다시 시도</Button></div>;
  if (!snap) return <div className="subject-msg muted" role="status">불러오는 중…</div>;

  const selected = selectedId ? findNode(tree, selectedId) : null;
  // 단원을 고르면 그 단원이 속한 절을 펼쳐 읽고, 그 단원으로 스크롤한다
  const readScope = selected?.kind === 'unit' && selected.parentId ? findNode(tree, selected.parentId) : selected;
  const readUnits = unitsWithContent(unitsInScope(tree, readScope ? [readScope.id] : undefined), snap.blocks, snap.revisions);
  const openIds = new Set(selectedId ? [...ancestorsOf(snap.nodes, selectedId).map((n) => n.id), selectedId] : []);
  const waiting = unappliedLectures(snap.lectures).length + snap.materials.filter((m) => !m.appliedAt).length;
  const postitCount = new Map<Id, number>();
  snap.blocks.filter((b) => b.kind === 'postit').forEach((b) => postitCount.set(b.nodeId, (postitCount.get(b.nodeId) ?? 0) + 1));
  const activeUnit = (activeUnitId && findNode(tree, activeUnitId)) || readUnits[0]?.node || null;

  const exam = currentExam(snap.exams);
  const openBook = layout ? layout === 'open' : exam?.examType === 'open-book';
  const layoutNote = layout ? '직접 바꿈' : exam ? `${exam.name}(${EXAM_LABEL[exam.examType]}) 기준` : '시험 정보 없음 · 시험지';
  const wrongCount = quizBuckets(snap).wrong.length;

  function select(id: Id | null) {
    setSelectedId(id);
    setFocusUnitId(id);
    if (id) { const n = findNode(tree, id); if (n?.kind === 'unit') setActiveUnitId(id); }
  }
  const askUnit = postitAsk ? findNode(tree, postitAsk.unitId) : null;
  const postitUnit = askUnit ?? activeUnit;
  const asking = !!askUnit;
  const challenge = (scope?: Id[]) => setSide({ kind: 'challenge', scope: scope ?? (selectedId ? [selectedId] : activeUnit ? [activeUnit.id] : []), visit: Date.now() });

  const notesUnitIds = selected ? new Set(unitsInScope(tree, [selected.id]).map((u) => u.id)) : undefined;
  const solving = side.kind === 'solve';
  const mode = tab === 'notes' ? 'quiz-closed' : solving ? (openBook ? 'quiz-open' : 'quiz-closed') : side.kind === 'challenge' || side.kind === 'magic' ? 'quiz-open' : 'read';

  const sidePanel =
    side.kind === 'magic' ? (
      <MagicPanel snap={snap} onClose={() => setSide({ kind: 'postit' })} onGo={(id) => { setTab('study'); select(id); }} />
    ) : side.kind === 'challenge' ? (
      <Challenge key={side.visit} snap={snap} tree={tree} initialScope={side.scope} onClose={() => setSide({ kind: 'postit' })}
        onSolve={(ids) => setSide({ kind: 'solve', ids, visit: Date.now() })} />
    ) : side.kind === 'solve' ? (
      <QuizPanel key={side.visit} snap={snap} scopeTitle="방금 만든 문제" title="⚔️ 문제 도전" initialFilter="all" onlyIds={side.ids}
        openBook={openBook} layoutNote={layoutNote} onToggleLayout={() => setLayout(openBook ? 'closed' : 'open')}
        onClose={() => setSide({ kind: 'postit' })} onMore={() => challenge()} urls={urls} />
    ) : (
      <>
        <Postits key={`${postitUnit?.id ?? 'none'}:${asking ? postitAsk!.n : 0}`} snap={snap} unit={postitUnit} urls={urls}
          startDraft={asking} onDraftEnd={() => setPostitAsk(null)} onDraftDirty={(d) => { draftDirty.current = d; }} />
      </>
    );

  return (
    <div className="subject">
      <header className="subject-top">
        <button className="subject-back" onClick={onHome} aria-label="홈으로"><ArrowLeft size={18} aria-hidden /></button>
        <div className="lens" role="tablist" aria-label="보기">
          <button role="tab" aria-selected={tab === 'study'} onClick={() => setTab('study')}>📖 학습</button>
          <button role="tab" aria-selected={tab === 'notes'} onClick={() => setTab('notes')}>📒 오답노트{wrongCount > 0 && <span className="tab-badge">{wrongCount}</span>}</button>
        </div>
        <span className="subject-spacer" />
        <button className={`magic-btn ${side.kind === 'magic' ? 'on' : ''}`} onClick={() => { setTab('study'); setSide(side.kind === 'magic' ? { kind: 'postit' } : { kind: 'magic' }); }}
          aria-label="마술봉: 자료 넣고 목차·설명 채우기" title="마술봉: 자료 넣고 목차·설명 채우기">
          🪄{waiting > 0 && <span className="toc-badge">{waiting}</span>}
        </button>
        <button className={`magic-btn ${side.kind === 'challenge' || side.kind === 'solve' ? 'on' : ''}`} disabled={!tree.length}
          onClick={() => { setTab('study'); if (side.kind === 'challenge') setSide({ kind: 'postit' }); else challenge(); }}
          aria-label="문제 도전: 범위를 골라 새 문제 만들기" title={tree.length ? '⚔️ 문제 도전: 범위를 골라 새 문제 만들기' : '목차가 생기면 문제를 만들 수 있어요'}>
          ⚔️
        </button>
      </header>

      <div className={`subject-grid mode-${mode}`}>
        <aside className="col col-1 col-scroll">
          <Toc
            title={snap.subject.name}
            subjectId={snap.subject.id}
            tree={tree}
            mastery={mastery}
            fresh={fresh}
            selectedId={selectedId}
            openIds={openIds}
            onSelect={select}
            footer={
              <div className="toc-foot">
                {uploads.map((j) => (
                  <p key={j.id} className="toc-upload" role="status">
                    📥 {j.name} {j.status === 'reading' ? `글자 뽑는 중 ${j.page ?? 0}/${j.total ?? '?'}쪽` : j.status === 'saving' ? '저장 중…' : '대기 중'}
                    {j.status === 'reading' && j.total ? <progress max={j.total} value={j.page ?? 0} /> : null}
                  </p>
                ))}
              </div>
            }
          />
        </aside>

        {tab === 'notes' ? (
          <main className="col col-23 col-scroll">
            <QuizPanel key={`notes-${selectedId ?? 'all'}`} snap={snap} unitIds={notesUnitIds} scopeTitle={selected?.label ?? '과목 전체'}
              initialFilter={target.quiz ?? (quizBuckets(snap, notesUnitIds).wrong.length ? 'wrong' : 'auto')}
              openBook={false} layoutNote="1열에서 범위를 고르면 그 범위 문제만" onToggleLayout={() => setTab('study')}
              onClose={() => setTab('study')} onMore={() => { setTab('study'); challenge(); }} urls={urls} />
          </main>
        ) : (
          <>
            {/* 문제 패널은 오픈북·시험지 전환 때 다시 만들어지지 않게 늘 같은 자리(aside)에 두고, 시험지면 2열을 숨긴다 */}
            <main className="col col-2 col-scroll" hidden={mode === 'quiz-closed'} onWheel={postitAsk ? dropEmptyDraft : undefined} onTouchMove={postitAsk ? dropEmptyDraft : undefined}>
              {tree.length === 0 ? (
                <div className="read-empty">
                  <h2>아직 공부할 내용이 없어요</h2>
                  <p className="muted">오른쪽 위 🪄 마술봉에서 ① 교재·강의노트를 넣고 ② 프롬프트를 복사해 AI에 붙여넣고 ③ 답을 붙여넣으면 목차·설명·개념이 채워져요.</p>
                  <Button variant="primary" onClick={() => setSide({ kind: 'magic' })}>🪄 마술봉 열기</Button>
                </div>
              ) : (
                <Reading snap={snap} units={readUnits} title={readScope?.label ?? snap.subject.name} mastery={mastery} urls={urls}
                  activeUnitId={activeUnit?.id ?? null} focusUnitId={focusUnitId} postitCount={postitCount}
                  onActiveUnit={onActiveUnit} onAddPostit={addPostit} />
              )}
            </main>
            <aside className={`col col-scroll ${mode === 'quiz-closed' ? 'col-23' : 'col-3'}`}>{sidePanel}</aside>
          </>
        )}
      </div>

    </div>
  );
}

/** 홈 3열용 🪄 마술봉 — 과목 화면에 들어가지 않고 그 과목의 자료를 넣고 반영한다 */
export function SubjectMagic({ subjectId, onClose, onGo }: { subjectId: Id; onClose: () => void; onGo: (nodeId: Id) => void }) {
  const { data: snap } = useSubjectSnapshot(subjectId);
  if (!snap) return <p className="muted" role="status">불러오는 중…</p>;
  return <div className="col-3"><MagicPanel snap={snap} onClose={onClose} onGo={onGo} /></div>;
}
