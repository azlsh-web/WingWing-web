/**
 * 아트 우선 전리품 도감 모달.
 * - 가짜 동접/랭킹 탭을 제거하고, 획득한 개념 전리품 아트를 한눈에 보다가
 *   하나씩 누르면 시험 범위 핵심 설명이 펼쳐지는 깔끔한 도감으로 구성한다.
 */
import { useState } from 'react';
import { Lock, Sparkles, X } from 'lucide-react';
import { localDate } from '../../../../core';
import { CHAPTER_LESSONS, type RegionLesson } from './data/chapterLearning';
import { StudyRelations } from './LearningJournal';
import type { NodeStudy } from './learning';
import type { TopDownWorld } from './mapLayout';
import type { BossLoot } from './types';
import './BossBattle.css';

export interface InventoryItem {
  key: string;
  nodeId?: string;
  bossName: string;
  conceptTitle: string;
  imageUrl?: string;
  loot: BossLoot;
}

const RARITY_LABEL: Record<BossLoot['rarity'], string> = {
  common: '기본',
  rare: '핵심',
  epic: '심화',
  legendary: '종합',
};

function LootRouteRecall({ lesson, items }: { lesson: RegionLesson; items: readonly InventoryItem[] }) {
  const available = lesson.stages.flatMap((stage) => {
    const item = items.find((entry) => entry.nodeId === stage.nodeId);
    return item ? [{ stage, item }] : [];
  });
  const [index, setIndex] = useState(0);
  const [wrongId, setWrongId] = useState<string>();
  const current = available[index];
  if (available.length < 2) return null;

  return (
    <details className="learn-recall">
      <summary>전리품으로 구역 흐름 맞추기</summary>
      <div className="learn-recall-body">
        <p><strong>{lesson.question}</strong></p>
        <div aria-live="polite">
          {current ? <p>{current.stage.explanation}</p> : <p>흐름 완성 · {available.map(({ stage }) => stage.label).join(' · ')}</p>}
          {wrongId && <p>그 전리품이 설명하는 원리를 떠올리고 다시 골라 보자.</p>}
        </div>
        {current ? (
          <div className="learn-options" role="group" aria-label="설명에 해당하는 전리품">
            {[...available].reverse().map(({ item }) => (
              <button key={item.loot.id} type="button" aria-pressed={wrongId === item.loot.id} onClick={() => {
                if (item.loot.id === current.item.loot.id) { setWrongId(undefined); setIndex(index + 1); }
                else setWrongId(item.loot.id);
              }}>{item.loot.emoji} {item.loot.name}</button>
            ))}
          </div>
        ) : <button type="button" className="learn-text-button" onClick={() => setIndex(0)}>다시 맞추기</button>}
      </div>
    </details>
  );
}

