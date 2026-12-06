import { describe, expect, it } from 'vitest';
import { chapterNode, type ChapterData } from '../chapter';
import { ch7 } from '../data/ch7';
import { ch8 } from '../data/ch8';
import { ch9 } from '../data/ch9';
import { ch12 } from '../data/ch12';
import { ch13 } from '../data/ch13';
import { canonicalNodeId, resolveChapterBossBattle, resolveNodeBattle } from './adapter';
import { CHAPTER_BATTLE_PACKS } from './data';
import { NODE_MAP_VISUALS } from './data/nodeProps';
import {
  buildTopDownWorld,
  FINAL_NODE_ID,
  findWalkPath,
  getNodeNeighbors,
  guideKindForChapter,
  isWalkable,
  type UnitInput,
} from './mapLayout';
import { buildDetailedStepExplanation, buildMobReminder, buildSignSummary } from './studyHelpers';
import { advanceAfterFeedback, createInitialBattleState, submitOxAnswer } from './useBattleEngine';
import type { BattleSessionConfig } from './types';

const ALL_CHAPTERS: { num: number; data: ChapterData; expectedNodes: number; expectedConcepts: number }[] = [
  { num: 7, data: ch7, expectedNodes: 21, expectedConcepts: 55 },
  { num: 8, data: ch8, expectedNodes: 20, expectedConcepts: 42 },
  { num: 9, data: ch9, expectedNodes: 36, expectedConcepts: 106 },
  { num: 12, data: ch12, expectedNodes: 21, expectedConcepts: 64 },
  { num: 13, data: ch13, expectedNodes: 16, expectedConcepts: 31 },
];

const BANNED_COPY_PATTERN =
  /크크|으악|크아악|꿀꿀|삐약|부글부글|빠바박|낚였|최상위 보스|소보스|강공격|약공격|\\mathrm|\\sim|\\text|\$/;

function chapterToUnitInputs(data: ChapterData): UnitInput[] {
  return data.sections.flatMap((s) =>
    s.units.map((u) => ({
      unitId: u.id,
      unitLabel: u.title,
      // 실제 앱(buildChapterUnit)과 동일하게 `${unitId}:${n.id}` 접두사 ID로 검증
      nodes: u.nodes.map((n) => ({ ...chapterNode(n, [], !!u.omittedInClass), id: `${u.id}:${n.id}` })),
    })),
  );
}

