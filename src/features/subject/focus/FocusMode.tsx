/**
 * 🎮 탐험 게임 — 과목 글에서 장마다 맵을 만들어 띄운다. 개념 · 문제집 화면과 따로 움직인다(index.tsx는 켜고 끄기만).
 * 옛 마인드맵 집중모드는 2026-12-09에 없앴다: 🎮 = 탐험 맵.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { currentExam } from '../../../core';
import type { Id, PetVoice, SubjectSnapshot } from '../../../types/schema';
import { Loading } from '../../../ui';
import { GAME_SOURCE, gameChapters } from './game';
import { useGameSource } from './useGameSource';
import { IrisCurtain } from './IrisCurtain';
import { useIrisTransition } from './useIrisTransition';
import { MapleFocusMap } from './battle/MapleFocusMap';
import type { ReviewConcept } from './battle/adapter';
import { chapterLoot } from './battle/loot';
import { loadMemoryBook } from './battle/memoryStorage';
import { loadBattleProgress, loadLastPlayedChapter, resetAdventureProgress, saveBattleClear, saveGuideCompleted, saveLastPlayedChapter, saveNodeStudied } from './battle/storage';

export default function FocusMode({ snap, reading, voice, chapterHint, onExit, onReady }: {
  snap: SubjectSnapshot;
  reading?: Pick<SubjectSnapshot, 'nodes' | 'revisions'>;
  /** 게시판에서 읽을 펫쌤 설명의 쌤 */
  voice: PetVoice;
  /** 처음 열 장 번호 (지금 읽던 단원의 장). 마지막으로 놀던 장이 있으면 그쪽이 먼저 */
  chapterHint: number | null;
  onExit: () => void;
  /** 맵 첫 페인트 준비 완료 — 진입 아이리스를 이때 연다 */
  onReady?: () => void;
}) {
  const { source, urls } = useGameSource(snap);
  const { nodes, blocks, revisions, quizzes, exams } = source ?? {};
  const exam = exams ? currentExam(exams) : undefined;
  const scope = exam?.scopeNodeIds;
  // 시험 시각: 가까울수록 복습 간격을 줄인다 (날짜가 없으면 기본 간격)
  const examTime = exam?.date ? Date.parse(exam.date) : NaN;
  const examAt = Number.isNaN(examTime) ? undefined : examTime;
  const { nodes: readingNodes, revisions: readingRevisions } = (source?.subject.id === snap.subject.id ? reading : undefined) ?? {};
  const chapters = useMemo(() => nodes && blocks && revisions && quizzes
    ? gameChapters({ nodes, blocks, revisions, quizzes }, voice, scope, readingNodes && readingRevisions
      ? { nodes: readingNodes, revisions: readingRevisions } : undefined)
    : [], [nodes, blocks, revisions, quizzes, voice, scope, readingNodes, readingRevisions]);
  const [chapterId, setChapterId] = useState<Id | null>(null);
  const current = chapters.find((c) => c.id === chapterId)
    ?? chapters.find((c) => c.number === loadLastPlayedChapter())
    ?? chapters.find((c) => c.number === chapterHint)
    ?? chapters[0];
  const [progress, setProgress] = useState(() => loadBattleProgress());
  // 개념별 기억 단계 (간격 복습). 전투가 끝날 때마다 저장소에서 다시 읽는다
  const [memory, setMemory] = useState(() => loadMemoryBook());
  const refreshMemory = useCallback(() => setMemory(loadMemoryBook()), []);
  const [mapVersion, setMapVersion] = useState(0);
  const firstChapterId = chapters[0]?.id;
  const resetProgress = useCallback(() => {
    if (!resetAdventureProgress()) return false;
    setProgress(loadBattleProgress());
    setMemory(loadMemoryBook());
    setChapterId(firstChapterId ?? null);
    setMapVersion((version) => version + 1);
    return true;
  }, [firstChapterId]);

  // 읽을 장이 없으면(글이 없는 과목) 기다리지 않고 바로 연다
  useEffect(() => {
    if (source && !current) onReady?.();
  }, [source, current, onReady]);
  useEffect(() => {
    if (current) saveLastPlayedChapter(current.number);
  }, [current]);

  const { phase, origin, runTransition } = useIrisTransition();
  const readyRef = useRef<(() => void) | null>(null);
  useEffect(() => () => { readyRef.current?.(); readyRef.current = null; }, []);
  const handleReady = useCallback(() => {
    readyRef.current?.();
    readyRef.current = null;
    onReady?.();
  }, [onReady]);
  // 장 바꾸기: 아이리스를 닫고, 새 맵이 준비되면 연다
  const switchChapter = useCallback((id: Id) => {
    if (id === current?.id) return;
    let ready: Promise<void> | undefined;
    runTransition(() => {
      readyRef.current?.();
      ready = new Promise<void>((resolve) => { readyRef.current = resolve; });
      setChapterId(id);
    }, { ignoreWhileBusy: true, waitForReady: () => ready ?? Promise.resolve() });
  }, [current?.id, runTransition]);

  const switchList = useMemo(() => chapters.map((c) => ({ id: c.id, chapterNumber: c.number, title: c.title })), [chapters]);
  const lootChapters = useMemo(() => chapters.map(chapterLoot).filter((chapter) => chapter.items.length), [chapters]);
  // 복습 원정 후보: 시험 범위 모든 장에서 OX가 있는 개념 (장을 넘나들며 섞어 묻는다)
  const reviewPool = useMemo<ReviewConcept[]>(() => chapters.flatMap((chapter) => chapter.units.flatMap((unit) => unit.nodes
    .filter((node) => !node.out)
    .map((node) => ({ node, quizzes: chapter.quizzes.get(node.id) ?? [], chapterNumber: chapter.number }))
    .filter((concept) => concept.quizzes.length > 0 || Boolean(concept.node.game?.ox.length)))), [chapters]);
  const guideCompleted = useCallback((unitId: string) => setProgress(saveGuideCompleted(unitId)), []);
  const studied = useCallback((nodeId: string) => setProgress(saveNodeStudied(nodeId)), []);
  const victory = useCallback((battleKey: string, maxCombo: number, extraClearedKey?: string) => {
    setProgress(saveBattleClear(battleKey, maxCombo, extraClearedKey));
  }, []);

  if (!source) return <Loading what="탐험 맵" className="mm-fullscreen" />;
  if (!current) return (
    <section className="mm-fullscreen mm-empty" role="dialog" aria-modal="true" aria-label="탐험 맵">
      <p>이 과목에는 아직 탐험 맵으로 만들 장이 없어요.</p>
      <button type="button" className="fb-primary-btn" onClick={onExit}>돌아가기</button>
    </section>
  );
  return (
    <>
      <MapleFocusMap
        key={mapVersion}
        chapterNumber={current.number}
        chapterTitle={current.title}
        units={current.units}
        chapterGame={current.game}
        urls={urls}
        materials={source.materials}
        assets={source.assets}
        quizMap={current.quizzes}
        recordStudy={Boolean(current.game) && source.subject.name.trim() === GAME_SOURCE}
        progress={progress}
        lootChapters={lootChapters}
        memory={memory}
        reviewPool={reviewPool}
        examAt={examAt}
        onMemoryChange={refreshMemory}
        chapters={switchList}
        onSwitchChapter={switchChapter}
        onStudyNode={studied}
        onGuideCompleted={guideCompleted}
        onVictory={victory}
        onResetProgress={resetProgress}
        onReady={handleReady}
        onClose={onExit}
      />
      <IrisCurtain phase={phase} origin={origin} zIndex={130} />
    </>
  );
}
