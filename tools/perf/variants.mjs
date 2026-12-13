/**
 * get_snapshot을 고치면 DB 시간 · 크기가 얼마가 되는지 미리 재 본다 (EXPLAIN ANALYZE, 읽기 전용 — 함수는 바꾸지 않는다).
 * node tools/perf/variants.mjs "생명과학 NEW"
 *   now     지금 함수 본문 그대로 (값만 박음)
 *   covered 1단계 migration(20261214010000) 본문: covered_node_ids를 한 번에 모아 조인
 *   skeleton 위 + 문제는 요약 칸만 · 풀이 3종과 수업 기록 뺌 (과목 열기 첫 요청 후보)
 *   quizzes 나머지(문제 본문)만 — 문제집을 열 때 받는 것
 * WW_ONLY=now,covered 처럼 주면 그것만 잰다
 * WW_SAME=1 이면 재지 않고 now와 covered의 출력이 같은지(md5)만 본다
 */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const name = (process.argv[2] ?? '생명과학 NEW').replace(/'/g, "''");
const ROOT = process.env.WW_SERVER_ROOT ?? 'C:/Dev/Web/WingWing-web';
const migration = readFileSync(new URL('../../supabase/migrations/20261203090000_quiz_memos.sql', import.meta.url), 'utf8');
const start = migration.indexOf('select jsonb_build_object(');
const who = `(select owner_id from public.subjects where name = '${name}')`;
const now = migration.slice(start, migration.indexOf('$$;', start))
  .replace(/--[^\n]*\n/g, '\n')
  .replace(/auth\.uid\(\)/g, who)
  .replace('where s.id = p_subject_id', `where s.name = '${name}'`)
  .replace(/;\s*$/, '');

const SID = `(select id from public.subjects where name = '${name}')`;
const covered = `with cov as (select qn.quiz_id, jsonb_agg(qn.node_id order by qn.ord) ids from public.quiz_nodes qn join public.quizzes q on q.id = qn.quiz_id where q.subject_id = ${SID} group by qn.quiz_id)`;
// 1단계 migration의 본문 그대로 (값만 박음) — 동일성 검사가 실제로 올라갈 SQL을 본다
const next = readFileSync(new URL('../../supabase/migrations/20261214010000_snapshot_cov_cte.sql', import.meta.url), 'utf8');
const nextStart = next.indexOf('with cov as (');
const migrated = next.slice(nextStart, next.indexOf('$$;', nextStart))
  .replace(/--[^\n]*\n/g, '\n')
  .replace(/auth\.uid\(\)/g, who)
  .replace(/p_subject_id/g, SID)
  .replace(/;\s*$/, '');
const quizWhere = `q.subject_id = ${SID} and (q.author_id is null or q.share = 'shared' or q.author_id = ${who})`;
const slimRow = "jsonb_build_object('id', q.id, 'node_id', q.node_id, 'format', q.format, 'book', q.book, 'author_id', q.author_id, 'share', q.share, 'retired', q.retired, 'content_hash', q.content_hash, 'block_ids', q.block_ids, 'covered_node_ids', coalesce(cov.ids, '[]'::jsonb))";

const variants = {
  now,
  covered: migrated,
  // 요약 칸만 + 조인 한 번, 풀이 3종 · 수업 기록은 비움
  skeleton: `${covered} ${now
    .replace(/'quizzes', coalesce\(\([\s\S]*?\), '\[\]'::jsonb\),\s*'attempts'/, `'quizzes', coalesce((select jsonb_agg(${slimRow} order by q.created_at, q.id) from public.quizzes q left join cov on cov.quiz_id = q.id where ${quizWhere}), '[]'::jsonb), 'attempts'`)
    .replace(/'attempts', coalesce\(\([\s\S]*?\), '\[\]'::jsonb\),\s*'quiz_states'/, "'attempts', '[]'::jsonb, 'quiz_states'")
    .replace(/'quiz_states', coalesce\(\([\s\S]*?\), '\[\]'::jsonb\),\s*'quiz_memos'/, "'quiz_states', '[]'::jsonb, 'quiz_memos'")
    .replace(/'quiz_memos', coalesce\(\([\s\S]*?\), '\[\]'::jsonb\),\s*'lectures'/, "'quiz_memos', '[]'::jsonb, 'lectures'")
    .replace(/'lectures', coalesce\(\([\s\S]*?\), '\[\]'::jsonb\),\s*'class_events'/, "'lectures', '[]'::jsonb, 'class_events'")}`,
  quizzes: `${covered} select jsonb_agg(to_jsonb(q) || jsonb_build_object('covered_node_ids', coalesce(cov.ids, '[]'::jsonb)) order by q.created_at, q.id) from public.quizzes q left join cov on cov.quiz_id = q.id where ${quizWhere}`,
};

if (process.env.WW_SAME) {
  // 지금 본문과 covered 안의 출력이 글자까지 같은가 (md5)
  const hash = (sql) => { const file = join(tmpdir(), 'ww-perf-same.sql'); writeFileSync(file, sql); const out = execSync(`npx --no-install supabase db query --remote --read-only --workdir "${ROOT}" -f "${file}"`, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] }); return out.match(/"h": "([0-9a-f]{32})"/)?.[1]; };
  const wrap = (sql) => sql.replace(/(\)\s*\n\s*from public\.subjects s)/, ') as v\n  from public.subjects s');
  const a = hash(`with x as (${wrap(now)}) select md5(v::text) h from x`);
  const b = hash(`with x as (${wrap(migrated)}) select md5(v::text) h from x`);
  console.log(JSON.stringify({ now: a, covered: b, 같음: !!a && a === b }));
  process.exit(0);
}
for (const [key, sql] of Object.entries(variants)) {
  if (process.env.WW_ONLY && !process.env.WW_ONLY.split(',').includes(key)) continue;
  const file = join(tmpdir(), `ww-perf-${key}.sql`);
  writeFileSync(file, `explain (analyze, buffers, serialize) ${sql}`);
  const times = [];
  let out = '';
  for (let i = 0; i < 3; i++) {
    out = execSync(`npx --no-install supabase db query --remote --read-only --workdir "${ROOT}" -f "${file}"`, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] });
    times.push(Math.round(Number(out.match(/Execution Time: ([\d.]+)/)?.[1])));
  }
  const output = out.match(/Serialization: time=[\d.]+ ms\s+output=(\d+)kB/)?.[1];
  const temp = out.match(/temp read=(\d+) written=(\d+)/)?.[2] ?? '0';
  console.log(JSON.stringify({ 안: key, DB_ms: times, 결과_kB: Number(output), 임시파일_블록: Number(temp) }));
}
