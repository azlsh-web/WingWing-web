/**
 * WingWing III(문제집 3) 반영 — 맡김/23_2026-12-13_WingWing3/<장>장/결과/{OX,3지,5지}.md를 생명과학 NEW와 생명과학 둘 다에 넣는다.
 *
 * node --env-file=C:/Dev/Web/WingWing-web/server/.env server/node_modules/tsx/dist/cli.mjs tools/workflow/ww3_apply.ts 18 17 [--apply]
 *   --apply 없으면 미리보기만(개념 잇기 · 그림 · 넣을/숨길 문제 수).
 *
 * - 넣는 길은 웹과제 반영과 같다: 과목 주인으로 apply_plan(되돌리기 기록 남음) → 넣은 문제만 book = 3.
 *   (apply_plan은 book 칸을 받지 않아서, 넣은 직후 같은 id만 고친다)
 * - 다시 돌리면: 이 장의 기존 WingWing III 중 해시가 같은 문제는 그대로, 바뀐 문제는 새로 넣고 옛 것은 숨긴다(지우지 않음).
 *   WingWing I(문제.md)·웹과제·친구 문제는 건드리지 않는다.
 * - 개념 잇기: 생명과학 NEW와 원래 생명과학의 14장~(followFrom)은 개념 키 그대로. 원래 생명과학 7~13장은 키가 달라
 *   ① 같은 개념 이름 → ② 같은 이름 단원 안에서 글이 가장 비슷한 개념 → ③ 그 단원(개념 없이) 순서로 잇는다.
 * - 그림: 문제 글의 fig:<키>가 그 과목에 없으면 장 폴더의 그림/ · 새그림/ 파일을 올린다(사이트 그림 등록과 같은 검사 · verifyUploaded).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { BUCKET, getSupabase, throwDatabaseError } from '../../server/src/config/supabase';
import { applyPlan, runAs } from '../../server/src/services/content.service';
import { assetUploadUrl, createAsset } from '../../server/src/services/files.service';
import { profileResponse } from '../../server/src/types/auth.types';
import type { ProfileRow } from '../../server/src/types/database.types';
import { quizHash } from '../../src/core/hash';
import { checkUpload } from '../../src/core/uploadPolicy';
import { parseQuizzes, type WfQuiz } from '../../src/core/workflow/format';
import { toRow } from '../../src/data/http/rows';
import { snapshotFromRaw } from '../../src/data/http/snapshot';
import type { AIApplyJob, ContentBlock, Quiz, SubjectSnapshot, TreeNodeRow } from '../../src/types/schema';

const BOOK = 3;
const DIR = process.env.WW3_DIR ?? resolve('과목', '생명과학 NEW', 'Work', '맡김', '23_2026-12-13_WingWing3');
const KINDS = ['OX', '3지', '5지'] as const;
const write = process.argv.includes('--apply');
const chapters = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const db = getSupabase();

type Concept = { key: string; title: string; unit: string; facts: string[] };
const clean = (s: string) => s.normalize('NFKC').replace(/[^\p{L}\p{N}.]+/gu, '').toLowerCase();
const titleOf = (md: string) => md.match(/^\s*\*\*([^*]+)\*\*/)?.[1] ?? '';
const FIG = /!\[[^\]]*\]\(fig:([\w.-]+)\)/g;

/** 글자 2개씩 묶음의 겹침 비율 — 같은 단원 안 개념 고르기용(가볍게) */
function similar(a: string, b: string) {
  const grams = (s: string) => { const c = clean(s); const out = new Set<string>(); for (let i = 0; i < c.length - 1; i++) out.add(c.slice(i, i + 2)); return out; };
  const x = grams(a), y = grams(b);
  if (!x.size || !y.size) return 0;
  let hit = 0;
  for (const g of x) if (y.has(g)) hit++;
  return hit / Math.min(x.size, y.size);
}

