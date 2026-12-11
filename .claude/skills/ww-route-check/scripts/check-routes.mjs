#!/usr/bin/env node
// 서버 주소(라우트)를 코드에서 뽑아 세 가지와 견준다. 저장소 루트에서: node .claude/skills/ww-route-check/scripts/check-routes.mjs
//   1) 로그인 검사(isAuthenticated)가 붙었는가 — 안 붙은 주소가 허용 목록 밖이면 오류
//   2) docs/API.md 표에 있는가 — 없으면 오류
//   3) server/tests/api.test.ts의 주소 목록(401 · 403 자동 검사)에 있는가 — 없으면 알림(--strict면 오류)
// 읽기만 한다. 파일을 고치지 않는다.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const strict = process.argv.includes("--strict");
const read = (p) => readFileSync(join(root, p), "utf8");

// 로그인 없이 열려 있어도 되는 주소. 늘리려면 이유를 docs/API.md에 적는다
// 결제 웹훅은 토스페이먼츠가 부른다(로그인 없음) — 내용을 믿지 않고 토스에 다시 묻는다 (server/src/services/payment.service.ts)
const PUBLIC = new Set(["GET /health", "GET /api/auth/providers", "POST /api/billing/webhook"]);
const METHOD = /\.(get|post|put|patch|delete)\(\s*"([^"]+)"/g;

// ── 1. app.ts: 어느 라우터가 어느 주소 아래 붙는가
const app = read("server/src/app.ts");
const imports = new Map(); // 식별자 → 라우트 파일
for (const m of app.matchAll(/import\s+(\w+|\{[^}]+\})\s+from\s+"\.\/routes\/([\w-]+)\.routes"/g)) {
  const names = m[1].startsWith("{") ? m[1].slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean) : [m[1]];
  for (const name of names) imports.set(name, m[2]);
}
const mounts = []; // { prefix, name, file }
for (const m of app.matchAll(/app\.use\("(\/api\/[^"]+)",\s*(\w+)/g)) {
  const file = imports.get(m[2]);
  if (file) mounts.push({ prefix: m[1], name: m[2], file });
}

