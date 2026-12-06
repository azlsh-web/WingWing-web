/**
 * 아트 우선 전리품 · 개념 도감 — 먼저 깔끔한 전리품 아트가 한눈에 펼쳐지고,
 * 원하는 아트를 누르면 하나씩 시험 범위 내 핵심 설명이 열립니다.
 */
import { useState } from 'react';
import { Lock, Sparkles, Trophy, X } from 'lucide-react';
import type { FieldPickup } from './mapLayout';
import type { LeaderboardEntry } from './social';
import type { BossLoot } from './types';

const RARITY_LABEL: Record<BossLoot['rarity'], string> = {
  common: '일반',
  rare: '희귀',
  epic: '영웅',
  legendary: '전설',
};

interface GalleryEntry {
  id: string;
  kind: 'loot' | 'concept';
  nodeId?: string;
  name: string;
  emoji: string;
  imageUrl?: string;
  subtitle: string;
  description: string;
  trap?: string;
  rarity?: BossLoot['rarity'];
  unlocked: boolean;
}

export function InventoryModal({
  title,
  items,
  collectedIds,
  fieldPickups,
  collectedFieldIds,
  leaderboard,
  onJumpNode,
  onClose,
}: {
  title: string;
  items: { key: string; nodeId?: string; bossName: string; imageUrl?: string; loot: BossLoot }[];
  collectedIds: ReadonlySet<string>;
  fieldPickups?: FieldPickup[];
  collectedFieldIds?: ReadonlySet<string>;
  leaderboard?: LeaderboardEntry[];
  onJumpNode?: (nodeId: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'loots' | 'concepts' | 'rank'>('loots');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const gotFieldSet = collectedFieldIds ?? new Set<string>();
  const lootEntries: GalleryEntry[] = items.map((it) => ({
    id: `loot:${it.loot.id}`,
    kind: 'loot',
    nodeId: it.nodeId,
    name: it.loot.name,
    emoji: it.loot.emoji,
    imageUrl: it.imageUrl,
    subtitle: it.bossName,
    description: it.loot.summary,
    rarity: it.loot.rarity,
    unlocked: collectedIds.has(it.loot.id),
  }));

  const conceptEntries: GalleryEntry[] = (fieldPickups ?? []).map((pk) => ({
    id: `concept:${pk.id}`,
    kind: 'concept',
    nodeId: pk.nodeId,
    name: pk.name,
    emoji: pk.emoji,
    subtitle: pk.nodeTitle,
    description: pk.hint,
    trap: pk.trap,
    unlocked: gotFieldSet.has(pk.id),
  }));

  const activeList = tab === 'loots' ? lootEntries : conceptEntries;
  const selected = activeList.find((e) => e.id === selectedId) ?? null;
  const gotLootCount = lootEntries.filter((e) => e.unlocked).length;
  const gotConceptCount = conceptEntries.filter((e) => e.unlocked).length;

  return (
    <div className="fb-inv-backdrop" role="dialog" aria-modal="true" aria-label="전리품 도감" onClick={onClose}>
      <div className="fb-inv-shell" onClick={(e) => e.stopPropagation()}>
        <header className="fb-inv-head">
          <div className="fb-inv-title-wrap">
            <Sparkles size={18} aria-hidden />
            <h3>{title} 도감</h3>
            <span className="fb-inv-count">전리품 {gotLootCount}/{lootEntries.length} · 개념 {gotConceptCount}/{conceptEntries.length}</span>
          </div>
          <button type="button" className="fb-close" onClick={onClose} aria-label="도감 닫기">
            <X size={18} aria-hidden />
          </button>
        </header>

        <div className="fb-inv-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'loots'}
            className={`fb-inv-tab${tab === 'loots' ? ' is-on' : ''}`}
            onClick={() => { setTab('loots'); setSelectedId(null); }}
          >
            🏅 전리품 ({gotLootCount}/{lootEntries.length})
          </button>
          {conceptEntries.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'concepts'}
              className={`fb-inv-tab${tab === 'concepts' ? ' is-on' : ''}`}
              onClick={() => { setTab('concepts'); setSelectedId(null); }}
            >
              ✨ 개념 요소 ({gotConceptCount}/{conceptEntries.length})
            </button>
          )}
          {leaderboard && leaderboard.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'rank'}
              className={`fb-inv-tab${tab === 'rank' ? ' is-on' : ''}`}
              onClick={() => { setTab('rank'); setSelectedId(null); }}
            >
              <Trophy size={13} aria-hidden /> 랭킹
            </button>
          )}
        </div>

        {tab !== 'rank' && (
          <>
            {/* 아트 우선 갤러리: 아이콘·아트가 먼저 깔끔하게 보이고, 누르면 아래에 설명이 열림 */}
            <div className="fb-art-grid" role="list">
              {activeList.map((entry) => {
                const isSel = selected?.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className={`fb-art-tile${entry.unlocked ? ' is-open' : ' is-locked'}${isSel ? ' is-selected' : ''}${entry.rarity ? ` rarity-${entry.rarity}` : ''}`}
                    onClick={() => setSelectedId(isSel ? null : entry.id)}
                    aria-pressed={isSel}
                    title={entry.unlocked ? entry.name : '아직 미획득 — 눌러서 획득 조건 보기'}
                  >
                    <span className="fb-art-visual" aria-hidden>
                      {entry.imageUrl ? (
                        <img src={entry.imageUrl} alt="" />
                      ) : (
                        <span>{entry.emoji}</span>
                      )}
                    </span>
                    <span className="fb-art-name">{entry.unlocked ? entry.name : '???'}</span>
                  </button>
                );
              })}
            </div>

            {/* 선택한 전리품/개념 요소 상세 설명 패널 */}
            <section className="fb-art-detail" aria-live="polite">
              {selected ? (
                selected.unlocked ? (
                  <div className="fb-art-detail-in">
                    <div className="fb-art-detail-art" aria-hidden>
                      {selected.imageUrl ? <img src={selected.imageUrl} alt="" /> : <span>{selected.emoji}</span>}
                    </div>
                    <div className="fb-art-detail-body">
                      <div className="fb-art-detail-top">
                        <strong>{selected.name}</strong>
                        {selected.rarity && (
                          <span className={`fb-rarity-tag rarity-${selected.rarity}`}>{RARITY_LABEL[selected.rarity]}</span>
                        )}
                        <span className="fb-art-detail-sub">{selected.subtitle}</span>
                      </div>
                      <p>{selected.description}</p>
                      {selected.trap && <p className="fb-inv-trap">⚠ {selected.trap}</p>}
                    </div>
                  </div>
                ) : (
                  <div className="fb-art-detail-locked">
                    <Lock size={16} aria-hidden />
                    <div>
                      <strong>아직 획득하지 않은 {selected.kind === 'loot' ? '전리품' : '개념 요소'}</strong>
                      <p>
                        {selected.kind === 'loot'
                          ? `‘${selected.subtitle}’ OX 대결에서 승리하면 전리품과 핵심 설명이 열립니다.`
                          : `‘${selected.subtitle}’ 공부를 마친 뒤 맵에서 획득하면 시험 범위 설명이 열립니다.`}
                      </p>
                    </div>
                    {selected.nodeId && onJumpNode && (
                      <button
                        type="button"
                        className="fb-inv-jump"
                        onClick={() => { onJumpNode(selected.nodeId!); onClose(); }}
                      >
                        위치로 이동 →
                      </button>
                    )}
                  </div>
                )
              ) : (
                <p className="fb-art-detail-hint">위 아트를 누르면 시험 범위 핵심 설명이 하나씩 펼쳐집니다.</p>
              )}
            </section>
          </>
        )}

        {tab === 'rank' && leaderboard && (
          <div className="fb-rank-list">
            {leaderboard.map((entry, i) => (
              <div key={entry.id} className={`fb-rank-row${entry.isMe ? ' is-me' : ''}`}>
                <span className="fb-rank-pos">{i + 1}</span>
                <span className="fb-rank-av" aria-hidden>{entry.avatar}</span>
                <div className="fb-rank-info">
                  <strong>{entry.name} {entry.isMe && <small>(나)</small>}</strong>
                  <span>수집 {entry.collectedCount}/{entry.totalCollectibles} · 최고 ⚡{entry.maxCombo} 콤보</span>
                </div>
                <strong className="fb-rank-xp">{entry.xp.toLocaleString()} XP</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
