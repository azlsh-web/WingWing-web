/**
 * 🎮 받은 게임 그림 자르기: 게임그림.py가 만든 폴더의 받은그림/시트NN.png · 배경N.png를
 * 목록.json의 키대로 잘라 잘린그림/<키>.webp로 만든다.
 *
 * - 시트: 칸 경계는 기대 위치 근처에서 가장 하얀 줄로 잡는다(Gemini가 칸을 조금씩 어긋나게 그려서).
 *   칸 둘레에서 이어진 흰 바탕만 투명하게 지우고(캐릭터 안의 흰색은 외곽선이 막아 남는다), 캐릭터에 맞춰 정사각형으로 자른다.
 * - 배경: 오른쪽 아래 Gemini 표시를 잘라 내고 1920×1080.
 * - 확인판.html: 잘린 그림을 키 · 이름과 함께 한 화면에(체크무늬 = 투명).
 * WebP는 Playwright Chromium 캔버스로 만든다 — 새 패키지 없이(tools/shrink-figures.mjs와 같은 방식).
 *
 *   node tools/workflow/게임그림자르기.mjs "과목/생명과학 NEW/Work/맡김/16_2026-12-09_게임그림"
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const dir = process.argv[2];
if (!dir) throw new Error('사용: node tools/workflow/게임그림자르기.mjs <게임그림 폴더>');
const listing = JSON.parse(readFileSync(join(dir, '목록.json'), 'utf8'));
const got = join(dir, '받은그림');
const out = join(dir, '잘린그림');
mkdirSync(out, { recursive: true });

const CHAR_PX = 512; // 캐릭터 한 장의 긴 변
const BG = { w: 1920, h: 1080, keep: 0.92 }; // 배경은 왼쪽 위 기준 92%만 남겨 오른쪽 아래 표시를 뺀다

// 이름(이모지 · 이름)을 게임.md에서 다시 읽지 않고 붙여넣을말.md의 번호 줄에서 가져온다
const names = new Map();
{
  const md = readFileSync(join(dir, '붙여넣을말.md'), 'utf8');
  let sheet = null;
  for (const line of md.split(/\r?\n/)) {
    const h = /^## (시트\d+)/.exec(line);
    if (h) { sheet = listing.시트.find((s) => s.파일 === h[1]); continue; }
    const m = /^(\d+)\. (.+?) — /.exec(line);
    if (sheet && m) names.set(sheet.키[Number(m[1]) - 1], m[2]);
  }
}

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id="c"></canvas>');

// 브라우저 안에서 도는 함수들 (문자열로 한 번 넣어 둔다)
await page.evaluate(() => {
  const load = (url) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = url; });
  const isPaper = (d, i) => { const r = d[i], g = d[i + 1], b = d[i + 2]; const lo = Math.min(r, g, b); return lo >= 226 && Math.max(r, g, b) - lo <= 20; };

  // 기대 경계 근처(±칸의 18%)에서 흰 바탕이 가장 많은 줄
  const splits = (data, w, h, n, vertical) => {
    const len = vertical ? w : h, other = vertical ? h : w, cell = len / n;
    const at = [0];
    for (let k = 1; k < n; k++) {
      let best = Math.round(k * cell), bestScore = -1;
      for (let p = Math.round(k * cell - cell * 0.18); p <= Math.round(k * cell + cell * 0.18); p++) {
        let white = 0;
        for (let q = 0; q < other; q += 2) { const x = vertical ? p : q, y = vertical ? q : p; if (isPaper(data, (y * w + x) * 4)) white++; }
        if (white > bestScore) { bestScore = white; best = p; }
      }
      at.push(best);
    }
    at.push(len);
    return at;
  };

  // 칸 하나: 둘레에서 이어진 흰 바탕을 투명하게 → 캐릭터 둘레로 정사각형 → px로 줄여 WebP
  const cutCell = (src, x0, y0, cw, ch, px) => {
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d'); g.drawImage(src, x0, y0, cw, ch, 0, 0, cw, ch);
    const img = g.getImageData(0, 0, cw, ch), d = img.data;
    const seen = new Uint8Array(cw * ch), stack = [];
    const push = (x, y) => { const j = y * cw + x; if (!seen[j] && isPaper(d, j * 4)) { seen[j] = 1; stack.push(j); } };
    for (let x = 0; x < cw; x++) { push(x, 0); push(x, ch - 1); }
    for (let y = 0; y < ch; y++) { push(0, y); push(cw - 1, y); }
    while (stack.length) {
      const j = stack.pop(), x = j % cw, y = (j / cw) | 0;
      d[j * 4 + 3] = 0;
      if (x > 0) push(x - 1, y); if (x < cw - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < ch - 1) push(x, y + 1);
    }
    // 지운 바탕에 닿은 밝은 테두리 픽셀은 반쯤 투명하게 (흰 테가 덜 보이게)
    for (let y = 1; y < ch - 1; y++) for (let x = 1; x < cw - 1; x++) {
      const j = y * cw + x;
      if (seen[j] || !(seen[j - 1] || seen[j + 1] || seen[j - cw] || seen[j + cw])) continue;
      const lo = Math.min(d[j * 4], d[j * 4 + 1], d[j * 4 + 2]);
      if (lo > 190) d[j * 4 + 3] = Math.round(255 * (255 - lo) / 65);
    }
    g.putImageData(img, 0, 0);
    // 캐릭터 상자: 불투명 픽셀이 3개 이상인 줄 · 칸만 (흩어진 점은 무시)
    const rows = new Array(ch).fill(0), cols = new Array(cw).fill(0);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3] > 40) { rows[y]++; cols[x]++; }
    const first = (a) => a.findIndex((v) => v >= 3), last = (a) => a.length - 1 - [...a].reverse().findIndex((v) => v >= 3);
    const top = first(rows), left = first(cols);
    if (top < 0 || left < 0) return { empty: true };
    const bw = last(cols) - left + 1, bh = last(rows) - top + 1;
    const side = Math.round(Math.max(bw, bh) * 1.06);
    const o = document.createElement('canvas'); o.width = px; o.height = px;
    const og = o.getContext('2d'); og.imageSmoothingQuality = 'high';
    const s = px / side;
    og.drawImage(c, left, top, bw, bh, (px - bw * s) / 2, (px - bh * s) / 2, bw * s, bh * s);
    // 칸 둘레에 캐릭터가 닿아 있으면(잘렸을 수 있음) 알린다
    // 칸 가장자리 줄에 불투명 픽셀이 길게(12개 이상) 있으면 캐릭터가 칸 밖으로 이어진 것 (몇 점은 옆 칸 그림자 · 잡티)
    const shadow = (i) => { const r = d[i], g = d[i + 1], b = d[i + 2], lo = Math.min(r, g, b); return lo > 150 && Math.max(r, g, b) - lo <= 24; }; // 발밑 옅은 회색 그림자
    const edge = (n, at) => { let k = 0; for (let i = 0; i < n; i++) { const j = at(i) * 4; if (d[j + 3] > 40 && !shadow(j)) k++; } return k; };
    const edges = [edge(cw, (i) => i), edge(cw, (i) => (ch - 1) * cw + i), edge(ch, (i) => i * cw), edge(ch, (i) => i * cw + cw - 1)];
    const touches = Math.max(...edges) >= 12 ? edges.join('/') : '';
    return { url: o.toDataURL('image/webp', 0.86), touches, fill: Math.round((bw * bh) / (cw * ch) * 100) };
  };

  window.cutSheet = async (url, cols, rows, px) => {
    const im = await load(url);
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const data = g.getImageData(0, 0, im.width, im.height).data;
    const xs = splits(data, im.width, im.height, cols, true), ys = splits(data, im.width, im.height, rows, false);
    const cells = [];
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) cells.push(cutCell(c, xs[k], ys[r], xs[k + 1] - xs[k], ys[r + 1] - ys[r], px));
    return cells;
  };

  window.cutBg = async (url, w, h, keep) => {
    const im = await load(url);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0, im.width * keep, im.height * keep, 0, 0, w, h);
    return c.toDataURL('image/webp', 0.82);
  };
});

const save = (key, url) => {
  const buf = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(join(out, `${key}.webp`), buf);
  return buf.length;
};
const pngUrl = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;

const report = [], missing = [];
let total = 0, count = 0;
for (const s of listing.시트) {
  const file = join(got, `${s.파일}.png`);
  if (!existsSync(file)) { missing.push(s.파일); continue; }
  const cells = await page.evaluate(([u, c, r, p]) => window.cutSheet(u, c, r, p), [pngUrl(file), s.가로, s.세로, CHAR_PX]);
  s.키.forEach((key, i) => {
    const cell = cells[i];
    if (!cell || cell.empty) { report.push({ key, sheet: s.파일, note: '빈 칸' }); return; }
    total += save(key, cell.url); count++;
    report.push({ key, sheet: s.파일, note: cell.touches ? `칸 밖으로 이어짐(위/아래/왼/오 ${cell.touches})` : '', fill: cell.fill });
  });
}
for (const b of listing.배경) {
  const file = join(got, `${b.파일}.png`);
  if (!existsSync(file)) { missing.push(b.파일); continue; }
  total += save(b.키, await page.evaluate(([u, w, h, k]) => window.cutBg(u, w, h, k), [pngUrl(file), BG.w, BG.h, BG.keep])); count++;
}
await browser.close();

// 확인판: 시트마다 한 줄 묶음, 체크무늬 위에 그림 · 키 · 이름, 문제 있는 칸은 빨간 글
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const html = [
  '<!doctype html><meta charset="utf-8"><title>게임 그림 확인판</title>',
  '<style>body{font:13px system-ui,sans-serif;margin:16px;background:#f4f1ea;color:#222}h2{margin:24px 0 8px}',
  '.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}',
  '.c{background:#fff;border-radius:8px;padding:6px;text-align:center}',
  '.c img{width:100%;aspect-ratio:1;background:repeating-conic-gradient(#e6e6e6 0 25%,#fff 0 50%) 0 0/16px 16px;border-radius:6px}',
  '.k{color:#777;font-size:11px}.bad{color:#c0392b}.bg img{width:100%;border-radius:8px}</style>',
  `<h1>🎮 게임 그림 ${count}장 (${(total / 1024 / 1024).toFixed(1)}MB)</h1>`,
];
for (const s of listing.시트) {
  html.push(`<h2>${s.파일}</h2><div class="g">`);
  for (const key of s.키) {
    const r = report.find((x) => x.key === key);
    html.push(`<div class="c"><img src="잘린그림/${key}.webp" alt=""><div>${esc(names.get(key) ?? '')}</div><div class="k">${key}</div>${r?.note ? `<div class="bad">${r.note}</div>` : ''}</div>`);
  }
  html.push('</div>');
}
html.push('<h2>배경</h2><div class="g bg" style="grid-template-columns:repeat(auto-fill,minmax(420px,1fr))">');
for (const b of listing.배경) html.push(`<div class="c"><img src="잘린그림/${b.키}.webp" alt=""><div class="k">${b.키}</div></div>`);
html.push('</div>');
writeFileSync(join(dir, '확인판.html'), html.join('\n'));

const flagged = report.filter((r) => r.note);
console.log(`잘린 그림 ${count}장 · ${(total / 1024 / 1024).toFixed(1)}MB → ${out}`);
if (missing.length) console.log(`받은 그림 없음: ${missing.join(', ')}`);
for (const r of flagged) console.log(`  ${r.sheet} ${r.key}: ${r.note}`);
console.log(`확인판: ${join(dir, '확인판.html')}`);
