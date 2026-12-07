import { describe, expect, it } from 'vitest';
import { chapterNode, type ChapterData } from '../chapter';
import { stepCount } from '../build';
import { IRIS_CLOSE_MS, IRIS_HOLD_MS, IRIS_OPEN_MS, IRIS_READY_TIMEOUT_MS } from '../useIrisTransition';
import { ch7 } from '../data/ch7';
import { ch8 } from '../data/ch8';
import { ch9 } from '../data/ch9';
import { ch12 } from '../data/ch12';
import { ch13 } from '../data/ch13';
import { canonicalNodeId, countDistinctConcepts, resolveChapterBossBattle, resolveMobBattle, resolveNodeBattle } from './adapter';
import { CHAPTER_BATTLE_PACKS } from './data';
import { CHAPTER_LESSONS } from './data/chapterLearning';
import { NODE_MAP_VISUALS } from './data/nodeProps';
import { REGION_CHECKS } from './data/regionChecks';
import { getLearningTarget, getNodeStudy } from './learning';
import {
  clampMapZoom,
  computeMapZoomBounds,
  MAP_ZOOM_DESKTOP,
  MAP_ZOOM_MOBILE,
  relativeZoomPercent,
  wheelDeltaToZoomFactor,
  zoomCameraAroundPoint,
} from './mapCamera';
import {
  buildTopDownWorld,
  FINAL_NODE_ID,
  findWalkPath,
  getNodeNeighbors,
  guideKindForChapter,
  isWalkable,
  type UnitInput,
} from './mapLayout';
import { getRecentQuestionIds, pickRotatedRound, resetQuestionHistory } from './questionPicker';
import {
  clearPlayerPositions,
  loadLastPlayedChapter,
  loadPlayerPosition,
  saveLastPlayedChapter,
  savePlayerPosition,
} from './storage';
import { buildDetailedStepExplanation, buildMobReminder, buildSignSummary, getConceptStepMetas } from './studyHelpers';
import { LANE_ZONES, MAX_POS_X, MIN_POS_X, laneCenter, posToZone } from './oxLanes';
import { SEGMENT_HP, SOFT_HIT_DAMAGE, advanceAfterFeedback, buildVictoryReviewItems, createInitialBattleState, segmentHps, submitOxAnswer } from './useBattleEngine';
import type { BattleQuestion, BattleSessionConfig } from './types';

const ALL_CHAPTERS: { num: number; data: ChapterData; expectedNodes: number; expectedConcepts: number }[] = [
  { num: 7, data: ch7, expectedNodes: 21, expectedConcepts: 55 },
  { num: 8, data: ch8, expectedNodes: 20, expectedConcepts: 42 },
  { num: 9, data: ch9, expectedNodes: 36, expectedConcepts: 106 },
  { num: 12, data: ch12, expectedNodes: 21, expectedConcepts: 64 },
  { num: 13, data: ch13, expectedNodes: 16, expectedConcepts: 31 },
];

const BANNED_COPY_PATTERN =
  /크크|으악|크아악|꿀꿀|삐약|부글부글|빠바박|낚였|최상위 보스|소보스|강공격|약공격|\\mathrm|\\sim|\\text|\$/;

