import { unitBlocks, type UnitBlocks } from '../../../core';
import { DEFAULT_VOICE, type BlockRevision, type ContentBlock, type Id, type PetVoice, type TreeNode } from '../../../types/schema';
import { learningFlags } from './learningFlags';

/**
 * 단원 하나를 그리는 데 필요한 블록. 묶는 규칙은 core/content.ts(unitBlocks).
 * bridge·concept·speech는 v1 옛 과목용 지름길(concept = 첫 항목) — 펜·🎧·그림 붙이기가 아직 이걸로 찾는다.
 */
export type Unit = { node: TreeNode; blocks: UnitBlocks; bridge?: BlockRevision; concept?: BlockRevision; speech?: BlockRevision };

export function unitsWithContent(units: TreeNode[], blocks: ContentBlock[], revisions: Record<Id, BlockRevision>, voice: PetVoice = DEFAULT_VOICE): Unit[] {
  return units.map((node) => {
    const b = unitBlocks(node.id, blocks, revisions, voice);
    return { node, blocks: b, bridge: b.bridge?.rev, concept: b.items[0]?.rev, speech: b.speech?.rev };
  });
}

export function unitExclusion(markdowns: string[]): 'all' | 'some' | undefined {
  const excluded = markdowns.filter((markdown) => learningFlags(markdown).flags.some((flag) => flag.label === '시험 제외')).length;
  return excluded === 0 ? undefined : excluded === markdowns.length ? 'all' : 'some';
}

export function supplementLabel(block: ContentBlock) {
  const note = block.note;
  const date = note?.lectureDate?.slice(5).replace('-', '/');
  const label = note?.style === 'emphasis' || note?.star ? '수업 강조'
    : date || note?.style === 'lecture' ? '수업을 바탕으로 한 풀이' : '보충 설명';
  return date ? `${date} · ${label}` : label;
}

const BIO_CHANGES: Record<string, string> = {
  '7': '7장 · 대륙별 새 사진 읽기, 쥐 꼬리 사례와 부리 유형별 자손 비율 계산',
  '8': '8장 · 라이거 사례와 수정 전후 격리 비교',
  '9': '9장 · 균류와 동물의 공통조상을 찾는 계통수',
  '12': '12장 · 그림 12.7에서 칼슘과 신경전달물질의 이동 방향 비교',
  '13': '13장 · 폐와 조직에서 산소와 이산화탄소가 이동하는 방향 비교',
};

export function explanationChanges(subject: string, nodes: readonly Pick<TreeNode, 'label'>[]) {
  if (subject.trim() !== '생명과학') return [];
  const chapters = new Set(nodes.map((n) => /^(\d+)장(?:\s|$)/.exec(n.label.trim())?.[1]));
  return Object.entries(BIO_CHANGES).filter(([n]) => chapters.has(n)).map(([, change]) => change);
}
