import { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Compass, Lightbulb, Route } from 'lucide-react';
import study7 from './assets/study-ch7.webp';
import study8 from './assets/study-ch8.webp';
import study9 from './assets/study-ch9.webp';
import study12 from './assets/study-ch12.webp';
import study13 from './assets/study-ch13.webp';
import { CHAPTER_LESSONS, type ConnectionCheck, type RegionLesson } from './data/chapterLearning';
import { LearningCase } from './LearningCase';
import type { NodeStudy, StudyRelation } from './learning';
import type { TopDownWorld } from './mapLayout';
import './LearningJournal.css';

const STUDY_ART: Partial<Record<number, string>> = { 7: study7, 8: study8, 9: study9, 12: study12, 13: study13 };

export function StudyRelations({
  relations,
  onOpen,
}: {
  relations: readonly StudyRelation[];
  onOpen?: (nodeId: string) => void;
}) {
  if (!relations.length) return null;
  return (
    <ul className="learn-relations" aria-label="연결된 개념">
      {relations.map((relation) => {
        const Direction = relation.incoming ? ArrowLeft : ArrowRight;
        const description = <><span className="learn-relation-kind">{relation.kind} · {relation.label}</span><strong>{relation.title}</strong></>;
        return (
          <li key={`${relation.incoming}-${relation.nodeId}-${relation.label}`}>
            {onOpen ? (
              <button type="button" onClick={() => onOpen(relation.nodeId)}>
                <Direction size={15} aria-hidden /><span>{description}</span>
              </button>
            ) : (
              <span className="learn-relation-static"><Direction size={15} aria-hidden /><span>{description}</span></span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function RegionDiagram({
  lesson,
  currentNodeId,
  onOpen,
}: {
  lesson: RegionLesson;
  currentNodeId?: string;
  onOpen?: (nodeId: string) => void;
}) {
  const [selectedId, setSelectedId] = useState(currentNodeId);
  const selected = lesson.stages.find((stage) => stage.nodeId === selectedId) ?? lesson.stages[0];
  return (
    <div className="learn-diagram">
      <h4>{lesson.question}</h4>
      <p>{lesson.connection}</p>
      <ol aria-label="구역의 핵심 관계" className="learn-diagram-stages">
        {lesson.stages.map((stage) => (
          <li key={stage.nodeId}>
            <button type="button" aria-pressed={stage === selected} onClick={() => setSelectedId(stage.nodeId)}>
              {stage.label}
            </button>
          </li>
        ))}
      </ol>
      {selected && (
        <div className="learn-diagram-explanation" aria-live="polite">
          <p>{selected.explanation}</p>
          {onOpen && selected.nodeId !== currentNodeId && (
            <button type="button" className="learn-text-button" onClick={() => onOpen(selected.nodeId)}>
              <BookOpen size={15} aria-hidden /> 게시판 열기 <ArrowRight size={15} aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function NodeLearningPanel({ study, nodeId, chapterNumber, onOpen }: {
  study: NodeStudy;
  nodeId: string;
  chapterNumber: number;
  onOpen: (id: string) => void;
}) {
  const lesson = CHAPTER_LESSONS[chapterNumber];
  return (
    <section className="learn-panel learn-node" aria-label="개념의 원리와 연결">
      <h3><Lightbulb size={18} aria-hidden /> 왜 그럴까?</h3>
      <p>{study.why}</p>
      {lesson?.caseNodeId === nodeId && <LearningCase chapterNumber={chapterNumber} />}
      {study.region && (
        <details>
          <summary>구역의 흐름 보기</summary>
          <RegionDiagram lesson={study.region} currentNodeId={nodeId} onOpen={onOpen} />
        </details>
      )}
      <StudyRelations relations={study.relations} onOpen={onOpen} />
    </section>
  );
}

export function ChapterLearningJournal({ world, initialRegion, onOpen }: { world: TopDownWorld; initialRegion?: string; onOpen: (id: string) => void }) {
  const lesson = CHAPTER_LESSONS[world.chapterNumber];
  const [regionId, setRegionId] = useState(initialRegion);
  if (!lesson) return null;
  const regions = world.regions.filter((region) => lesson.regions[region.id]);
  const selected = regions.find((region) => region.id === regionId) ?? regions[0];
  const art = STUDY_ART[world.chapterNumber];

  return (
    <section className="learn-panel learn-journal" aria-label="이 장의 큰 질문">
      <div className="learn-journal-hero">
        {art && <img src={art} alt={lesson.alt} loading="lazy" width={960} height={640} />}
        <div>
          <h4><Compass size={18} aria-hidden /> {lesson.question}</h4>
          <p>{lesson.example}</p>
        </div>
      </div>
      <LearningCase chapterNumber={world.chapterNumber} />
      {selected && (
        <>
          <div className="learn-region-tabs" role="group" aria-label="장 안의 학습 구역">
            {regions.map((region) => <button key={region.id} type="button" aria-pressed={region === selected} onClick={() => setRegionId(region.id)}>{region.title}</button>)}
          </div>
          <RegionDiagram key={selected.id} lesson={lesson.regions[selected.id]!} onOpen={onOpen} />
        </>
      )}
    </section>
  );
}

export function ConnectionRound({ checks, getStudy, onComplete }: {
  checks: readonly ConnectionCheck[];
  getStudy?: (nodeId: string) => NodeStudy | undefined;
  onComplete?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number>();
  const [showHint, setShowHint] = useState(false);
  const check = checks[index];
  if (!check) return null;
  const correct = choice === check.answer;
  const last = index === checks.length - 1;
  const review = (showHint || choice !== undefined) && getStudy
    ? check.nodeIds.flatMap((id) => { const study = getStudy(id); return study ? [study] : []; })
    : [];

  return (
    <section className="learn-panel learn-check" aria-label="개념 연결 문제">
      <header><h3><Route size={18} aria-hidden /> 연결해서 풀기</h3><span>{index + 1} / {checks.length}</span></header>
      <p><strong>{check.prompt}</strong></p>
      <div className="learn-options" role="group" aria-label="답 고르기">
        {check.options.map((option, optionIndex) => (
          <button key={option} type="button" aria-pressed={choice === optionIndex} aria-disabled={correct} onClick={() => { if (!correct) setChoice(optionIndex); }}>
            {choice === optionIndex && (correct ? '정답 · ' : '다시 생각 · ')}{option}
          </button>
        ))}
      </div>
      <div className="learn-check-feedback" aria-live="polite">
        {correct ? <p>{check.explanation}</p> : (choice !== undefined || showHint) && <p>{check.hint}</p>}
      </div>
      {review.length > 0 && <details className="learn-hint" key={index}>
        <summary>관련 게시판의 원리 펼치기</summary>
        {review.map((study) => <p key={study.title}><strong>{study.title}</strong> · {study.why}</p>)}
      </details>}
      <div className="learn-check-actions">
        {!correct && choice === undefined && !showHint && <button type="button" className="learn-text-button" onClick={() => setShowHint(true)}><Lightbulb size={15} aria-hidden /> 힌트</button>}
        {correct && (
          <button type="button" className="fb-primary-btn" onClick={() => {
            if (last && onComplete) { onComplete(); return; }
            setChoice(undefined);
            setShowHint(false);
            setIndex(last ? 0 : index + 1);
          }}>
            {last ? (onComplete ? '전리품 받기' : '처음부터 다시 풀기') : '다음 연결 문제'} <ArrowRight size={15} aria-hidden />
          </button>
        )}
      </div>
    </section>
  );
}
