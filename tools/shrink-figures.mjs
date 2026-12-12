/**
 * 이미 올린 과목 그림을 줄인다: 긴 변 1600px, WebP (2026-12-01, 그림이 느렸다 — 생명과학 89장 55.8MB, 평균 627kB).
 * 사이트에서 올리는 그림은 브라우저가 올리기 전에 줄인다(src/data/http/shrinkImage.ts, 같은 규칙).
 * 이 도구는 그 밖의 길(server/scripts/workflow.ts가 올린 PNG 등)로 들어온 큰 그림을 한 번에 줄인다. 여러 번 돌려도 된다(이미 작은 것은 건너뜀).
 * WebP 만들기는 Playwright의 Chromium으로 한다 — 새 패키지 없이 브라우저와 같은 결과.
 * 원본은 덮어쓰기 전에 백업 폴더에 남긴다. 되돌리기: 백업 파일을 같은 경로로 다시 올리면 된다.
 *
 *   node --env-file=server/.env tools/shrink-figures.mjs            # 미리 보기 (아무것도 안 바꿈)
 *   node --env-file=server/.env tools/shrink-figures.mjs --apply    # 백업 후 덮어쓰기
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { chromium } from '@playwright/test';

const BUCKET = 'assets'; // server/src/config/supabase.ts의 BUCKET
const MAX_PX = 1600; // shrinkImage.ts의 FIG_MAX_PX와 같게
const SMALL = 200_000; // 이보다 작고 1600px 이하면 건너뜀
const apply = process.argv.includes('--apply');
const backupDir = join(process.env.FIG_BACKUP_DIR ?? 'C:/Dev/Web/WingWing-web-backups', `figures-${new Date().toISOString().slice(0, 10)}`);

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error('SUPABASE_URL · SUPABASE_SECRET_KEY가 없습니다 (node --env-file=server/.env)');
const db = createClient(url, key, { auth: { persistSession: false } });

// 한 번에 1000줄까지만 오니(Supabase 기본 한도) 끝까지 나눠 읽는다 — 안 그러면 최근에 올린 그림이 빠진다
const assets = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await db.from('assets').select('id, subject_id, key, storage_path').order('id').range(from, from + 999);
  if (error) throw error;
  assets.push(...data);
  if (data.length < 1000) break;
}
const targets = assets.filter((a) => a.storage_path && !a.storage_path.startsWith('data:'));

const browser = await chromium.launch();
const page = await browser.newPage();
let before = 0, after = 0, changed = 0;
try {
  for (const a of targets) {
    const got = await db.storage.from(BUCKET).download(a.storage_path);
    if (got.error) { console.log(`  건너뜀 ${a.key}: ${got.error.message}`); continue; }
    const bytes = Buffer.from(await got.data.arrayBuffer());
    const type = got.data.type;
    before += bytes.length;
    const out = await page.evaluate(async ({ b64, type, MAX_PX, SMALL }) => {
      const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type });
      if (type === 'image/gif') return null;
      const bmp = await createImageBitmap(blob);
      const scale = Math.min(1, MAX_PX / Math.max(bmp.width, bmp.height));
      if (scale === 1 && blob.size < SMALL) return null;
      if (scale === 1 && type === 'image/webp') return null; // 이미 줄인 WebP를 또 누르면 돌릴 때마다 화질만 깎인다
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * scale));
      c.height = Math.max(1, Math.round(bmp.height * scale));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const webp = await new Promise((r) => c.toBlob(r, 'image/webp', 0.85));
      if (!webp || webp.type !== 'image/webp' || webp.size >= blob.size * 0.9) return null; // 10% 넘게 줄 때만
      const buf = new Uint8Array(await webp.arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return { b64: btoa(s), w: c.width, h: c.height, from: `${bmp.width}x${bmp.height}` };
    }, { b64: bytes.toString('base64'), type, MAX_PX, SMALL });
    if (!out) { after += bytes.length; continue; }
    const small = Buffer.from(out.b64, 'base64');
    after += small.length;
    changed++;
    console.log(`  ${a.key}: ${(bytes.length / 1e3).toFixed(0)}kB ${out.from} → ${(small.length / 1e3).toFixed(0)}kB ${out.w}x${out.h}`);
    if (!apply) continue;
    const dir = join(backupDir, a.subject_id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${a.storage_path.split('/').pop()}${type === 'image/jpeg' ? '.jpg' : '.png'}`), bytes);
    const up = await db.storage.from(BUCKET).upload(a.storage_path, small, { contentType: 'image/webp', upsert: true });
    if (up.error) throw new Error(`올리기 실패 ${a.key}: ${up.error.message}`);
  }
} finally {
  await browser.close();
}
console.log(`${apply ? '바꿈' : '미리 보기'}: ${changed}/${targets.length}장, ${(before / 1e6).toFixed(1)}MB → ${(after / 1e6).toFixed(1)}MB${apply && changed ? ` · 원본 백업 ${backupDir}` : ''}`);