describe('전 챕터(7·8·9·12·13장) 순수 OX & 전리품 도감 무결성', () => {
  for (const { num, data, expectedNodes, expectedConcepts } of ALL_CHAPTERS) {
    it(`${num}장(${data.title})의 모든 ${expectedNodes}개 노드와 ${expectedConcepts}개 세부 개념이 OX·몹·전리품·비주얼에 100% 매핑된다`, () => {
      const pack = CHAPTER_BATTLE_PACKS[String(num)];
      expect(pack, `CHAPTER_BATTLE_PACKS[${num}] missing`).toBeDefined();
      const nodes = data.sections.flatMap((s) => s.units.flatMap((u) => u.nodes));
      expect(nodes.length).toBe(expectedNodes);

      const seenLootIds = new Set<string>();
      const seenQuestionIds = new Set<string>();
      const coveredConceptKeys = new Set<string>();
      let totalExpectedKeys = 0;

      for (const node of nodes) {
        const nodeId = node.id;
        const boss = pack!.nodeBosses[nodeId];
        const qs = pack!.nodeQuestions[nodeId];
        expect(boss, `missing boss for ${nodeId}`).toBeDefined();
        expect(boss!.name.length).toBeGreaterThan(0);
        expect(boss!.loot.name.length).toBeGreaterThan(0);
        expect(boss!.loot.summary.length).toBeGreaterThan(0);
        expect(BANNED_COPY_PATTERN.test(`${boss!.name} ${boss!.subtitle} ${boss!.introLine} ${boss!.defeatLine}`)).toBe(false);
        expect(seenLootIds.has(boss!.loot.id), `duplicate loot id ${boss!.loot.id}`).toBe(false);
        seenLootIds.add(boss!.loot.id);

        expect(NODE_MAP_VISUALS[nodeId], `missing map visual for ${nodeId}`).toBeDefined();

        expect(qs?.length, `missing OX for ${nodeId}`).toBeGreaterThanOrEqual(2);
        const hasTrue = qs!.some((q) => q.answer === true);
        const hasFalse = qs!.some((q) => q.answer === false);
        expect(hasTrue && hasFalse, `OX answer variety needed for ${nodeId}`).toBe(true);

        // 노드의 모든 세부 개념(conceptKeys)이 OX 문항으로 빠짐없이 출제되어야 함
        const nodeKeySet = new Set(qs!.map((q) => q.conceptKey).filter(Boolean));
        for (const ck of node.conceptKeys) {
          totalExpectedKeys += 1;
          expect(nodeKeySet.has(ck), `missing conceptKey ${ck} in OX for ${nodeId}`).toBe(true);
          coveredConceptKeys.add(`${nodeId}:${ck}`);
        }

        for (const q of qs!) {
          expect(q.attackType).toBe('normal');
          expect(q.prompt.trim().length).toBeGreaterThan(5);
          expect(q.explanation.trim().length).toBeGreaterThan(5);
          expect(q.bossTalk.tauntOnWrong.trim().length).toBeGreaterThan(2);
          expect(q.bossTalk.hintOnCenter.trim().length).toBeGreaterThan(2);
          expect(q.bossTalk.panicOnHit.trim().length).toBeGreaterThan(1);
          const allText = `${q.prompt} ${q.explanation} ${q.bossTalk.tauntOnWrong} ${q.bossTalk.hintOnCenter} ${q.bossTalk.panicOnHit}`;
          expect(BANNED_COPY_PATTERN.test(allText), `banned copy/LaTeX in ${q.id}`).toBe(false);
          expect(seenQuestionIds.has(q.id), `duplicate question id ${q.id}`).toBe(false);
          seenQuestionIds.add(q.id);
        }
      }

      expect(totalExpectedKeys).toBe(expectedConcepts);
      expect(coveredConceptKeys.size).toBe(expectedConcepts);

      // 챕터 종합 결전 검증
      expect(pack!.chapterBoss.questions.length).toBeGreaterThanOrEqual(8);
      expect(pack!.chapterBoss.questions.length).toBeLessThanOrEqual(10);
      expect(pack!.chapterBoss.loot.rarity).toBe('legendary');
      expect(
        BANNED_COPY_PATTERN.test(
          `${pack!.chapterBoss.name} ${pack!.chapterBoss.subtitle} ${pack!.chapterBoss.introLine} ${pack!.chapterBoss.defeatLine}`,
        ),
      ).toBe(false);
      expect(seenLootIds.has(pack!.chapterBoss.loot.id)).toBe(false);
      for (const q of pack!.chapterBoss.questions) {
        expect(q.attackType).toBe('normal');
        const allText = `${q.prompt} ${q.explanation} ${q.bossTalk.tauntOnWrong} ${q.bossTalk.hintOnCenter} ${q.bossTalk.panicOnHit}`;
        expect(BANNED_COPY_PATTERN.test(allText), `banned copy/LaTeX in ${q.id}`).toBe(false);
        expect(seenQuestionIds.has(q.id), `duplicate chapter boss qid ${q.id}`).toBe(false);
        seenQuestionIds.add(q.id);
      }
    });
  }
});