/** 존댓말 종결어미 탐지 (대사는 반말, 개념 설명은 ~하다 체 통일 검증용) */
const POLITE_ENDING_PATTERN =
  /(해요|세요|예요|이에요|아요|어요|죠|습니다|합니다|입니다|습니까|까요|네요|래요|볼게요|가요|봐요|돼요|있어요|없어요|했어요|됐어요|봤어요|줘요|나요)[.!?…'"”’)\s]*$/;

/** 개념 설명(~하다 체) 종결 검증: 평서형 '~다'로 마무리되어야 함 */
const HADA_ENDING_PATTERN = /다[.!?'"”’)\s]*$/;

function chapterToUnitInputs(data: ChapterData): UnitInput[] {
  return data.sections.flatMap((s) =>
    s.units.map((u) => ({
      unitId: u.id,
      unitLabel: u.title,
      nodes: u.nodes.map((n) => ({ ...chapterNode(n, [], !!u.omittedInClass), id: `${u.id}:${n.id}` })),
    })),
  );
}

describe('탐험 맵의 순차 학습과 개념 연결', () => {
  it.each(ALL_CHAPTERS)('$num장의 게시판·구역·전리품·힌트가 실제 개념에 연결된다', ({ num, data, expectedNodes }) => {
    const world = buildTopDownWorld(num, data.title, chapterToUnitInputs(data));
    const lesson = CHAPTER_LESSONS[num]!;
    const pack = CHAPTER_BATTLE_PACKS[String(num)]!;
    expect(world.boards).toHaveLength(expectedNodes);
    expect(getNodeStudy(world, lesson.caseNodeId)?.why).toBeTruthy();
    expect(Object.keys(lesson.regions).sort()).toEqual(world.regions.map((region) => region.id).sort());

    for (const board of world.boards) {
      const study = getNodeStudy(world, board.nodeId);
      expect(study?.why, board.nodeId).toBeTruthy();
      expect(study?.region, board.regionId).toBe(lesson.regions[board.regionId]);
      expect(pack.nodeBosses[board.nodeId]?.loot.id).toBeTruthy();
    }

    for (const [regionId, region] of Object.entries(lesson.regions)) {
      const anchor = region.stages.at(-1)!;
      const check = REGION_CHECKS[anchor.nodeId];
      expect(region.stages.length).toBeGreaterThan(1);
      for (const stage of region.stages) {
        expect(world.boards.find((board) => board.nodeId === stage.nodeId)?.regionId, stage.nodeId).toBe(regionId);
      }
      expect(check?.nodeIds).toContain(anchor.nodeId);
      expect(check?.hint).toBeTruthy();
      for (const id of check?.nodeIds ?? []) expect(getNodeStudy(world, id)?.why, id).toBeTruthy();
    }

    for (const check of lesson.checks) {
      expect(check.options[check.answer]).toBeTruthy();
      expect(check.nodeIds.length).toBeGreaterThan(1);
      for (const id of check.nodeIds) expect(getNodeStudy(world, id)?.why, id).toBeTruthy();
    }
  });

  it('읽기와 이해 확인을 마쳐야 다음 게시판을 추천하고, 길목 격파는 독립적으로 기록한다', () => {
    const world = buildTopDownWorld(7, ch7.title, chapterToUnitInputs(ch7));
    const [first, second] = world.boards.filter((board) => !board.node.out);
    const studied = new Set<string>();
    const cleared = new Set([`mob:${first!.nodeId}:0`]);
    const main = () => getLearningTarget(world, studied, cleared, () => true);
    expect(main()).toEqual({ nodeId: first!.nodeId, mode: 'read' });
    studied.add(first!.nodeId);
    expect(main()).toEqual({ nodeId: first!.nodeId, mode: 'practice' });
    cleared.add(`node:${first!.nodeId}`);
    expect(main()).toEqual({ nodeId: second!.nodeId, mode: 'read' });
    const ids = world.boards.filter((board) => !board.node.out).map((board) => board.nodeId);
    expect(getLearningTarget(world, new Set(ids), new Set(ids.map((id) => `node:${id}`)), () => true))
      .toEqual({ nodeId: FINAL_NODE_ID, mode: 'boss' });
  });
});

describe('전 챕터(7·8·9·12·13장) 다문항 OX 풀 · 길목 복수 몹 · 말투 통일 무결성', () => {
  for (const { num, data, expectedNodes, expectedConcepts } of ALL_CHAPTERS) {
    it(`${num}장(${data.title})의 모든 ${expectedNodes}개 노드와 ${expectedConcepts}개 세부 개념이 다문항(O/X 각 2+)·길목 몹·말투 규칙을 충족한다`, () => {
      const pack = CHAPTER_BATTLE_PACKS[String(num)];
      expect(pack, `CHAPTER_BATTLE_PACKS[${num}] missing`).toBeDefined();
      const nodes = data.sections.flatMap((s) =>
        s.units.flatMap((u) => u.nodes.map((n) => ({ raw: n, built: chapterNode(n, [], !!u.omittedInClass) }))),
      );
      expect(nodes.length).toBe(expectedNodes);

      const seenLootIds = new Set<string>();
      const seenQuestionIds = new Set<string>();
      const seenMobIds = new Set<string>();
      const coveredConceptKeys = new Set<string>();
      let totalExpectedKeys = 0;
      let totalMobs = 0;

      for (const { raw: node, built } of nodes) {
        const nodeId = node.id;
        const boss = pack!.nodeBosses[nodeId];
        const qs = pack!.nodeQuestions[nodeId];
        expect(boss, `missing boss for ${nodeId}`).toBeDefined();
        expect(boss!.name.length).toBeGreaterThan(0);
        expect(boss!.loot.name.length).toBeGreaterThan(0);
        expect(boss!.loot.summary.length).toBeGreaterThan(8);

        // 대사는 반말(존댓말 금지), 전리품 설명은 요약체 금지 + ~하다 체
        expect(POLITE_ENDING_PATTERN.test(boss!.introLine), `polite introLine in ${nodeId}: ${boss!.introLine}`).toBe(false);
        expect(POLITE_ENDING_PATTERN.test(boss!.defeatLine), `polite defeatLine in ${nodeId}: ${boss!.defeatLine}`).toBe(false);
        expect(POLITE_ENDING_PATTERN.test(boss!.loot.summary), `polite loot.summary in ${nodeId}: ${boss!.loot.summary}`).toBe(false);
        expect(HADA_ENDING_PATTERN.test(boss!.loot.summary.trim()), `loot.summary must end in ~다 in ${nodeId}: ${boss!.loot.summary}`).toBe(true);
        expect(boss!.loot.summary.includes(' = '), `telegraphic summary '=' in ${nodeId}: ${boss!.loot.summary}`).toBe(false);

        expect(BANNED_COPY_PATTERN.test(`${boss!.name} ${boss!.subtitle} ${boss!.introLine} ${boss!.defeatLine} ${boss!.loot.summary}`)).toBe(false);
        expect(seenLootIds.has(boss!.loot.id), `duplicate loot id ${boss!.loot.id}`).toBe(false);
        seenLootIds.add(boss!.loot.id);

        // 단계별 개념 설명(stepNotes): 개념 스텝 수와 일치하며 모두 ~하다 체
        const expectedSteps = stepCount(built);
        expect(boss!.stepNotes?.length, `stepNotes length mismatch for ${nodeId}`).toBe(expectedSteps);
        for (const [sIdx, note] of (boss!.stepNotes ?? []).entries()) {
          expect(note.trim().length, `empty stepNote ${nodeId}[${sIdx}]`).toBeGreaterThan(8);
          expect(POLITE_ENDING_PATTERN.test(note), `polite stepNote ${nodeId}[${sIdx}]: ${note}`).toBe(false);
          expect(HADA_ENDING_PATTERN.test(note.trim()), `stepNote must end in ~다 ${nodeId}[${sIdx}]: ${note}`).toBe(true);
          expect(BANNED_COPY_PATTERN.test(note), `banned copy in stepNote ${nodeId}[${sIdx}]`).toBe(false);
        }

        // 개념별 길목 몹 정의: 고유 ID + 반말 대사 + 세부 개념 커버
        expect(boss!.mobs?.length, `missing mobs for ${nodeId}`).toBeGreaterThanOrEqual(1);
        totalMobs += boss!.mobs!.length;
        for (const m of boss!.mobs!) {
          expect(seenMobIds.has(m.id), `duplicate mob id ${m.id}`).toBe(false);
          seenMobIds.add(m.id);
          expect(m.name.trim().length).toBeGreaterThan(0);
          expect(m.focusLabel.trim().length).toBeGreaterThan(0);
          expect(POLITE_ENDING_PATTERN.test(m.encounterLine), `polite encounterLine in ${m.id}: ${m.encounterLine}`).toBe(false);
          expect(POLITE_ENDING_PATTERN.test(m.defeatLine), `polite mob defeatLine in ${m.id}: ${m.defeatLine}`).toBe(false);
          expect(BANNED_COPY_PATTERN.test(`${m.name} ${m.focusLabel} ${m.encounterLine} ${m.defeatLine}`)).toBe(false);
        }

        expect(NODE_MAP_VISUALS[nodeId], `missing map visual for ${nodeId}`).toBeDefined();

        // 모든 세부 개념(conceptKey)마다 최소 4문항 (O 최소 2개 + X 최소 2개)
        expect(qs?.length, `missing OX for ${nodeId}`).toBeGreaterThanOrEqual(4);
        const byConcept = new Map<string, BattleQuestion[]>();
        for (const q of qs!) {
          if (q.conceptKey) {
            const arr = byConcept.get(q.conceptKey) ?? [];
            arr.push(q);
            byConcept.set(q.conceptKey, arr);
          }
        }
        for (const ck of node.conceptKeys) {
          totalExpectedKeys += 1;
          const cqs = byConcept.get(ck) ?? [];
          expect(cqs.length, `need >= 4 OX for ${nodeId}:${ck} (got ${cqs.length})`).toBeGreaterThanOrEqual(4);
          const tCount = cqs.filter((q) => q.answer === true).length;
          const fCount = cqs.filter((q) => q.answer === false).length;
          expect(tCount, `need >= 2 TRUE OX for ${nodeId}:${ck} (got ${tCount})`).toBeGreaterThanOrEqual(2);
          expect(fCount, `need >= 2 FALSE OX for ${nodeId}:${ck} (got ${fCount})`).toBeGreaterThanOrEqual(2);
          coveredConceptKeys.add(`${nodeId}:${ck}`);
        }

        for (const q of qs!) {
          expect(q.attackType).toBe('normal');
          expect(q.prompt.trim().length).toBeGreaterThan(5);
          expect(q.explanation.trim().length).toBeGreaterThan(5);
          expect(POLITE_ENDING_PATTERN.test(q.explanation), `polite explanation in ${q.id}: ${q.explanation}`).toBe(false);
          expect(HADA_ENDING_PATTERN.test(q.explanation.trim()), `explanation must end in ~다 in ${q.id}: ${q.explanation}`).toBe(true);
          expect(q.bossTalk.tauntOnWrong.trim().length).toBeGreaterThan(2);
          expect(q.bossTalk.hintOnCenter.trim().length).toBeGreaterThan(2);
          expect(q.bossTalk.panicOnHit.trim().length).toBeGreaterThan(1);
          expect(POLITE_ENDING_PATTERN.test(q.bossTalk.tauntOnWrong), `polite taunt in ${q.id}: ${q.bossTalk.tauntOnWrong}`).toBe(false);
          expect(POLITE_ENDING_PATTERN.test(q.bossTalk.hintOnCenter), `polite hint in ${q.id}: ${q.bossTalk.hintOnCenter}`).toBe(false);
          expect(POLITE_ENDING_PATTERN.test(q.bossTalk.panicOnHit), `polite panic in ${q.id}: ${q.bossTalk.panicOnHit}`).toBe(false);
          const allText = `${q.prompt} ${q.explanation} ${q.bossTalk.tauntOnWrong} ${q.bossTalk.hintOnCenter} ${q.bossTalk.panicOnHit}`;
          expect(BANNED_COPY_PATTERN.test(allText), `banned copy/LaTeX in ${q.id}`).toBe(false);
          expect(seenQuestionIds.has(q.id), `duplicate question id ${q.id}`).toBe(false);
          seenQuestionIds.add(q.id);
        }
      }

      // 챕터 전체 몹 수는 개념 수보다 훨씬 많아야 함 (개념당 1마리 강제 배제)
      expect(totalMobs).toBeGreaterThan(expectedNodes);
      expect(totalExpectedKeys).toBe(expectedConcepts);
      expect(coveredConceptKeys.size).toBe(expectedConcepts);

      // 챕터 종합 결전 검증 (20문항 이상 회전 풀 + 말투 규칙)
      const cb = pack!.chapterBoss;
      expect(cb.questions.length).toBeGreaterThanOrEqual(20);
      expect(cb.loot.rarity).toBe('legendary');
      expect(POLITE_ENDING_PATTERN.test(cb.introLine), `polite chapterBoss introLine ch${num}`).toBe(false);
      expect(POLITE_ENDING_PATTERN.test(cb.defeatLine), `polite chapterBoss defeatLine ch${num}`).toBe(false);
      expect(POLITE_ENDING_PATTERN.test(cb.loot.summary), `polite chapterBoss loot.summary ch${num}`).toBe(false);
      expect(HADA_ENDING_PATTERN.test(cb.loot.summary.trim()), `chapterBoss loot.summary ~다 ch${num}`).toBe(true);
      expect(BANNED_COPY_PATTERN.test(`${cb.name} ${cb.subtitle} ${cb.introLine} ${cb.defeatLine} ${cb.loot.summary}`)).toBe(false);
      expect(seenLootIds.has(cb.loot.id)).toBe(false);
      for (const q of cb.questions) {
        expect(q.attackType).toBe('normal');
        expect(POLITE_ENDING_PATTERN.test(q.explanation), `polite explanation in ${q.id}`).toBe(false);
        expect(HADA_ENDING_PATTERN.test(q.explanation.trim()), `explanation ~다 in ${q.id}`).toBe(true);
        expect(POLITE_ENDING_PATTERN.test(q.bossTalk.tauntOnWrong), `polite taunt in ${q.id}`).toBe(false);
        expect(POLITE_ENDING_PATTERN.test(q.bossTalk.hintOnCenter), `polite hint in ${q.id}`).toBe(false);
        expect(POLITE_ENDING_PATTERN.test(q.bossTalk.panicOnHit), `polite panic in ${q.id}`).toBe(false);
        const allText = `${q.prompt} ${q.explanation} ${q.bossTalk.tauntOnWrong} ${q.bossTalk.hintOnCenter} ${q.bossTalk.panicOnHit}`;
        expect(BANNED_COPY_PATTERN.test(allText), `banned copy/LaTeX in ${q.id}`).toBe(false);
        expect(seenQuestionIds.has(q.id), `duplicate chapter boss qid ${q.id}`).toBe(false);
        seenQuestionIds.add(q.id);
      }
    });
  }
});

describe('전 챕터(7·8·9·12·13장) 길목 복수 몹 배치 및 보행 가능성', () => {
  for (const { num, data, expectedNodes } of ALL_CHAPTERS) {
    it(`${num}장 맵의 모든 길목 몹·게시판·안내원·도로가 보행 가능 영역 안에 놓인다`, () => {
      const units = chapterToUnitInputs(data);
      const world = buildTopDownWorld(num, data.title, units);

      expect(world.boards.length).toBe(expectedNodes);
      expect(world.mobs.length).toBeGreaterThan(expectedNodes);
      expect(world.regions.length).toBeGreaterThanOrEqual(2);
      expect(world.edges.length).toBeGreaterThanOrEqual(expectedNodes);

      expect(isWalkable(world, world.spawnX, world.spawnY)).toBe(true);
      expect(isWalkable(world, 0, 0)).toBe(false);
      expect(world.guides.length).toBeGreaterThanOrEqual(2);

      // 확장된 탐험 길목 호흡 검증: 노드 간 평균 경로 길이가 넉넉하고 스폰은 첫 게시판 아래에 놓인다
      const firstBoard0 = world.boards[0]!;
      expect(firstBoard0.signY).toBeLessThan(firstBoard0.y);
      expect(world.spawnY).toBeGreaterThan(firstBoard0.y + 40);
      const avgEdgeLen =
        world.edges.reduce((sum, e) => {
          let len = 0;
          for (let i = 0; i < e.roadSamples.length - 1; i++) {
            const a = e.roadSamples[i]!;
            const b = e.roadSamples[i + 1]!;
            len += Math.hypot(b[0] - a[0], b[1] - a[1]);
          }
          return sum + len;
        }, 0) / world.edges.length;
      expect(avgEdgeLen, `ch${num} average edge length should give breathing room`).toBeGreaterThan(500);

      const expectedGuideKind = guideKindForChapter(num);
      for (const g of world.guides) {
        expect(g.guideKind).toBe(expectedGuideKind);
        expect(isWalkable(world, g.x, g.y), `guide ${g.id} must be walkable`).toBe(true);
        expect(POLITE_ENDING_PATTERN.test(g.greeting), `guide greeting must be 반말: ${g.greeting}`).toBe(false);
        expect(POLITE_ENDING_PATTERN.test(g.pathHint), `guide pathHint must be 반말: ${g.pathHint}`).toBe(false);
      }

      // 모든 길목 몹이 보행 가능 도로 위에 놓이고, 게시판과 겹치지 않으며, 개별 OX 배틀로 매핑된다
      const boardById = new Map(world.boards.map((b) => [b.nodeId, b]));
      for (const m of world.mobs) {
        expect(isWalkable(world, m.homeX, m.homeY), `mob ${m.id} must be walkable`).toBe(true);
        expect(m.edgeId.length).toBeGreaterThan(0);
        const owner = boardById.get(m.nodeId);
        expect(owner, `mob ${m.id} owner board missing`).toBeDefined();
        expect(Math.hypot(m.homeX - owner!.signX, m.homeY - owner!.signY)).toBeGreaterThanOrEqual(50);

        const mobCfg = resolveMobBattle(m, owner!.node, num, []);
        expect(mobCfg, `resolveMobBattle failed for ${m.id}`).not.toBeNull();
        expect(mobCfg!.battleKey).toBe(`mob:${m.id}`);
        expect(mobCfg!.nodeBattleKey).toBe(`node:${owner!.nodeId}`);
      }

      // 클릭-투-워크 경로 탐색
      const firstBoard = world.boards[0]!;
      const thirdBoard = world.boards[2]!;
      const longPath = findWalkPath(world, world.spawnX, world.spawnY, thirdBoard.x, thirdBoard.y);
      expect(longPath.length).toBeGreaterThanOrEqual(1);
      for (const [wx, wy] of longPath) {
        expect(isWalkable(world, wx, wy), `walk path waypoint (${wx},${wy}) must be walkable`).toBe(true);
      }
      expect(findWalkPath(world, world.spawnX, world.spawnY, 0, 0)).toEqual([]);

      // 비주얼 노벨 스텝 해설(~하다 체) + 스테퍼 메타 + 몹 인카운터 반말 + 게시판 요약
      const pack = CHAPTER_BATTLE_PACKS[String(num)];
      const firstSteps = Math.max(1, stepCount(firstBoard.node));
      const detailed = buildDetailedStepExplanation(
        firstBoard,
        0,
        firstSteps,
        pack?.nodeBosses[firstBoard.nodeId],
      );
      expect(detailed.lead.length).toBeGreaterThan(10);
      expect(POLITE_ENDING_PATTERN.test(detailed.lead)).toBe(false);
      expect(HADA_ENDING_PATTERN.test(detailed.lead.trim())).toBe(true);
      expect(detailed.detail).toBe('');

      const stepMetas = getConceptStepMetas(firstBoard, firstSteps);
      expect(stepMetas.length).toBe(firstSteps);
      expect(stepMetas.every((m) => m.label.length > 0)).toBe(true);
      if ((firstBoard.node.traps?.length ?? 0) > 0) {
        expect(stepMetas.at(-1)).toEqual({ label: '시험 함정', isTrap: true });
      }

      const reminder = buildMobReminder(firstBoard, pack?.nodeBosses[firstBoard.nodeId], false, world.mobs[0]);
      expect(POLITE_ENDING_PATTERN.test(reminder.headline)).toBe(false);
      expect(POLITE_ENDING_PATTERN.test(reminder.inviteLine)).toBe(false);
      expect(buildSignSummary(firstBoard, pack?.nodeBosses[firstBoard.nodeId]).title.length).toBeGreaterThan(0);

      // 챕터 결전 제목 중복 방지 + 전 범위 개념 전체 출제 검증
      const finalCfg = resolveChapterBossBattle(num, `${num}장 ${data.title}`, []);
      expect(finalCfg?.title).toBe(`${num}장 ${data.title}`);
      expect(finalCfg?.roundSize).toBe(pack!.chapterBoss.questions.length);

      for (const b of world.boards) {
        expect(isWalkable(world, b.x, b.y), `${b.nodeId} center must be walkable`).toBe(true);
        expect(isWalkable(world, b.signX, b.signY), `${b.nodeId} sign must be walkable`).toBe(true);
        expect(b.nodeId).toBe(canonicalNodeId(b.rawNodeId));
        const cfg = resolveNodeBattle(b.node, num, []);
        expect(cfg, `resolveNodeBattle failed for prefixed ${b.rawNodeId}`).not.toBeNull();
        expect(cfg!.battleKey).toBe(`node:${b.nodeId}`);
        // 노드 배틀 문제 수는 해당 노드의 모든 세부 개념(conceptKey)을 빠짐없이 복습할 수 있어야 한다
        expect(cfg!.roundSize).toBeGreaterThanOrEqual(countDistinctConcepts(cfg!.questions));
      }

      // 무방향 그래프 연결성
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
      expect(getNodeNeighbors(world, firstBoard.nodeId).connectedEdgeIds.size).toBeGreaterThan(0);
    });
  }
});

describe('questionPicker 순환·셔플 출제 & useBattleEngine 상태 머신', () => {
  const pool: BattleQuestion[] = Array.from({ length: 8 }, (_, i) => ({
    id: `rot-q-${i}`,
    nodeId: 'test',
    conceptKey: i < 4 ? 'a01' : 'a02',
    attackType: 'normal',
    prompt: `명제 ${i}이다.`,
    answer: i % 2 === 0,
    explanation: `명제 ${i}에 대한 설명이다.`,
    bossTalk: { tauntOnWrong: '틀렸어!', hintOnCenter: '다시 생각해 봐.', panicOnHit: '정확해!' },
  }));

  it('매 라운드마다 미출제 문항을 우선 순환하고 O/X를 골고루 섞는다', () => {
    resetQuestionHistory('test:rot');
    const r1 = pickRotatedRound(pool, { battleKey: 'test:rot', roundSize: 4 });
    const r2 = pickRotatedRound(pool, { battleKey: 'test:rot', roundSize: 4 });

    expect(r1.length).toBe(4);
    expect(r2.length).toBe(4);
    // 1라운드와 2라운드가 겹치지 않고 전체 8문항을 한 바퀴 순환해야 한다
    const ids1 = new Set(r1.map((q) => q.id));
    const ids2 = new Set(r2.map((q) => q.id));
    expect([...ids1].filter((id) => ids2.has(id)).length).toBe(0);
    expect(new Set([...ids1, ...ids2]).size).toBe(8);

    // 각 라운드가 O와 X를 모두 포함해 정답 예측을 막는다
    expect(r1.some((q) => q.answer === true) && r1.some((q) => q.answer === false)).toBe(true);
    expect(r2.some((q) => q.answer === true) && r2.some((q) => q.answer === false)).toBe(true);
  });

  const sampleConfig: BattleSessionConfig = {
    battleKey: 'node:test',
    kind: 'sub-boss',
    title: '테스트 개념',
    bossName: '테스트 몹',
    bossSubtitle: '검증용',
    avatarEmoji: '👾',
    themeColor: '#60a5fa',
    introLine: '시작해 보자!',
    defeatLine: '제대로 알고 있네!',
    loot: { id: 'loot-test', name: '테스트 전리품', emoji: '🏅', rarity: 'common', summary: '핵심 개념을 정리한 증표이다.' },
    questions: [pool[0]!],
  };

  it('렌더링 중 라운드가 다시 만들어져도 출제 기록을 앞당기지 않는다', () => {
    const battleKey = 'test:unopened-round';
    const config = { ...sampleConfig, battleKey, questions: pool, roundSize: 4 };
    resetQuestionHistory(battleKey);

    const round = createInitialBattleState(config);
    createInitialBattleState(config);

    expect(round.roundQuestionIds).toEqual(round.queue.map(({ question }) => question.id));
    expect(getRecentQuestionIds(battleKey)).toEqual([]);
  });

  it('힌트를 반복해서 봐도 같은 문제로 돌아가고 대기열·체력·콤보를 유지한다', () => {
    const initial = createInitialBattleState({ ...sampleConfig, questions: pool, roundSize: 3 });
    const [first, second] = initial.queue;
    const hint = submitOxAnswer(initial, 0);

    expect(hint.feedback?.question).toBe(first!.question);
    expect(hint.feedback?.willRequeue).toBe(false);
    const retry = advanceAfterFeedback(hint);
    const secondRetry = advanceAfterFeedback(submitOxAnswer(retry, 0));

    expect(secondRetry.stage).toBe('question');
    expect(secondRetry.queue).toBe(initial.queue);
    expect(secondRetry.bossHp).toBe(initial.bossHp);
    expect(secondRetry.combo).toBe(initial.combo);
    expect(secondRetry.reviewNotes[first!.question.id]?.tags).toEqual(['모르겠음']);

    const hit = submitOxAnswer(secondRetry, first!.question.answer ? 2 : -2);
    expect(hit.feedback?.question).toBe(first!.question);
    expect(advanceAfterFeedback(hit).queue[0]).toBe(second);
  });

  it('크리티컬은 남은 칸을 한 번에, 그냥 정답은 1/3칸씩 깎고, 오답은 진행을 유지한 채 같은 개념의 다른 질문으로 재출제한다', () => {
    const multiConceptConfig: BattleSessionConfig = {
      ...sampleConfig,
      questions: pool,
      roundSize: 2, // a01, a02 각 1칸씩 (총 2칸)
    };
    const full = SEGMENT_HP * 2;
    let s = createInitialBattleState(multiConceptConfig, { rng: () => 0.25 });
    expect(s.totalSegments).toBe(2);
    expect(s.bossHp).toBe(full);
    expect(s.bossMaxHp).toBe(full);
    expect(new Set(s.queue.map((it) => it.question.conceptKey))).toEqual(new Set(['a01', 'a02']));

    // 1) 그냥 정답(±1): 1/3칸 깎고 같은 개념의 다른 질문으로 뒤로 재출제
    const q1 = s.queue[0]!.question;
    s = submitOxAnswer(s, q1.answer ? 1 : -1, () => 0);
    expect(s.feedback?.kind).toBe('hit-half');
    expect(s.feedback?.damage).toBe(SOFT_HIT_DAMAGE);
    expect(s.feedback?.segmentCleared).toBe(false);
    expect(s.feedback?.willRequeue).toBe(true);
    expect(s.feedback?.requeuedDifferent).toBe(true);
    expect(s.feedback?.zone).toBe(q1.answer ? 1 : -1);
    expect(s.bossHp).toBe(full - 1);
    expect(s.queue.length).toBe(2);
    expect(s.queue[1]!.question.conceptKey).toBe(q1.conceptKey);
    expect(s.queue[1]!.question.id).not.toBe(q1.id);
    expect(s.queue[1]!.remainingHp).toBe(SEGMENT_HP - 1);
    s = advanceAfterFeedback(s);

    // 2) 다른 칸에서 오답: 피해 없음 + 콤보 초기화 + 재출제
    const q2 = s.queue[0]!.question;
    s = submitOxAnswer(s, q2.answer ? -2 : 2, () => 0);
    expect(s.feedback?.kind).toBe('wrong-strong');
    expect(s.feedback?.damage).toBe(0);
    expect(s.combo).toBe(0);
    expect(s.bossHp).toBe(full - 1);
    s = advanceAfterFeedback(s);

    // 3) 1/3 깎인 칸으로 돌아와 오답: 쌓인 진행은 유지된다
    expect(s.queue[0]!.remainingHp).toBe(SEGMENT_HP - 1);
    const q3 = s.queue[0]!.question;
    s = submitOxAnswer(s, q3.answer ? -1 : 1, () => 0);
    expect(s.feedback?.kind).toBe('wrong-mild');
    expect(s.queue[1]!.remainingHp).toBe(SEGMENT_HP - 1);
    expect(s.bossHp).toBe(full - 1);
    s = advanceAfterFeedback(s);

    // 4) 다른 칸(q2 개념)을 그냥 정답 3번으로 통과 — 앞에 다른 칸이 오면 오답으로 뒤로 보낸다
    const bringToFront = (key: string | undefined) => {
      while (s.queue[0]!.question.conceptKey !== key) {
        const q = s.queue[0]!.question;
        s = advanceAfterFeedback(submitOxAnswer(s, q.answer ? -1 : 1, () => 0));
      }
    };
    for (let i = 0; i < SEGMENT_HP; i++) {
      bringToFront(q2.conceptKey);
      const q = s.queue[0]!.question;
      s = submitOxAnswer(s, q.answer ? 1 : -1, () => 0);
      expect(s.feedback?.segmentCleared).toBe(i === SEGMENT_HP - 1);
      s = advanceAfterFeedback(s);
    }
    expect(s.queue.length).toBe(1);
    expect(s.bossHp).toBe(SEGMENT_HP - 1);

    // 5) 1/3 깎인 칸을 크리티컬로 맞히면 남은 2/3을 한 번에 깎고 통과 → 승리
    const last = s.queue[0]!.question;
    s = submitOxAnswer(s, last.answer ? 2 : -2, () => 0);
    expect(s.feedback?.kind).toBe('hit-full');
    expect(s.feedback?.damage).toBe(SEGMENT_HP - 1);
    expect(s.feedback?.segmentCleared).toBe(true);
    expect(s.bossHp).toBe(0);
    s = advanceAfterFeedback(s);
    expect(s.stage).toBe('victory');
  });

  it('체력바는 칸(개념)마다 따로 깎이고, 다시 출제돼도 같은 칸을 쓴다', () => {
    let s = createInitialBattleState({ ...sampleConfig, questions: pool, roundSize: 2 }, { rng: () => 0.25 });
    expect(segmentHps(s)).toEqual([SEGMENT_HP, SEGMENT_HP]);

    // 0번 칸을 그냥 정답 → 0번 칸만 1 깎이고 뒤로 재출제돼도 칸 번호 유지
    const first = s.queue[0]!;
    s = submitOxAnswer(s, first.question.answer ? 1 : -1, () => 0);
    expect(s.feedback?.slot).toBe(first.slot);
    expect(segmentHps(s)[first.slot]).toBe(SEGMENT_HP - 1);
    expect(segmentHps(s)[1 - first.slot]).toBe(SEGMENT_HP);
    expect(s.queue[1]!.slot).toBe(first.slot);
    s = advanceAfterFeedback(s);

    // 다른 칸을 크리티컬 → 그 칸만 0, 1/3 깎인 칸은 그대로
    const second = s.queue[0]!;
    s = submitOxAnswer(s, second.question.answer ? 2 : -2, () => 0);
    expect(s.feedback?.slot).toBe(second.slot);
    expect(segmentHps(s)[second.slot]).toBe(0);
    expect(segmentHps(s)[first.slot]).toBe(SEGMENT_HP - 1);
  });

  it('바닥 5레인은 왼쪽부터 O⚡·O·힌트·X·X⚡이다', () => {
    expect(LANE_ZONES).toEqual([2, 1, 0, -1, -2]);
    expect(posToZone(MIN_POS_X)).toBe(2);
    expect(posToZone(30)).toBe(1);
    expect(posToZone(50)).toBe(0);
    expect(posToZone(70)).toBe(-1);
    expect(posToZone(MAX_POS_X)).toBe(-2);
    expect(posToZone(laneCenter(1))).toBe(1);
  });

  it('결과 화면 리뷰 목록은 문항당 대표 상태 하나만 남기고 오답 → 힌트 → 애매 순으로 정렬한다', () => {
    const items = buildVictoryReviewItems({
      q1: { prompt: '문항1', explanation: '애매 해설이다.', tags: ['애매함'] },
      q2: { prompt: '문항2', explanation: '힌트 후 오답 해설이다.', tags: ['모르겠음', '오답'] },
      q3: { prompt: '문항3', explanation: '힌트 해설이다.', tags: ['모르겠음', '애매함'] },
      q4: { prompt: '문항4', explanation: '오답 해설이다.', tags: ['오답'] },
    });

    expect(items).toEqual([
      { id: 'q2', explanation: '힌트 후 오답 해설이다.', tone: 'wrong', label: '오답' },
      { id: 'q4', explanation: '오답 해설이다.', tone: 'wrong', label: '오답' },
      { id: 'q3', explanation: '힌트 해설이다.', tone: 'hint', label: '힌트' },
      { id: 'q1', explanation: '애매 해설이다.', tone: 'mild', label: '애매' },
    ]);
  });

  it('마지막 캐릭터 위치와 챕터를 챕터별로 저장·복원한다', () => {
    const store = new Map<string, string>();
    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => { store.set(k, v); },
          removeItem: (k: string) => { store.delete(k); },
        },
      },
      configurable: true,
    });
    try {
      clearPlayerPositions();
      expect(loadPlayerPosition(7)).toBeNull();
      savePlayerPosition(7, { x: 1234.6, y: 567.2, facing: 'left' });
      savePlayerPosition(8, { x: 410, y: 320, facing: 'right' });
      expect(loadPlayerPosition(7)).toEqual({ x: 1235, y: 567, facing: 'left' });
      expect(loadPlayerPosition(8)).toEqual({ x: 410, y: 320, facing: 'right' });

      saveLastPlayedChapter(9, 'unit-1');
      expect(loadLastPlayedChapter('unit-1')).toBe(9);
      expect(loadLastPlayedChapter('unit-2')).toBeNull();
    } finally {
      Object.defineProperty(globalThis, 'window', { value: prevWindow, configurable: true });
    }
  });

  it('원형 아이리스 전환 타이밍이 체감 가능한 충분한 호흡과 준비 대기 상한을 유지한다', () => {
    expect(IRIS_CLOSE_MS).toBeGreaterThanOrEqual(400);
    expect(IRIS_HOLD_MS).toBeGreaterThanOrEqual(100);
    expect(IRIS_OPEN_MS).toBeGreaterThanOrEqual(450);
    expect(IRIS_READY_TIMEOUT_MS).toBeGreaterThanOrEqual(4000);
  });

  it('맵 카메라 시점 줌 범위가 모든 챕터·화면 크기에서 가독성 최소치와 여백 방지 덮개 배율을 모두 보장한다', () => {
    for (const { num, data } of ALL_CHAPTERS) {
      const world = buildTopDownWorld(num, data.title, chapterToUnitInputs(data));

      const desktop = computeMapZoomBounds(1280, 666, world.width, world.height);
      expect(desktop.min).toBeGreaterThanOrEqual(MAP_ZOOM_DESKTOP.min);
      expect(desktop.min).toBeGreaterThanOrEqual(Math.max(1280 / world.width, 666 / world.height));
      expect(desktop.default).toBe(MAP_ZOOM_DESKTOP.default);
      expect(desktop.max).toBe(MAP_ZOOM_DESKTOP.max);
      expect(desktop.min).toBeLessThan(desktop.default);
      expect(desktop.default).toBeLessThan(desktop.max);

      const mobile = computeMapZoomBounds(390, 740, world.width, world.height);
      expect(mobile.min).toBeGreaterThanOrEqual(MAP_ZOOM_MOBILE.min);
      expect(mobile.min).toBeGreaterThanOrEqual(Math.max(390 / world.width, 740 / world.height));
      expect(mobile.default).toBe(MAP_ZOOM_MOBILE.default);
      expect(mobile.max).toBe(MAP_ZOOM_MOBILE.max);
    }

    // 초대형 화면에서도 맵 바깥 빈 배경이 드러나지 않도록 최소 덮개 배율이 하한을 끌어올린다
    const ultraWide = computeMapZoomBounds(2800, 1400, 4166, 2714);
    expect(ultraWide.min).toBeGreaterThanOrEqual(2800 / 4166);
    expect(ultraWide.min).toBeLessThanOrEqual(ultraWide.default);
    expect(ultraWide.default).toBeLessThanOrEqual(ultraWide.max);

    const bounds = computeMapZoomBounds(1280, 666, 4267, 2902);
    expect(clampMapZoom(0.1, bounds)).toBe(bounds.min);
    expect(clampMapZoom(5.0, bounds)).toBe(bounds.max);
    expect(clampMapZoom(Number.NaN, bounds)).toBe(bounds.default);
    expect(relativeZoomPercent(bounds.default, bounds)).toBe(100);
    expect(relativeZoomPercent(bounds.min, bounds)).toBe(60);
    expect(relativeZoomPercent(bounds.max, bounds)).toBe(152);
  });

  it('맵 카메라 줌 계산이 기준점(플레이어/커서)을 고정하고 트랙패드 핀치와 마우스 휠을 구분해 부드럽게 변환한다', () => {
    const prevScale = 0.92;
    const nextScale = 1.25;
    const camX = -900;
    const camY = -600;
    const anchorX = 640;
    const anchorY = 333;
    const worldBeforeX = (anchorX - camX) / prevScale;
    const worldBeforeY = (anchorY - camY) / prevScale;

    const nextCam = zoomCameraAroundPoint({
      camX,
      camY,
      prevScale,
      nextScale,
      anchorX,
      anchorY,
      viewWidth: 1280,
      viewHeight: 666,
      worldWidth: 4267,
      worldHeight: 2902,
    });

    // 확대 후에도 기준 화면 좌표 아래의 월드 지점이 동일하게 유지된다
    const worldAfterX = (anchorX - nextCam.x) / nextScale;
    const worldAfterY = (anchorY - nextCam.y) / nextScale;
    expect(worldAfterX).toBeCloseTo(worldBeforeX, 3);
    expect(worldAfterY).toBeCloseTo(worldBeforeY, 3);

    // 트랙패드 미세 핀치는 과도하게 튀지 않고, 마우스 휠 1칸은 안정적인 폭으로 확대·축소된다
    const pinchStep = wheelDeltaToZoomFactor(-4, 0, true);
    expect(pinchStep).toBeGreaterThan(1.01);
    expect(pinchStep).toBeLessThan(1.05);

    const wheelIn = wheelDeltaToZoomFactor(-100, 0, false);
    const wheelOut = wheelDeltaToZoomFactor(100, 0, false);
    expect(wheelIn).toBeGreaterThan(1.08);
    expect(wheelIn).toBeLessThan(1.18);
    expect(wheelOut).toBeGreaterThan(0.84);
    expect(wheelOut).toBeLessThan(0.93);
    expect(wheelDeltaToZoomFactor(0, 0, false)).toBe(1);
  });
});