function readChapter(ch: number) {
  const base = resolve(DIR, `${ch}장`);
  const concepts = JSON.parse(readFileSync(resolve(base, '개념표.json'), 'utf8')) as Concept[];
  const quizzes: WfQuiz[] = [];
  for (const kind of KINDS) {
    const path = resolve(base, '결과', `${kind}.md`);
    if (!existsSync(path)) throw Error(`${ch}장 ${kind}.md가 없습니다.`);
    const parsed = parseQuizzes(readFileSync(path, 'utf8'), `${ch}장/${kind}.md`);
    if (parsed.problems.length) throw Error(`${ch}장 ${kind}.md 형식: ${parsed.problems.slice(0, 3).map((p) => `${p.line}줄 ${p.message}`).join(' / ')}`);
    quizzes.push(...parsed.quizzes);
  }
  const files = new Map<string, string>();
  for (const sub of ['그림', '새그림']) {
    const d = resolve(base, sub);
    if (!existsSync(d)) continue;
    for (const f of readdirSync(d)) files.set(f.replace(/\.[^.]+$/, ''), resolve(d, f));
  }
  return { concepts, quizzes, files };
}

function chapterOf(node: TreeNodeRow) {
  return Number(node.label.match(/^(\d+)장(?:\s|$)/)?.[1]);
}

