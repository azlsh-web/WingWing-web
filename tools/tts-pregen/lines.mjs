/**
 * 🎧 미리 만들 문장 뽑기 — 사이트 데이터를 로컬 앱(bio 모드)에 넣고, 듣기가 실제로 읽는 문장 · 목소리를 그대로 뽑는다.
 * 소리 열쇠가 "화면에 그려진 글자 그대로"라서 마크다운에서 따로 계산하지 않고 앱이 그린 화면에서 뽑는다(Listen.tsx의 __listenLines).
 * node tools/tts-pregen/lines.mjs <origin> <nodes.json> <blocks.json> <assets.json> <out.json>
 *   origin: npx vite --mode bio 로 띄운 주소. *.json: supabase db query 결과(읽기 전용, 아래 README의 쿼리)
 * 브릿지 · 구어체는 ⚙️에서 고른 쌤 목소리로 읽으므로 세 쌤을 다 뽑는다. 설명은 쓴 쌤 목소리 그대로.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { NEW_ID, seed } from './seed.mjs';

const [origin, nodesFile, blocksFile, assetsFile, outFile] = process.argv.slice(2);
const PETS = ['ttak', 'dajeong', 'yaya'];
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
page.setDefaultTimeout(300_000);
await seed(page, origin, nodesFile, blocksFile, assetsFile);
const seen = new Map();
const perPet = {};
const byPet = {};
let info;
// 화면은 ⚙️에서 고른 쌤의 설명만 그린다 — 쌤마다 골라 다시 열고 뽑는다
for (const pet of PETS) {
  await page.evaluate((p) => localStorage.setItem('wingwing:pet-voice', p), pet);
  await page.goto(`${origin}/#/?subject=${NEW_ID}`);
  await page.reload();
  try {
    await page.waitForFunction(() => typeof window.__listenLines === 'function' && document.querySelectorAll('[data-unit]').length > 0, null, { timeout: 60_000 });
  } catch (e) {
    await page.screenshot({ path: `${outFile}.fail.png` });
    console.log('과목 화면이 안 열림', await page.evaluate(() => ({ hash: location.hash, units: document.querySelectorAll('[data-unit]').length, listen: typeof window.__listenLines })));
    throw e;
  }
  // 그림 · 수식이 다 그려질 때까지: 문장 수가 두 번 연달아 같으면
  let prev = -1;
  for (;;) {
    await page.waitForTimeout(2000);
    const n = await page.evaluate((p) => window.__listenLines(p).length, pet);
    if (n === prev) break;
    prev = n;
  }
  info = await page.evaluate(() => ({ units: document.querySelectorAll('[data-unit]').length, missing: document.querySelectorAll('.ui-missing-figure').length }));
  const lines = await page.evaluate((p) => window.__listenLines(p), pet);
  perPet[pet] = { lines: lines.length, chars: lines.reduce((s, l) => s + l.text.length, 0) };
  for (const l of lines) if (!seen.has(`${l.speaker}|${l.text}`)) seen.set(`${l.speaker}|${l.text}`, { text: l.text, speaker: l.speaker });
  byPet[pet] = lines; // 쌤별 · 단원별 점검용(--by-pet)
}
const out = [...seen.values()];
writeFileSync(outFile, JSON.stringify(out));
writeFileSync(outFile.replace(/\.json$/, '.by-pet.json'), JSON.stringify(byPet));
const chars = out.reduce((s, l) => s + l.text.length, 0);
console.log(JSON.stringify({ ...info, perPet, unique: out.length, chars, hours_at_6cps: +(chars / 6 / 3600).toFixed(1) }));
await browser.close();
