// WingWing III 재료: 그림목록.json의 사이트 그림(kind 'site')을 생명과학 NEW 저장소에서 내려받는다 — 출제 세션이 그림을 직접 열어 보게.
// node --env-file=C:/Dev/Web/WingWing-web/server/.env tools/workflow/ww3_figures.mjs <맡김>/<장> [<맡김>/<장> …]
// 읽기만 한다(서비스 키로 storage download). 받은 파일은 git 제외(*.webp · *.png).
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const require = createRequire(resolve('server/package.json'));
const { createClient } = require('@supabase/supabase-js');
const db = createClient(process.env.SUPABASE_URL.trim(), process.env.SUPABASE_SECRET_KEY.trim(), { auth: { persistSession: false } });

const { data: subjects, error } = await db.from('subjects').select('id,name').eq('name', '생명과학 NEW').eq('term_year', 2026);
if (error || subjects?.length !== 1) throw Error('생명과학 NEW 과목을 찾을 수 없습니다.');
const subjectId = subjects[0].id;

for (const dir of process.argv.slice(2)) {
  const figs = JSON.parse(readFileSync(resolve(dir, '그림목록.json'), 'utf8'));
  const keys = figs.filter((f) => f.kind === 'site').map((f) => f.key);
  const { data: assets, error: e2 } = await db.from('assets').select('key,storage_path').eq('subject_id', subjectId).in('key', keys);
  if (e2) throw e2;
  const byKey = new Map(assets.map((a) => [a.key, a.storage_path]));
  let got = 0, skip = 0;
  const missing = [];
  await Promise.all(Array.from({ length: 8 }, async (_, w) => {
    for (let i = w; i < figs.length; i += 8) {
      const f = figs[i];
      if (f.kind !== 'site') continue;
      const path = byKey.get(f.key);
      if (!path) { missing.push(f.key); continue; }
      const out = resolve(dir, f.file);
      if (existsSync(out)) { skip++; continue; }
      const { data, error: e3 } = await db.storage.from('assets').download(path);
      if (e3) { missing.push(f.key); continue; }
      writeFileSync(out, Buffer.from(await data.arrayBuffer()));
      got++;
    }
  }));
  console.log(JSON.stringify({ dir, 받음: got, 이미있음: skip, 없음: missing }));
}
