/**
 * 아트 우선 전리품 도감 모달.
 * - 가짜 동접/랭킹 탭을 제거하고, 획득한 개념 전리품 아트를 한눈에 보다가
 *   하나씩 누르면 시험 범위 핵심 설명이 펼쳐지는 깔끔한 도감으로 구성한다.
 */
import { useState } from 'react';
import { Lock, Sparkles, X } from 'lucide-react';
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

export function InventoryModal({
  title,
  items,
  collectedIds,
  onEnterConcept,
  onClose,
}: {
  title: string;
  items: InventoryItem[];
  collectedIds: ReadonlySet<string>;
  onEnterConcept?: (nodeId: string) => void;
  onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((it) => it.loot.id === selectedId) ?? null;
  const gotCount = items.filter((it) => collectedIds.has(it.loot.id)).length;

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
                  <p>{selected.loot.summary}</p>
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
                  <p>맵에서 만나 이야기를 듣고 OX 대결에서 승리하면 전리품과 핵심 정리가 열립니다.</p>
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
            <p className="fb-art-detail-hint">아트를 누르면 해당 개념 전리품의 시험 범위 핵심 설명이 펼쳐집니다.</p>
          )}
        </section>
      </div>
    </div>
  );
}