// ── 2. 라우트 파일: 메서드 · 경로 · 붙은 검사
const routes = []; // { method, path, auth, admin, file }
const add = (method, prefix, sub, args, base, file) => {
  const path = (prefix + (sub === "/" ? "" : sub)).replace(/\/+$/, "") || "/";
  const auth = base.auth || /isAuthenticated|\.\.\.guard/.test(args);
  const admin = base.admin || /requireAdmin/.test(args);
  routes.push({ method: method.toUpperCase(), path, auth, admin, file });
};
for (const m of app.matchAll(/app\.(get|post|put|patch|delete)\("([^"]+)"/g)) add(m[1], "", m[2], "", { auth: false, admin: false }, "app");

const filesSeen = new Set();
for (const { prefix, name, file } of mounts) {
  const src = read(`server/src/routes/${file}.routes.ts`);
  filesSeen.add(file);
  // (가) `export const xRouter = Router().post(...)` 꼴 — 이름으로 그 줄 묶음만 본다
  const named = src.match(new RegExp(`export const ${name}\\s*=\\s*Router\\(\\)([\\s\\S]*?)(?=\\nexport |$)`));
  if (named) {
    const guardAll = /const guard\s*=\s*\[[^\]]*isAuthenticated/.test(src);
    const body = named[1];
    const hits = [...body.matchAll(METHOD)];
    hits.forEach((h, i) => {
      const args = body.slice(h.index, hits[i + 1]?.index ?? body.length);
      const base = { auth: guardAll && /\.\.\.guard/.test(args), admin: false };
      add(h[1], prefix, h[2], args, base, file);
    });
    continue;
  }
  // (나) `const router = Router(); router.use(...); router.get(...)` 꼴 — 위에서 아래로 읽으며 router.use를 쌓는다
  const events = [
    ...[...src.matchAll(/router\.use\(([^)]*)\)/g)].map((m) => ({ at: m.index, use: m[1] })),
    ...[...src.matchAll(/router\.(get|post|put|patch|delete)\(\s*"([^"]+)"/g)].map((m) => ({ at: m.index, method: m[1], sub: m[2] })),
  ].sort((a, b) => a.at - b.at);
  const base = { auth: false, admin: false };
  events.forEach((e, i) => {
    if (e.use !== undefined) {
      if (/isAuthenticated/.test(e.use)) base.auth = true;
      if (/requireAdmin/.test(e.use)) base.admin = true;
      return;
    }
    const args = src.slice(e.at, events[i + 1]?.at ?? src.length);
    add(e.method, prefix, e.sub, args, { ...base }, file);
  });
}

// app.ts에 연결되지 않은 라우트 파일이 있으면 알린다 (만들어 놓고 안 붙인 경우)
const orphan = readdirSync(join(root, "server/src/routes"))
  .filter((f) => f.endsWith(".routes.ts"))
  .map((f) => f.replace(".routes.ts", ""))
  .filter((f) => !filesSeen.has(f));

// ── 3. 견주기
const doc = read("docs/API.md");
const inDoc = (path) => {
  if (doc.includes("`" + path + "`")) return true;
  // 표는 긴 주소를 한 번 쓰고 뒤는 `/끝부분`만 적는다 — 이름이 든 끝부분이 있으면 본 것으로 친다
  const segs = path.split("/").filter(Boolean);
  for (let k = segs.length - 1; k >= 1; k--) {
    const tail = segs.slice(-k);
    if (tail.every((s) => s.startsWith(":"))) continue;
    if (doc.includes("`/" + tail.join("/") + "`") || doc.includes("`…/" + tail.join("/") + "`")) return true;
  }
  return false;
};
const test = read("server/tests/api.test.ts");
const tested = [...test.matchAll(/\["(get|post|put|patch|delete)",\s*[`"]([^`"]+)[`"]\]/g)].map((m) => ({
  method: m[1].toUpperCase(),
  url: m[2].replace(/\$\{[^}]+\}/g, "x"),
}));
const toRegex = (path) => new RegExp("^" + path.replace(/:[A-Za-z]+/g, "[^/]+") + "$");
const inTest = (r) => tested.some((t) => t.method === r.method && toRegex(r.path).test(t.url));

const errors = [];
const notes = [];
for (const r of routes) {
  const key = `${r.method} ${r.path}`;
  if (!r.auth && !PUBLIC.has(key)) errors.push(`로그인 검사 없음: ${key} (server/src/routes/${r.file}.routes.ts)`);
  if (!inDoc(r.path)) errors.push(`docs/API.md 표에 없음: ${key}`);
  if (r.auth && !inTest(r)) notes.push(key);
}
for (const f of orphan) errors.push(`app.ts에 연결되지 않은 라우트 파일: server/src/routes/${f}.routes.ts`);

const count = (fn) => routes.filter(fn).length;
console.log(`주소 ${routes.length}개 — 로그인 없이 ${count((r) => !r.auth)} · 로그인 뒤 ${count((r) => r.auth && !r.admin)} · 관리자만 ${count((r) => r.admin)}`);
if (process.argv.includes("--list")) for (const r of routes) console.log(`  ${r.admin ? "관리자" : r.auth ? "로그인" : "없음  "}  ${r.method.padEnd(6)} ${r.path}`);
if (notes.length) {
  console.log(`\n알림 — server/tests/api.test.ts의 주소 목록(401 · 403 자동 검사)에 없는 주소 ${notes.length}개:`);
  for (const n of notes) console.log(`  ${n}`);
  console.log("  새로 더한 주소가 여기 있으면 adminRoutes · ownerRoutes · viewerRoutes 중 맞는 목록에 한 줄 넣는다.");
}
if (errors.length) {
  console.log(`\n오류 ${errors.length}개:`);
  for (const e of errors) console.log(`  ${e}`);
}
const failed = errors.length > 0 || (strict && notes.length > 0);
console.log(failed ? "\n결과: 고칠 것이 있다" : "\n결과: 통과");
process.exit(failed ? 1 : 0);