describe('전 챕터(7·8·9·12·13장) 유기적 비대칭 도식화 맵 생성 및 연결성', () => {
  for (const { num, data, expectedNodes } of ALL_CHAPTERS) {
    it(`${num}장 맵이 겹침 없이 연결되고 모든 개념·수집품이 보행 가능 영역 안에 놓인다`, () => {
      const units = chapterToUnitInputs(data);
      const world = buildTopDownWorld(num, data.title, units);

      expect(world.boards.length).toBe(expectedNodes);
      expect(world.regions.length).toBeGreaterThanOrEqual(2);
      expect(world.edges.length).toBeGreaterThanOrEqual(expectedNodes);
      expect(world.pickups.length).toBeGreaterThanOrEqual(expectedNodes * 2);

      // 스폰 지점·광장·게시판·몹 활동지·장별 가이드 NPC·유기적 도로 중심 보행 가능 여부
      expect(isWalkable(world, world.spawnX, world.spawnY)).toBe(true);
      expect(isWalkable(world, 0, 0)).toBe(false);
      expect(world.guides.length).toBeGreaterThanOrEqual(2);
      const expectedGuideKind = guideKindForChapter(num);
      for (const g of world.guides) {
        expect(g.guideKind).toBe(expectedGuideKind);
        expect(isWalkable(world, g.x, g.y), `guide ${g.id} must be walkable`).toBe(true);
      }
      // 클릭-투-워크 경로 탐색: 인접/원거리 개념 광장 간 유기적 도로 경로 생성 & 바다 밖 거부
      const firstBoard = world.boards[0]!;
      const thirdBoard = world.boards[2]!;
      const longPath = findWalkPath(world, world.spawnX, world.spawnY, thirdBoard.x, thirdBoard.y);
      expect(longPath.length).toBeGreaterThanOrEqual(1);
      for (const [wx, wy] of longPath) {
        expect(isWalkable(world, wx, wy), `walk path waypoint (${wx},${wy}) must be walkable`).toBe(true);
      }
      expect(findWalkPath(world, world.spawnX, world.spawnY, 0, 0)).toEqual([]);

      // 3단계 학습 흐름 헬퍼 검증: 풍부한 스텝 해설 + 몹 핵심 리마인드(게시판 보고 와 배제) + 게시판 요약
      const pack = CHAPTER_BATTLE_PACKS[String(num)];
      const detailed = buildDetailedStepExplanation(firstBoard, 0, Math.max(1, (firstBoard.node.items?.length ?? 1)));
      expect(detailed.detail.length).toBeGreaterThan(20);
      const reminder = buildMobReminder(firstBoard, pack?.nodeBosses[firstBoard.nodeId], false);
      expect(reminder.reminders.length).toBeGreaterThanOrEqual(1);
      expect(`${reminder.headline} ${reminder.inviteLine}`).not.toMatch(/게시판.*보고/);
      const signSum = buildSignSummary(firstBoard);
      expect(signSum.title.length).toBeGreaterThan(0);

      // 챕터 결전 제목에 '7장 · 7장' 중복이 생기지 않는지 검증
      const finalCfg = resolveChapterBossBattle(num, `${num}장 ${data.title}`, []);
      expect(finalCfg?.title).toBe(`${num}장 ${data.title}`);
      for (const e of world.edges) {
        expect(e.roadSamples.length).toBeGreaterThanOrEqual(10);
        const mid = e.roadSamples[Math.floor(e.roadSamples.length / 2)]!;
        expect(isWalkable(world, mid[0], mid[1]), `road midpoint on ${e.id} must be walkable`).toBe(true);
      }
      for (const b of world.boards) {
        expect(isWalkable(world, b.x, b.y), `${b.nodeId} center must be walkable`).toBe(true);
        expect(isWalkable(world, b.signX, b.signY), `${b.nodeId} sign must be walkable`).toBe(true);
        expect(isWalkable(world, b.mobHomeX, b.mobHomeY), `${b.nodeId} mob home must be walkable`).toBe(true);
        expect(Math.hypot(b.signX - b.mobHomeX, b.signY - b.mobHomeY)).toBeGreaterThanOrEqual(90);
        // 접두사 ID에서도 챕터 배틀 팩의 공식 OX와 몹이 정확히 매칭되는지 확인
        expect(b.nodeId).toBe(canonicalNodeId(b.rawNodeId));
        const cfg = resolveNodeBattle(b.node, num, []);
        expect(cfg, `resolveNodeBattle failed for prefixed ${b.rawNodeId}`).not.toBeNull();
        expect(cfg!.battleKey).toBe(`node:${b.nodeId}`);
      }
      for (const pk of world.pickups) {
        expect(isWalkable(world, pk.x, pk.y), `pickup ${pk.id} must be walkable`).toBe(true);
      }

      // 모든 통로에 한글 관계 라벨이 존재해야 함
      for (const e of world.edges) {
        expect(e.label.trim().length, `empty edge label on ${e.id}`).toBeGreaterThan(0);
      }

      // 개념 노드 간 최소 간격 보장 (서로 겹치지 않음)
      for (let i = 0; i < world.boards.length; i++) {
        for (let j = i + 1; j < world.boards.length; j++) {
          const a = world.boards[i]!;
          const b = world.boards[j]!;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          expect(d, `nodes ${a.nodeId} and ${b.nodeId} overlap (${Math.round(d)}px)`).toBeGreaterThanOrEqual(240);
        }
      }

      // 무방향 그래프 연결성: 첫 노드에서 모든 개념 노드와 최종 결전까지 연결
      const adj = new Map<string, string[]>();
      for (const e of world.edges) {
        adj.set(e.fromId, [...(adj.get(e.fromId) ?? []), e.toId]);
        adj.set(e.toId, [...(adj.get(e.toId) ?? []), e.fromId]);
      }
      const visited = new Set<string>();
      const queue = [world.boards[0]!.nodeId];
      visited.add(queue[0]!);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const nxt of adj.get(cur) ?? []) {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }
      for (const b of world.boards) {
        expect(visited.has(b.nodeId), `${b.nodeId} is disconnected in ch${num}`).toBe(true);
      }
      expect(visited.has(FINAL_NODE_ID), `final summit is disconnected in ch${num}`).toBe(true);

      // 큰 그림 이웃 조회 및 구역 배경 모티프 매핑 확인
      const ctx = getNodeNeighbors(world, world.boards[0]!.nodeId);
      expect(ctx.connectedEdgeIds.size).toBeGreaterThan(0);
      for (const b of world.boards) {
        expect(b.motif.length).toBeGreaterThan(0);
      }
    });
  }
});