function prepare(snap: SubjectSnapshot, ch: number, src: ReturnType<typeof readChapter>, now: number) {
  const nodes = new Map(snap.nodes.map((n) => [n.id, n]));
  const rootOf = (id: string) => { let n = nodes.get(id); while (n?.parentId) n = nodes.get(n.parentId); return n; };
  const root = snap.nodes.find((n) => !n.parentId && chapterOf(n) === ch);
  if (!root) throw Error(`${snap.subject.name}에 ${ch}장이 없습니다.`);
  const units = snap.nodes.filter((n) => n.kind === 'unit' && rootOf(n.id)?.id === root.id);
  const blocks = snap.blocks.filter((b) => b.kind === 'concept' && rootOf(b.nodeId)?.id === root.id);
  const text = (b: ContentBlock) => snap.revisions[b.id]?.markdown ?? '';
  const byKey = new Map(blocks.filter((b) => b.itemKey).map((b) => [b.itemKey!, b]));
  const byTitle = new Map<string, ContentBlock[]>();
  for (const b of blocks) { const t = clean(titleOf(text(b))); if (t) byTitle.set(t, [...(byTitle.get(t) ?? []), b]); }

  // 개념 키 → (블록, 단원). 키가 같고 제목도 같아야 키로 잇는다(원래 생명과학 7~13장은 같은 키가 다른 개념)
  const link = new Map<string, { block?: ContentBlock; unit: TreeNodeRow; how: string }>();
  for (const c of src.concepts) {
    const k = byKey.get(c.key);
    if (k && clean(titleOf(text(k))) === clean(c.title)) { link.set(c.key, { block: k, unit: nodes.get(k.nodeId)!, how: '키' }); continue; }
    const t = byTitle.get(clean(c.title));
    if (t?.length === 1) { link.set(c.key, { block: t[0], unit: nodes.get(t[0]!.nodeId)!, how: '이름' }); continue; }
    const label = clean(c.unit.split(' › ').at(-1) ?? '');
    const unit = units.find((u) => clean(u.label) === label);
    const want = `${c.title} ${c.facts.slice(0, 2).join(' ')}`;
    const pick = (list: ContentBlock[]) => list.map((b) => ({ b, s: similar(want, text(b).slice(0, 400)) })).sort((x, y) => y.s - x.s)[0];
    if (unit) {
      const best = pick(blocks.filter((b) => b.nodeId === unit.id));
      if (process.env.WW3_DEBUG && best) console.log(c.key, c.title, '→', titleOf(text(best.b)), best.s.toFixed(2));
      // 같은 단원 안이면 점수가 낮아도 가장 비슷한 개념이 맞는 짝이었다(13장 0.12~0.33을 눈으로 대조, 2026-12-13)
      link.set(c.key, best ? { block: best.b, unit, how: '단원 안 비슷한 개념' } : { unit, how: '단원' });
      continue;
    }
    // 같은 이름 단원이 없으면(원래 생명과학 13장엔 '왜 중요한가?'가 없다) 장 전체에서 가장 비슷한 개념, 그것도 없으면 장의 첫 단원
    const best = pick(blocks);
    const first = [...units].sort((a, b) => (a.position < b.position ? -1 : 1)).find((u) => u.parentId === root.id) ?? units[0];
    if (best && best.s >= 0.35) link.set(c.key, { block: best.b, unit: nodes.get(best.b.nodeId)!, how: '장 안 비슷한 개념' });
    else if (first) link.set(c.key, { unit: first, how: '장 첫 단원' });
  }
  const unlinked = src.concepts.filter((c) => !link.has(c.key)).map((c) => `${c.key} ${c.title}`);

  // 이 장의 기존 WingWing III
  const unitIds = new Set(units.map((u) => u.id));
  const old = snap.quizzes.filter((q) => !q.retired && !q.authorId && q.source === 'ai' && (q.book ?? 1) === BOOK && unitIds.has(q.nodeId));
  const oldHash = new Set(old.map((q) => q.contentHash));
  const quizzes: Quiz[] = [];
  const keep = new Set<string>();
  const figs = new Set<string>();
  src.quizzes.forEach((q, i) => {
    const linked = q.keys.map((k) => link.get(k)).filter((x): x is NonNullable<typeof x> => !!x);
    if (!linked.length) throw Error(`${ch}장 ${q.line}줄: 개념 ${q.keys.join(' ')}을 ${snap.subject.name}에 이을 수 없습니다.`);
    const blockIds = [...new Set(linked.flatMap((l) => (l.block ? [l.block.id] : [])))];
    const coveredNodeIds = [...new Set(linked.map((l) => l.unit.id))];
    const reviewOf = (key: string | undefined) => (key ? link.get(key)?.block?.id : undefined);
    const choices = q.choices.map((c) => {
      const review = reviewOf(c.review ?? (c.answer ? undefined : q.keys[0]));
      return { text: c.text, explanation: c.explanation, ...(review ? { reviewBlockId: review } : {}) };
    });
    const answerIndex = q.choices.findIndex((c) => c.answer);
    const contentHash = quizHash({ question: q.question, choices, answerIndex });
    for (const m of `${q.question}\n${q.explanation ?? ''}\n${q.choices.map((c) => c.explanation).join('\n')}`.matchAll(FIG)) figs.add(m[1]!);
    if (oldHash.has(contentHash)) { keep.add(contentHash); return; }
    quizzes.push({
      id: randomUUID(), subjectId: snap.subject.id, nodeId: coveredNodeIds[0]!, coveredNodeIds, blockIds, format: q.format, source: 'ai',
      question: q.question, choices, answerIndex, ...(q.explanation ? { explanation: q.explanation } : {}), contentHash, retired: false,
      // 파일 순서(장 · OX → 3지 → 5지)대로 보이게 1ms씩
      createdAt: new Date(now + i).toISOString(), book: BOOK,
    });
  });
  const retire = old.filter((q) => !keep.has(q.contentHash) || quizzes.some((n) => n.contentHash === q.contentHash)).map((q) => q.id);
  const missingFigs = [...figs].filter((k) => !snap.assets.some((a) => a.key === k && !!a.storagePath));
  const how: Record<string, number> = {};
  for (const l of link.values()) how[l.how] = (how[l.how] ?? 0) + 1;
  return { quizzes, retire, keep: keep.size, missingFigs, figs: [...figs], unlinked, how };
}

async function upload(subjectId: string, user: Parameters<typeof assetUploadUrl>[1], key: string, path: string) {
  const name = path.split(/[\\/]/).pop()!;
  const ext = name.split('.').pop()!.toLowerCase();
  const type = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
  const file = new Blob([readFileSync(path)], { type });
  const mime = checkUpload(file, 'image', name);
  const slot = await assetUploadUrl(subjectId, user);
  const uploaded = await db.storage.from(BUCKET).uploadToSignedUrl(slot.path, slot.token, file, { contentType: mime });
  if (uploaded.error) throwDatabaseError(uploaded.error);
  await createAsset(subjectId, { id: slot.id, key }, user);
}

