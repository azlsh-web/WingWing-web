/**
 * 🪄 수업 블록 — 결과 파일 읽기와 반영 계획 (순수 함수, 브라우저·Node 둘 다).
 * 사이트(makeresult·apply3)와 CLI(server/scripts/workflow.ts lectures)가 같은 코드를 쓰게 따로 둔다 — core 묶음은 Vite 전용 import가 있어 Node에서 못 불러서.
 */
import { positionBetween } from '../../../core/position';
import type { AIApplyJob, ApplyPlan, BlockRevision, ContentBlock, Id, PetVoice } from '../../../types/schema';
import { PROTOCOL } from '../../../types/schema';
import type { LectureNote } from './workbench';

export const SAMS = ['딱쌤', '다정쌤', '야야쌤'] as const;
const VOICE: Record<(typeof SAMS)[number], PetVoice> = { 딱쌤: 'ttak', 다정쌤: 'dajeong', 야야쌤: 'yaya' };

export type LectureResult = { date: string; blocks: LectureNote[]; errors: string[] };

const BLOCK_HEAD = /^▸\s+(\S+)\s+(\S+)\s+수업(\s+⭐)?\s*$/;

/** 수업 날짜 하나의 세 쌤 파일(수업/<날짜>/수업_<쌤>.md) 읽기: 머리줄 모양, 장·키가 개념 박스에 있나, 세 쌤 머리줄이 같은가 */
export function parseLecture(date: string, t: Record<string, string>, keysOf: Record<string, Set<string>>): LectureResult {
  const errors: string[] = [];
  const blocks: LectureNote[] = [];
  const heads: Record<string, string[]> = {};
  for (const s of SAMS) {
    const file = `수업/${date}/수업_${s}.md`;
    const text = t[file];
    if (text === undefined) { errors.push(`${file}이 안 왔어요`); continue; }
    heads[s] = [];
    let cur: LectureNote | null = null;
    text.split('\n').forEach((line, i) => {
      if (line.startsWith('▸')) {
        const m = BLOCK_HEAD.exec(line.trim());
        if (!m) { errors.push(`${file}:${i + 1} 머리줄 모양이 "▸ <장> <키> 수업"이 아니에요`); cur = null; return; }
        const [, chapter, key, star] = m;
        if (!keysOf[chapter!]) errors.push(`${file}:${i + 1} ${chapter}은 아직 개념 박스가 없어요`);
        else if (!keysOf[chapter!]!.has(key!)) errors.push(`${file}:${i + 1} ${chapter}에 없는 항목 ${key}`);
        cur = { chapter: chapter!, key: key!, star: !!star, voice: VOICE[s], markdown: '' };
        blocks.push(cur);
        heads[s]!.push(`${chapter} ${key}${star ? ' ⭐' : ''}`);
      } else if (cur) (cur as LectureNote).markdown += `${line}\n`;
    });
  }
  for (const b of blocks) { b.markdown = b.markdown.trim(); if (!b.markdown) errors.push(`${date} ${b.chapter} ${b.key}: 본문이 비었어요`); }
  const [a, ...rest] = SAMS.map((s) => (heads[s] ?? []).join('|'));
  if (rest.some((x) => x !== a)) errors.push(`${date}: 세 쌤 파일의 머리줄(장·키·⭐)이 서로 달라요`);
  return { date, blocks, errors };
}

/** 수업 블록 반영 요청 id 머리: 장마다, 수업 날짜마다 하나 */
export const lecturePrefix = (chapter: string, date?: string) => `lec:${chapter}:${date ? `${date}:` : ''}`;

/**
 * 수업 날짜 하나 · 장 하나의 수업 블록 → 반영 계획 (순수 함수).
 * 블록은 붙는 항목과 같은 단원, 그 단원 맨 뒤에 놓는다 — 화면은 항목 아래에 기본 설명 → 수업(날짜 순)으로 모은다.
 * 개념 박스에 없는 키(장을 다시 만들어 키가 바뀐 경우)는 붙이지 않는다.
 */
export function buildLecturePlan(input: {
  subjectId: Id; chapter: string; date: string; now: string;
  /** 항목 키 → 지금 반영된 개념 블록 id */
  keys: Record<string, Id>;
  /** 과목의 지금 블록 (단원·순서를 찾는다) */
  blocks: ContentBlock[];
  notes: LectureNote[];
  lectureIds: Id[];
  newId?: () => Id;
}): ApplyPlan & { skippedKeys: string[] } {
  const newId = input.newId ?? (() => crypto.randomUUID());
  const jobId = newId();
  const requestId = `${lecturePrefix(input.chapter, input.date)}${input.now}`;
  const byId = new Map(input.blocks.map((b) => [b.id, b]));
  const last = new Map<Id, string>();
  for (const b of input.blocks) if (!last.has(b.nodeId) || b.position > last.get(b.nodeId)!) last.set(b.nodeId, b.position);
  const blocks: ContentBlock[] = [];
  const revisions: BlockRevision[] = [];
  const skippedKeys: string[] = [];
  for (const n of input.notes) {
    const anchor = byId.get(input.keys[n.key] ?? '');
    if (!anchor) { if (!skippedKeys.includes(n.key)) skippedKeys.push(n.key); continue; }
    const id = newId();
    const revId = newId();
    const position = positionBetween(last.get(anchor.nodeId) ?? null, null);
    last.set(anchor.nodeId, position);
    revisions.push({ id: revId, blockId: id, markdown: n.markdown, mediaKeys: [], source: 'lecture', applyJobId: jobId, createdAt: input.now });
    blocks.push({ id, nodeId: anchor.nodeId, kind: 'supplement', position, currentRevisionId: revId, anchorBlockId: anchor.id, note: { style: 'lecture', lectureDate: input.date, voice: n.voice, ...(n.star ? { star: true as const } : {}) } });
  }
  const job: AIApplyJob = {
    id: jobId, subjectId: input.subjectId, requestId, action: 'APPLY_TEXT',
    payload: { protocol: PROTOCOL, requestId, action: 'APPLY_TEXT', mode: 'lecture', text: `${input.chapter} ${input.date} 수업 블록 🪄 반영` },
    createdIds: { nodes: [], blocks: blocks.map((b) => b.id), revisions: revisions.map((r) => r.id), quizzes: [], assets: [] },
    appliedAt: input.now,
  };
  return { job, nodes: [], summaryUpdates: [], blocks, revisions, blockPointers: [], quizzes: [], appliedLectureIds: input.lectureIds, skippedKeys };
}
