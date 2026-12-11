#!/usr/bin/env node
// 화면 규칙 가운데 "기계로 찾을 수 있는 것"만 찾는다. 저장소 루트에서:
//   node .claude/skills/ww-check/scripts/check-ui.mjs            main과 달라진 줄만 (작업 중인 것 포함)
//   node .claude/skills/ww-check/scripts/check-ui.mjs <파일…>     고른 파일 전체
//   node .claude/skills/ww-check/scripts/check-ui.mjs --all       src 전체(예전 것까지 — 숫자만 보는 용도)
// 읽기만 한다. 고칠 줄이 있으면 종료 코드 1("살펴볼 곳"만 있으면 0). 판단이 필요한 규칙(상태 글자 · 중복 정보 · 쉬운 말)은 references/rules.md를 보고 사람 · 모델이 읽는다.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const args = process.argv.slice(2);
const all = args.includes("--all");
const picked = args.filter((a) => !a.startsWith("--"));

const git = (...a) => {
  try {
    return execFileSync("git", a, { cwd: root, encoding: "utf8" }).split("\n").map((s) => s.trim()).filter(Boolean);
  } catch {
    return [];
  }
};
const walk = (dir) =>
  readdirSync(join(root, dir)).flatMap((name) => {
    const p = `${dir}/${name}`;
    return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
  });

let files;
let base = null; // 바뀐 줄만 볼 때의 기준 커밋
if (picked.length) files = picked.map((p) => p.replace(/\\/g, "/"));
else if (all) files = walk("src");
else {
  base = git("merge-base", "HEAD", "main")[0] ?? "HEAD";
  files = [...new Set([
    ...git("diff", "--name-only", "HEAD"),
    ...git("diff", "--name-only", "--cached"),
    ...git("ls-files", "--others", "--exclude-standard"),
    ...(base ? git("diff", "--name-only", `${base}...HEAD`) : []),
  ])];
}
files = files.filter((f) => /^src\/.+\.(tsx|ts|css)$/.test(f) && !/\.test\.tsx?$/.test(f) && existsSync(join(root, f)));

// 기준 커밋에서 더해진 줄 번호만 (새 파일은 null = 전체)
const addedLines = (f) => {
  if (!base) return null;
  if (!git("ls-files", "--", f).length) return null;
  const lines = new Set();
  for (const h of git("diff", "-U0", base, "--", f)) {
    const m = h.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (!m) continue;
    const start = Number(m[1]);
    const n = m[2] === undefined ? 1 : Number(m[2]);
    for (let i = 0; i < n; i++) lines.add(start + i);
  }
  return lines;
};

// 규칙 번호는 references/rules.md의 번호와 같다. soft = 고칠 줄이 아니라 살펴볼 곳(색 점처럼 맞는 쓰임이 있다)
const RULES = [
  // onClick이 눌림을 막기만 하는 것(stopPropagation)은 누르는 요소가 아니라서 뺀다
  { n: 5, name: "클릭은 <button>", on: /\.tsx$/, find: /<(div|span|li|p|img|label)\b[^>]*\bonClick=(?!\{\((\w+)\)\s*=>\s*\2\.stopPropagation\(\)\})/ },
  { n: 6, name: "색은 tokens.css 변수만", on: /\.css$/, skip: /src\/ui\/tokens\.css$/, find: /(^|[\s:(,])#[0-9a-fA-F]{3,8}\b|\b(rgb|rgba|hsl|hsla)\(/ },
  { n: 4, name: "아이콘을 동그라미로 감싸지 않는다 (O△X 색 점 · 알림 점은 괜찮다)", on: /\.css$/, find: /border-radius:\s*50%/, soft: true },
  { n: 12, name: "any 금지", on: /\.tsx?$/, find: /:\s*any\b|\bas any\b|<any>/ },
  { n: 8, name: "UI는 useData()로만 (Supabase 직접 호출 금지)", on: /^src\/features\/.+\.tsx?$/, find: /from\s+['"][^'"]*(config\/supabase|@supabase\/)/ },
  { n: 13, name: "기다리는 자리는 스켈레톤", on: /\.tsx$/, skip: /src\/ui\/Skeleton\.tsx$/, find: /불러오는 중/ },
];

// 주석 안은 보지 않는다(한 줄 주석과 줄 안의 /* */만 — 여러 줄 주석은 블록 상태로 건너뛴다)
const strip = (line, state) => {
  let out = "";
  let i = 0;
  while (i < line.length) {
    if (state.block) {
      const end = line.indexOf("*/", i);
      if (end < 0) return out;
      state.block = false;
      i = end + 2;
      continue;
    }
    if (line.startsWith("/*", i)) {
      state.block = true;
      i += 2;
      continue;
    }
    if (line.startsWith("//", i) && !/https?:$/.test(line.slice(0, i))) return out;
    out += line[i++];
  }
  return out;
};

const found = [];
for (const f of files) {
  const rules = RULES.filter((r) => r.on.test(f) && !(r.skip && r.skip.test(f)));
  if (!rules.length) continue;
  const state = { block: false };
  const only = addedLines(f);
  readFileSync(join(root, f), "utf8").split("\n").forEach((raw, i) => {
    const line = strip(raw, state);
    if (!line.trim()) return;
    if (only && !only.has(i + 1)) return;
    if (/ww-check-ok/.test(raw)) return; // 일부러 둔 예외는 그 줄 끝에 `ww-check-ok: 이유`를 적는다
    for (const r of rules) if (r.find.test(line)) found.push({ f, line: i + 1, r, text: raw.trim().slice(0, 110) });
  });
}

console.log(`본 파일 ${files.length}개${all ? " (src 전체)" : picked.length ? " (고른 파일 전체)" : " (main과 달라진 줄만)"}`);
const byRule = new Map();
for (const x of found) byRule.set(x.r, [...(byRule.get(x.r) ?? []), x]);
for (const [r, list] of byRule) {
  console.log(`\n${r.soft ? "살펴볼 곳" : "고칠 곳"} · 규칙 ${r.n} — ${r.name}: ${list.length}곳`);
  for (const x of all ? list.slice(0, 5) : list) console.log(`  ${x.f}:${x.line}  ${x.text}`);
  if (all && list.length > 5) console.log(`  … 그 밖에 ${list.length - 5}곳`);
}
const hard = found.filter((x) => !x.r.soft).length;
console.log(found.length ? `\n결과: 고칠 곳 ${hard}개 · 살펴볼 곳 ${found.length - hard}개 (규칙 뜻과 예외는 references/rules.md)` : "\n결과: 기계가 찾는 규칙은 통과");
process.exit(hard ? 1 : 0);
