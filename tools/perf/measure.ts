/**
 * 화면마다 처음 열 때 서버가 만드는 것의 크기 · 시간을 잰다. **읽기만 한다** (select · get_snapshot · 서명 URL 만들기).
 * 서버 서비스 함수를 그대로 부르므로 숫자는 "내 컴퓨터 → 서울 DB"다. 배포 서버(싱가포르 → 서울)는 왕복이 더 붙는다.
 *
 * node --env-file=C:/Dev/Web/WingWing-web/server/.env C:/Dev/Web/WingWing-web/server/node_modules/tsx/dist/cli.mjs tools/perf/measure.ts [횟수] [저장할 폴더]
 *
 * WW_SERVER_ROOT: 서버 코드와 그 node_modules가 있는 저장소 (worktree에는 server/node_modules가 없다).
 * 저장할 폴더를 주면 스냅숏 원문을 그 폴더에 둔다 — 사용자 기록이 섞이므로 저장소 밖(scratchpad)만 쓴다.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

type Row = Record<string, unknown>;
const ROOT = resolve(process.env.WW_SERVER_ROOT ?? 'C:/Dev/Web/WingWing-web');
const load = (path: string) => import(pathToFileURL(join(ROOT, path)).href);

const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v) ?? '', 'utf8');
const kB = (n: number) => +(n / 1000).toFixed(1);
/** Cloudflare가 동적 응답에 쓰는 정도(brotli 4) */
const br = (s: string) => brotliCompressSync(s, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }).length;
const gz = (s: string) => gzipSync(s, { level: 6 }).length;
const pack = (v: unknown) => { const s = JSON.stringify(v); return { kB: kB(Buffer.byteLength(s)), gzip_kB: kB(gz(s)), br_kB: kB(br(s)) }; };

async function timed<T>(fn: () => Promise<T>): Promise<{ ms: number; value: T }> {
  const t = performance.now();
  const value = await fn();
  return { ms: Math.round(performance.now() - t), value };
}
async function repeat<T>(times: number, fn: () => Promise<T>) {
  const ms: number[] = [];
  let value: T | undefined;
  for (let i = 0; i < times; i++) {
    const r = await timed(fn);
    ms.push(r.ms);
    value = r.value;
  }
  return { ms, value: value as T };
}

/** 칸마다 몇 바이트인가 (키 이름 · 따옴표까지 — 지우면 줄어드는 만큼) */
function columns(rows: Row[]) {
  const out: Record<string, number> = {};
  for (const r of rows) for (const [k, v] of Object.entries(r)) out[k] = (out[k] ?? 0) + Buffer.byteLength(`"${k}":${JSON.stringify(v)},`);
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, kB(n)]));
}

