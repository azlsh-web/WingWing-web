/** 사이트와 같은 생성기로 실제 과목의 범위·피드백 ZIP을 만든다. 원격 내용은 바꾸지 않는다. */
import { config } from '../../server/node_modules/dotenv/lib/main.js';
import { createServer } from 'vite';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getSupabase } from '../../server/src/config/supabase';
import { runAs } from '../../server/src/services/content.service';
import { materialPages } from '../../server/src/services/files.service';
import { getWorkbench } from '../../server/src/services/workbench.service';
import { profileResponse } from '../../server/src/types/auth.types';
import type { ProfileRow } from '../../server/src/types/database.types';
import { snapshotFromRaw } from '../../src/data/http/snapshot';
import { connectSourceTexts } from '../../src/features/subject/make/recover';
import { readWorkbench, nextRun, type Workbench } from '../../src/features/subject/make/workbench';
import { defaultLearningPlan, type MakePart } from '../../src/features/subject/make/generation';
import type { Task } from '../../src/features/subject/make/todo';
import type { buildMakeZip as BuildMakeZip } from '../../src/features/subject/make/makezip';
import { makeZip } from '../../src/features/subject/magic/zip';

async function main() {
  const [name, feedbackPath, ...chapters] = process.argv.slice(2);
  if (!name || !feedbackPath || !chapters.length) throw new Error('사용법: export-learning.ts <과목> <피드백.md 경로> <장>…');
  config({ path: resolve('server/.env'), quiet: true });
  const db = getSupabase();
  const found = await db.from('subjects').select('id,owner_id').eq('name', name);
  if (found.error || found.data?.length !== 1) throw new Error('해당 과목이 정확히 하나여야 해요.');
  const subject = found.data[0]!;
  const profile = await db.from('profiles').select('*').eq('id', subject.owner_id).single();
  if (profile.error) throw new Error(profile.error.message);
  const owner = profileResponse(profile.data as ProfileRow);
  const raw = await runAs(owner, 'get_snapshot', { p_subject_id: subject.id });
  const snap = snapshotFromRaw(raw as Parameters<typeof snapshotFromRaw>[0]);
  const saved = await getWorkbench(subject.id, owner);
  const pages = Object.fromEntries(await Promise.all(snap.materials.map(async (m) => [m.id, await materialPages(m.id, {}, owner)] as const)));
  let wb = connectSourceTexts(readWorkbench(saved.data), snap, pages);
  const feedback = readFileSync(resolve(feedbackPath), 'utf8');
  const lectureTexts = Object.fromEntries(snap.lectures.map((l) => [l.date, l.transcriptText]));
  const transcripts = resolve('과목', name, 'BaseData', '수업전사본');
  const newDates: string[] = [];
  if (existsSync(transcripts)) for (const file of readdirSync(transcripts)) {
    const match = /^(\d{2})(\d{2})[월화수목금토일]\.txt$/.exec(file);
    if (!match) continue;
    const date = `${snap.subject.termYear ?? new Date().getFullYear()}-${match[1]}-${match[2]}`;
    if (!lectureTexts[date]) newDates.push(date);
    lectureTexts[date] = readFileSync(resolve(transcripts, file), 'utf8');
  }
  const parts: MakePart[] = ['개념', '설명', '문제'];
  for (const key of chapters.filter((c) => !wb.processed.chapters[c])) {
    const project = key === '프로젝트';
    const title = project ? '프로젝트 안내' : key;
    const sources = snap.materials.filter((m) => project ? /강의개요/.test(m.name) : !/강의개요/.test(m.name));
    const ranges = Object.fromEntries(sources.map((m) => [wb.processed.materials[m.id]!.short, { from: 1, through: m.pageCount }]));
    const dateMatch = /^(\d{1,2})월(\d{1,2})일/.exec(key);
    const date = dateMatch ? `${snap.subject.termYear ?? new Date().getFullYear()}-${dateMatch[1]!.padStart(2, '0')}-${dateMatch[2]!.padStart(2, '0')}` : undefined;
    wb.processed.chapters[key] = { key, title, make: true, ranges, lectures: project ? Object.keys(lectureTexts).sort() : date && lectureTexts[date] ? [date] : newDates };
  }
  for (const c of chapters) {
    const current = wb.results[c]?.['개념.md'] ?? wb.results[c]?.['뼈대.md'] ?? '';
    const covered = [...current.matchAll(/실습_(\d{2})(\d{2})[월화수목금토일]/g)].map((m) => `${snap.subject.termYear ?? new Date().getFullYear()}-${m[1]}-${m[2]}`);
    if (covered.length) wb.processed.chapters[c]!.lectures = [...new Set(covered)];
  }
  for (const c of chapters) if (!wb.processed.chapters[c]) throw new Error(`${c} 자료가 없어요.`);
  wb = { ...wb, learning: { ...defaultLearningPlan(), chapters, feedback, pending: Object.fromEntries(chapters.map((c) => [c, parts])) } };
  const task: Extract<Task, { kind: '만들기' }> = { kind: '만들기', ai: 'Gemini', chapters, parts: Object.fromEntries(chapters.map((c) => [c, parts])), lectures: [], made: [], feedback, files: [] };
  const n = nextRun(wb);
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const module = await vite.ssrLoadModule('/src/features/subject/make/makezip.ts') as { buildMakeZip: typeof BuildMakeZip };
    const files = module.buildMakeZip({ subject: name, run: n, task, wb, materials: snap.materials, lectureTexts });
    for (const note of ['출제범위근거.md', '코드검증기준.md', '프로젝트안내근거.md']) {
      const path = resolve('과목', name, 'Work', note);
      if (existsSync(path)) files[note] = readFileSync(path, 'utf8');
    }
    files['README.md'] += '\n## 추가 근거\n\n출제범위근거.md·코드검증기준.md·프로젝트안내근거.md가 있으면 먼저 읽고 적용한다. 시험 제외 범위를 넓히지 않는다. 검증한 예제와 미검증 원고를 구분한다. 프로젝트 안내는 확인한 실제 강의 내용을 빠짐없이 반영하되 확인되지 않은 마감 날짜·링크·배점 규칙은 지어내지 않는다.\n';
    task.files = Object.keys(files);
    const folder = resolve('과목', name, 'Work', '개선작업.local');
    mkdirSync(folder, { recursive: true });
    const out = resolve(folder, `${name}_학습개선_${n}.zip`);
    const zip = await makeZip(Object.entries(files).map(([name, text]) => ({ name, blob: new Blob([text]) })));
    writeFileSync(out, Buffer.from(await zip.arrayBuffer()));
    const request: Workbench = { ...wb, sent: { n, at: new Date().toISOString(), kind: '만들기', task }, runs: [...wb.runs, { n, at: new Date().toISOString(), kind: '만들기', ai: 'Gemini', chapters, guides: '개념 판 3, 설명 판 3, 문제 판 3', plan: `${chapters.join('·')} 개념·설명·문제 개선`, expect: Object.fromEntries(chapters.map((c) => [c, ['개념.md', '설명_딱쌤.md', '설명_다정쌤.md', '설명_야야쌤.md', '문제.md']])) }] };
    writeFileSync(resolve(folder, 'request.json'), JSON.stringify(request));
    writeFileSync(resolve(folder, 'sources.json'), JSON.stringify(pages));
    console.log(JSON.stringify({ zip: out, chapters, run: n, files: task.files.length, existingConcepts: Object.fromEntries(chapters.map((c) => [c, Object.keys(wb.applied[c]?.keys ?? {}).length])) }));
  } finally { await vite.close(); }
}
main().catch((e: unknown) => { console.error(e instanceof Error ? e.message : 'ZIP 생성 실패'); process.exitCode = 1; });