describe('useBattleEngine 순수 고속 OX 상태 머신', () => {
  const sampleConfig: BattleSessionConfig = {
    battleKey: 'node:test',
    kind: 'sub-boss',
    title: '테스트 개념',
    bossName: '테스트 보스',
    bossSubtitle: '검증용',
    avatarEmoji: '👾',
    themeColor: '#60a5fa',
    introLine: '시작!',
    defeatLine: '격파!',
    loot: { id: 'loot-test', name: '테스트 전리품', emoji: '🏅', rarity: 'common', summary: '핵심 요약' },
    questions: [
      {
        id: 'ox-1',
        nodeId: 'test',
        attackType: 'normal',
        prompt: '참인 명제',
        answer: true,
        explanation: '참이다.',
        bossTalk: { tauntOnWrong: '틀렸네', hintOnCenter: '힌트다', panicOnHit: '윽!' },
      },
    ],
  };

  it('회피(0)·오답(-2)은 수동 넘김, 정답(+2)은 고속 자동 전환 후 승리한다', () => {
    let s = createInitialBattleState(sampleConfig);
    s = submitOxAnswer(s, 0);
    expect(s.feedback?.kind).toBe('dodge');
    expect(s.feedback?.fastAdvance).toBe(false);
    s = advanceAfterFeedback(s);

    s = submitOxAnswer(s, -2);
    expect(s.feedback?.kind).toBe('wrong-strong');
    expect(s.combo).toBe(0);
    s = advanceAfterFeedback(s);

    s = submitOxAnswer(s, 1);
    expect(s.feedback?.kind).toBe('hit-half');
    expect(s.feedback?.damage).toBe(50);
    expect(s.feedback?.willRequeue).toBe(true);
    expect(s.bossHp).toBe(50);
    s = advanceAfterFeedback(s);

    s = submitOxAnswer(s, 2);
    expect(s.feedback?.kind).toBe('hit-full');
    expect(s.feedback?.fastAdvance).toBe(true);
    expect(s.bossHp).toBe(0);
    s = advanceAfterFeedback(s);
    expect(s.stage).toBe('victory');
  });
});