async function main() {
  const times = Number(process.argv[2] ?? 3);
  const outDir = process.argv[3];
  if (outDir) mkdirSync(outDir, { recursive: true });

  const { getSupabase } = await load('server/src/config/supabase.ts');
  const { profileResponse } = await load('server/src/types/auth.types.ts');
  const subjectsService = await load('server/src/services/subjects.service.ts');
  const { homeStats } = await load('server/src/services/home.service.ts');
  const records = await load('server/src/services/records.service.ts');
  const resume = await load('server/src/services/resume.service.ts');
  const { runAs } = await load('server/src/services/content.service.ts');
  const { signPaths, forgetSignedUrl } = await load('server/src/utils/signedUrls.ts');
  const db = getSupabase();

  const all = await db.from('subjects').select('id, name, owner_id, published');
  if (all.error) throw Error('과목 목록을 읽지 못했어요.');
  const subjects = all.data as { id: string; name: string; owner_id: string; published: boolean }[];
  const names = ['생명과학 NEW', '생명과학', '오픈소스SW입문'];
  const picked = names.map((n) => subjects.find((s) => s.name === n)).filter((s): s is (typeof subjects)[number] => !!s);
  const owner = await db.from('profiles').select('*').eq('id', picked[0]!.owner_id).single();
  const user = profileResponse(owner.data, true, true);
  const report: Record<string, unknown> = { 잰때: new Date().toISOString(), 횟수: times };

  // ── 홈
  const home: Record<string, unknown> = {};
  for (const [name, fn] of [
    ['GET /api/subjects', () => subjectsService.listSubjects(user)],
    ['GET /api/subjects/calendars', () => subjectsService.listCalendars(user)],
    ['GET /api/subjects/home-stats', () => homeStats(user, {})],
  ] as [string, () => Promise<unknown>][]) {
    const r = await repeat(times, fn);
    home[name] = { ms: r.ms, ...pack({ data: r.value }) };
  }
  report.홈 = home;

  // ── 과목
  const perSubject: Record<string, unknown> = {};
  for (const s of picked) {
    const out: Record<string, unknown> = {};
    // DB 함수만 (서버 ↔ DB)
    const raw = await repeat(times, () => runAs(user, 'get_snapshot', { p_subject_id: s.id }) as Promise<Record<string, unknown>>);
    // 서버 서비스 전체 (권한 확인 + 함수 + 작성자 닉네임)
    const svc = await repeat(times, () => subjectsService.getSnapshot(s.id, user) as Promise<Record<string, unknown>>);
    const snap = svc.value;
    const whole = JSON.stringify({ data: snap });
    out['GET snapshot'] = { db_ms: raw.ms, service_ms: svc.ms, ...pack({ data: snap }) };
    // 나눠 받기(20261214020000 적용 뒤): 과목 화면이 실제로 받는 두 응답
    if (subjectsService.getStudySnapshot) {
      try {
        const study = await repeat(times, () => subjectsService.getStudySnapshot(s.id, user) as Promise<unknown>);
        const bodies = await repeat(times, () => subjectsService.getQuizBodies(s.id, user) as Promise<unknown>);
        out['GET snapshot?view=study'] = { service_ms: study.ms, ...pack({ data: study.value }) };
        out['GET quizzes'] = { service_ms: bodies.ms, ...pack({ data: bodies.value }) };
      } catch (e) {
        out['나눠 받기'] = { 실패: e instanceof Error ? e.message : String(e) };
      }
    }
    const parse = await repeat(5, async () => JSON.parse(whole));
    out['브라우저 JSON.parse ms(PC)'] = parse.ms;
    out.표마다 = Object.fromEntries(Object.entries(snap).map(([k, v]) => [k, { 줄: Array.isArray(v) ? v.length : 1, ...pack(v) }]).sort((a, b) => (b[1] as { kB: number }).kB - (a[1] as { kB: number }).kB));
    out.칸마다_kB = Object.fromEntries(['quizzes', 'blocks', 'revisions', 'nodes', 'assets', 'materials', 'attempts'].map((k) => [k, columns((snap[k] ?? []) as Row[])]));
    const quizzes = (snap.quizzes ?? []) as Row[];
    const count = (key: (q: Row) => string) => quizzes.reduce<Record<string, { 문제: number; kB: number }>>((m, q) => {
      const k = key(q);
      m[k] ??= { 문제: 0, kB: 0 };
      m[k].문제++;
      m[k].kB = +(m[k].kB + bytes(q) / 1000).toFixed(1);
      return m;
    }, {});
    out.문제집마다 = count((q) => `${q.author_id ? '내·친구' : '공식'} / ${String(q.book ?? '(없음)')}${q.retired ? ' (retired)' : ''}`);
    // "처음 화면에 필요한 것만" 가정: 문제 · 풀이를 뺀 뼈대 / 문제를 요약 칸만 남긴 것
    const bone = { ...snap, quizzes: [], attempts: [], quiz_states: [], quiz_memos: [] };
    const SLIM = ['id', 'node_id', 'format', 'book', 'author_id', 'share', 'retired', 'content_hash', 'covered_node_ids', 'block_ids'];
    const slim = quizzes.map((q) => Object.fromEntries(SLIM.filter((k) => k in q).map((k) => [k, q[k]])));
    out['가정: 문제·풀이 뺀 뼈대'] = pack({ data: bone });
    out['가정: 문제 요약 칸만'] = { 칸: SLIM.filter((k) => quizzes[0] && k in quizzes[0]), ...pack(slim) };
    out['가정: 문제 본문만(요약 칸 뺌)'] = pack(quizzes.map((q) => Object.fromEntries(Object.entries(q).filter(([k]) => !SLIM.includes(k) || k === 'id'))));

    // 과목 화면이 스냅숏과 함께 부르는 것
    const also: Record<string, unknown> = {};
    for (const [name, fn] of [
      ['GET marks', () => records.listMarks(s.id, user)],
      ['GET notes', () => records.listNotes(s.id, user)],
      ['GET text-edits', () => records.listTextEdits(s.id, user)],
      ['GET resume', () => resume.listResume(s.id, user)],
    ] as [string, () => Promise<unknown>][]) {
      try {
        const r = await repeat(times, fn);
        also[name] = { ms: r.ms, 줄: Array.isArray(r.value) ? r.value.length : undefined, ...pack({ data: r.value }) };
      } catch (e) {
        also[name] = { 실패: e instanceof Error ? e.message : String(e) };
      }
    }
    // 그림 서명 URL: 과목을 열면 그림 전부를 300개씩 나눠 달라고 한다 (useAssetUrls)
    const paths = ((snap.assets ?? []) as Row[]).map((a) => String(a.storage_path ?? '')).filter((p) => p && !p.startsWith('data:'));
    const signMs: number[] = [];
    let signBytes = 0;
    let signGz = 0;
    for (let i = 0; i < paths.length; i += 300) {
      const part = paths.slice(i, i + 300);
      for (const p of part) forgetSignedUrl(p);
      const r = await timed(() => signPaths(part) as Promise<Map<string, string>>);
      signMs.push(r.ms);
      const body = JSON.stringify({ data: Object.fromEntries(r.value) });
      signBytes += Buffer.byteLength(body);
      signGz += br(body);
    }
    also['POST signed-urls (300개씩 차례로)'] = { 그림: paths.length, 요청: signMs.length, ms: signMs, 합_ms: signMs.reduce((a, b) => a + b, 0), kB: kB(signBytes), br_kB: kB(signGz) };
    out.함께_부르는_것 = also;
    perSubject[s.name] = out;
    if (outDir) writeFileSync(join(outDir, `snapshot-${picked.indexOf(s)}.json`), whole);
  }
  report.과목 = perSubject;
  console.log(JSON.stringify(report, null, 1));
  if (outDir) writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 1));
}
void main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