async function main() {
  if (!chapters.length) throw Error('장 번호를 주세요 (예: 18 17)');
  const sources = new Map(chapters.map((ch) => [ch, readChapter(ch)]));
  const { data, error } = await db.from('subjects').select('id,name,owner_id').eq('term_year', 2026).eq('term_season', 'fall').in('name', ['생명과학 NEW', '생명과학']);
  if (error || data?.length !== 2) throw Error('생명과학 과목 두 개를 찾을 수 없습니다.');
  for (const subject of data) {
    const profile = await db.from('profiles').select('*').eq('id', subject.owner_id).single();
    if (profile.error || !profile.data) throw Error(`${subject.name}의 과목 주인을 확인할 수 없습니다.`);
    const user = profileResponse(profile.data as ProfileRow, true, true);
    const read = async () => snapshotFromRaw(await runAs(user, 'get_snapshot', { p_subject_id: subject.id }) as Parameters<typeof snapshotFromRaw>[0]);
    let snap = await read();
    for (const ch of chapters) {
      const src = sources.get(ch)!;
      const now = Date.parse('2026-12-13T00:00:00Z') + ch * 100_000; // 장 순서대로 보이게
      const plan = prepare(snap, ch, src, now);
      const noFile = plan.missingFigs.filter((k) => !src.files.has(k));
      console.log(JSON.stringify({ 과목: subject.name, 장: ch, 넣기: plan.quizzes.length, 그대로: plan.keep, 숨기기: plan.retire.length, 개념잇기: plan.how, 못이음: plan.unlinked, 그림: plan.figs.length, 올릴그림: plan.missingFigs.length, 파일없음: noFile }));
      if (noFile.length) throw Error(`${subject.name} ${ch}장: 그림 파일이 없습니다 ${noFile.join(', ')}`);
      if (!write || (!plan.quizzes.length && !plan.retire.length)) continue;
      for (const key of plan.missingFigs) await upload(subject.id, user, key, src.files.get(key)!);
      const requestId = `wingwing3-${ch}-${new Date().toISOString().slice(0, 16)}`;
      const job: AIApplyJob = {
        id: randomUUID(), subjectId: subject.id, requestId, action: 'APPLY_TEXT',
        payload: { protocol: 'wingwing/1', action: 'APPLY_TEXT', requestId, mode: 'quiz', text: `WingWing III ${ch}장 (OX ${src.quizzes.filter((q) => q.format === 'ox').length} · 3지 · 5지)` },
        createdIds: { nodes: [], blocks: [], revisions: [], quizzes: plan.quizzes.map((q) => q.id), assets: [], retiredQuizzes: plan.retire },
        appliedAt: new Date().toISOString(),
      };
      await applyPlan(subject.id, { p: { job: toRow(job), nodes: [], blocks: [], revisions: [], quizzes: plan.quizzes.map(toRow), retire_quiz_ids: plan.retire, figure_keys: plan.missingFigs } }, user);
      const ids = plan.quizzes.map((q) => q.id);
      for (let i = 0; i < ids.length; i += 200) {
        const { error: e } = await db.from('quizzes').update({ book: BOOK }).in('id', ids.slice(i, i + 200)).eq('subject_id', subject.id);
        if (e) throwDatabaseError(e);
      }
      snap = await read();
      const check = prepare(snap, ch, src, now);
      const live = snap.quizzes.filter((q) => ids.includes(q.id) && !q.retired && q.book === BOOK).length;
      if (check.quizzes.length || check.retire.length || live !== ids.length) throw Error(`${subject.name} ${ch}장 반영 결과가 맞지 않습니다 (남은 ${check.quizzes.length} · 숨길 ${check.retire.length} · 확인 ${live}/${ids.length})`);
      console.log(JSON.stringify({ 과목: subject.name, 장: ch, 운영확인: `${live}문제 book ${BOOK}`, 숨김: plan.retire.length, 올린그림: plan.missingFigs.length }));
    }
  }
}

void main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : 'WingWing III 반영을 확인할 수 없습니다.');
  process.exitCode = 1;
});
