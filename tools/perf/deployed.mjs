/**
 * 배포본에서 로그인 없이 보이는 것만 잰다 (GET만): 화면(Vercel) 조각 크기, 서버(Render) 응답 시간 · 압축 헤더.
 * node tools/perf/deployed.mjs
 */
import { get } from 'node:https';

const SITE = 'https://wingwing-web.vercel.app';

/** 압축을 풀지 않고 받은 크기를 그대로 센다 (fetch는 저절로 풀어 버린다) */
function raw(url, encoding = 'br, gzip', headers = {}) {
  return new Promise((resolve, reject) => {
    const t = performance.now();
    get(url, { headers: { 'Accept-Encoding': encoding, 'User-Agent': 'ww-perf', ...headers } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks), ms: Math.round(performance.now() - t) }));
    }).on('error', reject);
  });
}
const text = async (url) => (await raw(url, 'identity')).body.toString('utf8');

const html = await text(`${SITE}/`);
const first = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
const entry = first.find((p) => p.endsWith('.js'));
const js = await text(SITE + entry);
// 첫 화면이 import하는 조각까지 따라가 모든 파일 이름을 모은다
const all = new Set(first);
for (const m of js.matchAll(/["'](?:\.\/|\/?assets\/)([\w.-]+\.(?:js|css))["']/g)) all.add(`/assets/${m[1]}`);
let apiBase = '';
const rows = [];
for (const path of all) {
  const r = await raw(SITE + path);
  rows.push({ path, 처음: first.includes(path), 전송_kB: +(r.body.length / 1000).toFixed(1), 압축: r.headers['content-encoding'] ?? '없음', cache: r.headers['cache-control'], ms: r.ms });
  if (path.endsWith('.js')) {
    const src = await text(SITE + path);
    apiBase ||= src.match(/https:\/\/[\w.-]+\.onrender\.com/)?.[0] ?? '';
  }
}
rows.sort((a, b) => b.전송_kB - a.전송_kB);
console.log('— 첫 화면에 바로 받는 것');
console.table(rows.filter((r) => r.처음).map(({ path, 전송_kB, 압축, ms }) => ({ path, 전송_kB, 압축, ms })));
console.log('첫 화면 합 kB', +rows.filter((r) => r.처음).reduce((n, r) => n + r.전송_kB, 0).toFixed(1));
console.log('— 나중에 받는 조각 (큰 것 12)');
console.table(rows.filter((r) => !r.처음).slice(0, 12).map(({ path, 전송_kB, 압축 }) => ({ path, 전송_kB, 압축 })));
console.log('assets cache-control:', rows[0]?.cache);
console.log('API 주소:', apiBase || '못 찾음');
if (apiBase) {
  for (const path of ['/health', '/health', '/health', '/health/db', '/api/subjects']) {
    const r = await raw(apiBase + path, 'br, gzip', { Origin: SITE });
    const h = r.headers;
    console.log(path, r.status, `${r.ms}ms`, `${r.body.length}B`, `압축=${h['content-encoding'] ?? '없음'}`, `server=${h.server ?? '?'}`, `timing=${h['server-timing'] ?? '-'}`, `region=${h['rndr-id'] ? 'render' : '?'}`, `cf=${String(h['cf-ray'] ?? '-').split('-')[1] ?? '-'}`);
  }
}