export function InventoryModal({
  title,
  items,
  collectedIds,
  world,
  getStudy,
  lastLootReview,
  onReview,
  onEnterConcept,
  onClose,
}: {
  title: string;
  items: InventoryItem[];
  collectedIds: ReadonlySet<string>;
  world?: TopDownWorld;
  getStudy?: (nodeId: string) => NodeStudy | undefined;
  lastLootReview?: Readonly<Record<string, string>>;
  onReview?: (lootId: string) => void;
  onEnterConcept?: (nodeId: string) => void;
  onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((it) => it.loot.id === selectedId) ?? null;
  const gotCount = items.filter((it) => collectedIds.has(it.loot.id)).length;
  const chapterLesson = world && CHAPTER_LESSONS[world.chapterNumber];
  const study = selected?.nodeId ? getStudy?.(selected.nodeId) : undefined;
  const collected = items.filter((item) => collectedIds.has(item.loot.id));
  const today = localDate(new Date());
  const due = collected.filter((item) => lastLootReview?.[item.loot.id] !== today);
  const recallLesson = study?.region ?? Object.values(chapterLesson?.regions ?? {}).find(
    (lesson) => lesson.stages.filter((stage) => collected.some((item) => item.nodeId === stage.nodeId)).length > 1,
  );
  const openConcept = onEnterConcept && ((id: string) => { onClose(); onEnterConcept(id); });

  return (
    <div className="fb-inv-backdrop" role="dialog" aria-modal="true" aria-label="전리품 도감" onClick={onClose}>
      <div className="fb-inv-shell" onClick={(e) => e.stopPropagation()}>
        <header className="fb-inv-head">
          <div className="fb-inv-title-wrap">
            <Sparkles size={18} aria-hidden />
            <h3>{title} 전리품 도감</h3>
            <span className="fb-inv-count">{gotCount} / {items.length} 획득</span>
          </div>
          <button type="button" className="fb-close" onClick={onClose} aria-label="도감 닫기">
            <X size={18} aria-hidden />
          </button>
        </header>

        {onReview && due[0] && <button type="button" className="learn-text-button" onClick={() => setSelectedId(due[0]!.loot.id)}>
          복습할 전리품 {due.length}개
        </button>}

        {/* 아트 우선 그리드 */}
        <div className="fb-art-grid" role="list">
          {items.map((item) => {
            const unlocked = collectedIds.has(item.loot.id);
            const isSel = selected?.loot.id === item.loot.id;
            return (
              <button
                key={item.loot.id}
                type="button"
                className={`fb-art-tile${unlocked ? ' is-open' : ' is-locked'}${isSel ? ' is-selected' : ''}`}
                onClick={() => setSelectedId(isSel ? null : item.loot.id)}
                aria-pressed={isSel}
                title={unlocked ? item.loot.name : '아직 미획득 — 눌러서 확인'}
              >
                <span className="fb-art-visual" aria-hidden>
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt="" />
                  ) : (
                    <span>{item.loot.emoji}</span>
                  )}
                </span>
                <span className="fb-art-name">{unlocked ? item.loot.name : '???'}</span>
              </button>
            );
          })}
        </div>

        {recallLesson && <LootRouteRecall key={recallLesson.question} lesson={recallLesson} items={collected} />}

        {/* 선택한 전리품 상세 설명 */}
        <section className="fb-art-detail" aria-live="polite">
          {selected ? (
            collectedIds.has(selected.loot.id) ? (
              <div className="fb-art-detail-in">
                <div className="fb-art-detail-art" aria-hidden>
                  {selected.imageUrl ? <img src={selected.imageUrl} alt="" /> : <span>{selected.loot.emoji}</span>}
                </div>
                <div className="fb-art-detail-body">
                  <div className="fb-art-detail-top">
                    <strong>{selected.loot.name}</strong>
                    <span className={`fb-rarity-tag rarity-${selected.loot.rarity}`}>{RARITY_LABEL[selected.loot.rarity]}</span>
                    <span className="fb-art-detail-sub">{selected.conceptTitle}</span>
                  </div>
                  <details className="learn-recall" key={selected.loot.id}>
                    <summary>기억한 뒤 핵심 설명 펼치기</summary>
                    <div className="learn-recall-body">
                      <p>{selected.loot.summary}</p>
                      {study && <>
                        <p>{study.why}</p>
                        <StudyRelations relations={study.relations} onOpen={openConcept} />
                      </>}
                      {onReview && <button type="button" className="learn-text-button" disabled={lastLootReview?.[selected.loot.id] === today}
                        onClick={() => onReview(selected.loot.id)}>
                        {lastLootReview?.[selected.loot.id] === today ? '오늘 복습함' : '복습 완료'}
                      </button>}
                    </div>
                  </details>
                  {study?.region && <p>{study.region.question}</p>}
                  {!selected.nodeId && chapterLesson && <p>{chapterLesson.question}</p>}
                </div>
                {selected.nodeId && onEnterConcept && (
                  <button
                    type="button"
                    className="fb-inv-jump"
                    onClick={() => { onClose(); onEnterConcept(selected.nodeId!); }}
                  >
                    들어가기 →
                  </button>
                )}
              </div>
            ) : (
              <div className="fb-art-detail-locked">
                <Lock size={16} aria-hidden />
                <div>
                  <strong>{selected.conceptTitle}</strong>
                  <p>길목 몹과 OX 대결에서 승리하면 전리품과 핵심 설명이 열린다.</p>
                </div>
                {selected.nodeId && onEnterConcept && (
                  <button
                    type="button"
                    className="fb-inv-jump"
                    onClick={() => { onClose(); onEnterConcept(selected.nodeId!); }}
                  >
                    만나러 가기 →
                  </button>
                )}
              </div>
            )
          ) : (
            <p className="fb-art-detail-hint">아트를 누르면 해당 개념 전리품의 핵심 설명이 펼쳐진다.</p>
          )}
        </section>
      </div>
    </div>
  );
}
