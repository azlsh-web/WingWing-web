/**
 * 녹화용 예시 결과 zip(public/demo-result.zip, tools/demo-result.mjs가 만든다)이 지금 사이트에서 검사를 통과하고 반영되는지 (2026-12-13).
 * 예전 zip은 옛 형식(answer.txt + figures/)이라 "결과 zip에 작업.json이 없어요"로 거절됐다.
 * 길: 새 과목 '마술봉 체험'에 짝 강의노트(public/demo-note.md)를 넣는다 → 사이트가 1장으로 읽는다 → 만들기 1번 → 예시 zip을 넣는다 → 반영.
 */
import { describe, expect, it } from 'vitest';
import { createMockPort, memoryStore } from '../../../data/mock/mockPort';
import { readZipEntries } from '../magic/zip';
import { applyMake } from './apply3';
import { tidyResult } from './lenient';
import { checkMake } from './makeresult';
import { assignShorts } from './process';
import { siteRead } from './siteread';
import { makePreview } from './summary';
import { nextTask } from './todo';
import { emptyProcessed, nextRun, type Workbench } from './workbench';

const SUBJECT = '마술봉 체험';

/** 저장소 public/ 파일을 읽는다. 테스트는 node에서 돌지만 앱 tsconfig에는 node 타입이 없어 이름으로 부른다 */
async function publicFile(name: string): Promise<Uint8Array> {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs/promises'].join(':'))) as { readFile: (p: URL) => Promise<Uint8Array> };
  return fs.readFile(new URL(`../../../../public/${name}`, import.meta.url));
}

async function demoTexts() {
  const texts: Record<string, string> = {};
  for (const e of await readZipEntries(new Blob([await publicFile('demo-result.zip') as BlobPart]))) texts[e.name] = await e.blob.text();
  return texts;
}

/** 새 과목에 짝 강의노트를 강의노트 칸에 넣고, 사이트가 읽은 뒤의 작업대 */
async function freshSubject() {
  const port = createMockPort({ seed: false, store: memoryStore() });
  const subject = await port.createSubject({ name: SUBJECT, schedule: [] });
  const note = new TextDecoder().decode(await publicFile('demo-note.md'));
  const pages = [{ page: 1, text: note }];
  const material = await port.createMaterial({ subjectId: subject.id, name: 'demo-note.md', kind: 'slides', pageCount: 1, pages });
  const mats = [material];
  const read = siteRead(assignShorts(emptyProcessed(), mats), mats, { [material.id]: pages });
  const wb: Workbench = { processed: read.processed, results: {}, applied: {}, runs: [] };
  return { port, subject, mats, wb, toAi: read.toAi };
}

describe('🪄 예시 결과 zip (녹화 장면 14)', () => {
  it('짝 강의노트 하나를 넣은 새 과목은 만들기 1번 · 1장을 맡긴다', async () => {
    const { mats, wb, toAi } = await freshSubject();
    expect(toAi).toEqual([]);
    expect(nextRun(wb)).toBe(1);
    expect(nextTask({ materials: mats, wb, lectures: [] })).toMatchObject({ kind: '만들기', chapters: ['1장'] });
    expect(wb.processed.chapters['1장']?.title).toBe('세포의 구조');
  });

  it('지금 형식이라 고칠 것 없이 검사를 통과하고, 반영하면 1장 개념 · 설명 · 문제가 생긴다', async () => {
    const { port, subject, mats, wb } = await freshSubject();
    const task = nextTask({ materials: mats, wb, lectures: [] });
    if (task?.kind !== '만들기') throw new Error('만들기 일이 필요해요');
    const run = nextRun(wb);
    const raw = await demoTexts();
    expect(JSON.parse(raw['작업.json']!)).toMatchObject({ 작업: '만들기', 과목: SUBJECT, 번호: run, 범위: ['1장'] });
    // 사이트가 결과를 받을 때와 같은 길 (MakePage takeResult)
    const job = JSON.stringify({ 작업: '만들기', 과목: SUBJECT, 번호: run, 범위: task.chapters });
    const { texts, fixes } = tidyResult(raw, {}, { kind: '만들기', job, chapters: task.chapters });
    expect(fixes).toEqual([]);
    const check = checkMake({ run, chapters: task.chapters, lectures: task.lectures, processed: wb.processed, texts, parts: task.parts, existing: wb.results, subject: SUBJECT });
    expect(check.rejected).toBeUndefined();
    expect(check.chapters[0]?.missing).toEqual([]);
    expect(check.chapters[0]?.report?.errors).toEqual([]);
    // 출처 쪽은 일부러 적지 않는다(어느 칸에 넣어도 통과하게) — 그 밖의 경고는 없다
    expect(check.chapters[0]?.report?.warnings.filter((w) => !/출처|원본 범위/.test(w.message))).toEqual([]);
    const rows = makePreview(check, wb.processed);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ok: true, what: '1장 세포의 구조' });

    const after = await applyMake(port, subject.id, wb, check, mats, []);
    expect(after.done.chapters).toEqual(['1장']);
    const snap = await port.getSnapshot(subject.id);
    expect(snap.nodes.filter((n) => !n.parentId).map((n) => n.label)).toEqual(['1장 세포의 구조']);
    expect(snap.blocks.filter((b) => b.kind === 'concept')).toHaveLength(4);
    expect(snap.quizzes.filter((q) => !q.retired)).toHaveLength(12);
  });

  it('다른 번호 · 다른 과목에 넣으면 사이트가 까닭을 말하고 거절한다 (녹화는 새 과목에서)', async () => {
    const { mats, wb } = await freshSubject();
    const task = nextTask({ materials: mats, wb, lectures: [] });
    if (task?.kind !== '만들기') throw new Error('만들기 일이 필요해요');
    const texts = await demoTexts();
    const base = { chapters: task.chapters, lectures: [], processed: wb.processed, texts };
    expect(checkMake({ ...base, run: 2, subject: SUBJECT }).rejected).toContain('만들기 2번');
    expect(checkMake({ ...base, run: 1, subject: '생명과학' }).rejected).toBe('다른 과목의 결과예요.');
  });
});
