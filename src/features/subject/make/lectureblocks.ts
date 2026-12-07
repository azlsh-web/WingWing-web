/**
 * 🪄 수업 블록 — 결과 파일 읽기 (순수 함수, 브라우저·Node 둘 다). 반영 계획은 core/workflow/merge.ts buildLectureMerge.
 * 사이트(makeresult·apply3)와 CLI(server/scripts/workflow.ts lectures)가 같은 코드를 쓰게 따로 둔다 — core 묶음은 Vite 전용 import가 있어 Node에서 못 불러서.
 */
import type { PetVoice } from '../../../types/schema';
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
