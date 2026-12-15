/**
 * 보안 규칙 지킴이 (docs/SECURITY.md) — 코드 모양으로 잡을 수 있는 위반을 CI·npm run security:check에서 막는다.
 * 여기서 걸리면 규칙을 어긴 것이다. 정말 예외라면 이 파일의 ALLOW에 이유와 함께 적는다(Lead 확인).
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { UPLOAD_RULES as SERVER_RULES } from "../src/utils/uploadPolicy";

const ROOT = join(__dirname, "..", "..");
const CLIENT_SRC = join(ROOT, "src");
const CLIENT_POLICY = join(CLIENT_SRC, "core", "uploadPolicy.ts");
/** 브라우저 표는 다른 패키지(ESM)라 import 대신 글자에서 객체 부분만 꺼내 읽는다 — 그래서 그 파일의 표는 숫자·글자만 둔다 */
function clientRules(): unknown {
  const text = readFileSync(CLIENT_POLICY, "utf8");
  const body = /export const UPLOAD_RULES[^=]*=\s*(\{[\s\S]*?\r?\n\});/.exec(text)?.[1];
  if (!body) throw new Error("src/core/uploadPolicy.ts에서 UPLOAD_RULES를 찾지 못했습니다.");
  return new Function(`return (${body});`)();
}
function files(dir: string, ext: RegExp): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p, ext));
    else if (ext.test(name)) out.push(p);
  }
  return out;
}
const hasClient = existsSync(CLIENT_SRC);
const clientCode = hasClient ? files(CLIENT_SRC, /\.tsx?$/) : [];
const code = [...files(join(ROOT, "server", "src"), /\.ts$/), ...files(join(ROOT, "server", "scripts"), /\.ts$/), ...clientCode]
  .filter((p) => !/\.test\.tsx?$/.test(p));
const migrations = files(join(ROOT, "supabase", "migrations"), /\.sql$/).sort();
const ALLOW: Record<string, string> = {
  // "파일:줄 내용 일부": "이유"
};

function hits(paths: string[], pattern: RegExp) {
  const found: string[] = [];
  for (const p of paths) {
    readFileSync(p, "utf8").split("\n").forEach((line, i) => {
      if (pattern.test(line) && !Object.keys(ALLOW).some((k) => `${relative(ROOT, p)}:${line}`.includes(k)))
        found.push(`${relative(ROOT, p)}:${i + 1}  ${line.trim()}`);
    });
  }
  return found;
}

describe("1. SQL·필터 인젝션", () => {
  test("PostgREST 필터(.or·.filter·.not·.textSearch·.match)에 템플릿 문자열로 값을 이어 붙이지 않는다 — utils/filters.ts의 orEq를 쓴다", () => {
    expect(hits(code, /\.(or|filter|not|textSearch|match)\(\s*`[^`]*\$\{/)).toEqual([]);
    expect(hits(code, /\.(or|filter|not|textSearch)\(\s*["'][^"']*["']\s*\+/)).toEqual([]);
  });
  test("DB 함수의 동적 SQL은 format(%I·%L)·using으로만 — execute에 || 로 이어 붙이지 않는다", () => {
    expect(hits(migrations, /\bexecute\b[^;]*\|\|/i)).toEqual([]);
  });
});

describe("3. 비밀번호", () => {
  test("우리 DB에 비밀번호 칸을 만들지 않는다 (Supabase Auth가 bcrypt로 따로 보관한다)", () => {
    expect(hits(migrations, /\b(password|passwd|pwd)\w*\s+(text|varchar|character)/i)).toEqual([]);
  });
  test("요청 본문·비밀번호·토큰을 로그에 찍지 않는다", () => {
    expect(hits(code, /console\.(log|info|warn|error|debug)\([^)]*(req\.body|password|authorization|token)/i)).toEqual([]);
  });
  test("이메일·비밀번호 로그인을 되살리지 않는다 (구글만 — DECISIONS.md)", () => {
    expect(hits(code.filter((p) => !p.includes(`${join("server", "scripts")}`)), /signInWithPassword|auth\.signUp\(/)).toEqual([]);
  });
});

describe("4. 파일 업로드", () => {
  // 두 표의 비교는 클라이언트와 서버가 함께 있는 원본 저장소의 CI에서 실행한다.
  const comparePolicies = hasClient ? test : test.skip;
  comparePolicies("브라우저·서버 업로드 규칙 표가 같다", () => {
    expect(clientRules()).toEqual(SERVER_RULES);
  });
  test("업로드 URL을 만드는 서비스는 행 저장 전에 verifyUploaded를 부른다", () => {
    const makers = code.filter((p) => p.includes(join("server", "src", "services")) && readFileSync(p, "utf8").includes("createSignedUploadUrl"));
    expect(makers.length).toBeGreaterThan(0);
    for (const p of makers) expect(`${relative(ROOT, p)}: ${readFileSync(p, "utf8").includes("verifyUploaded(")}`).toBe(`${relative(ROOT, p)}: true`);
  });
  test("Storage 버킷의 마지막 허용 형식에 아무 파일(octet-stream)·SVG가 없다", () => {
    // 사용자가 올리는 버킷(assets)의 마지막 설정만 본다 — 관리자만 올리는 sounds(효과음 · 미리 만든 쌤 목소리)는 따로 바뀐다
    const sets = migrations.flatMap((p) => [...readFileSync(p, "utf8").matchAll(/allowed_mime_types\s*=\s*array\[([^\]]*)\][^;]*?where\s+id\s*=\s*'assets'/gi)].map((m) => m[1]!));
    const last = sets.at(-1) ?? "";
    expect(last).not.toBe("");
    expect(last).not.toMatch(/octet-stream|svg/);
    for (const mime of Object.values(SERVER_RULES).flatMap((r) => Object.keys(r.types))) expect(last).toContain(`'${mime}'`);
    // 다른 버킷도 아무 파일 · SVG는 받지 않는다
    const all = migrations.flatMap((p) => [...readFileSync(p, "utf8").matchAll(/allowed_mime_types\s*=\s*array\[([^\]]*)\][^;]*?where\s+id\s*=\s*'(\w+)'/gi)].map((m) => ({ id: m[2]!, mimes: m[1]! })));
    const lastBy = new Map(all.map((x) => [x.id, x.mimes]));
    for (const [id, mimes] of lastBy) expect(`${id}: ${mimes}`).not.toMatch(/octet-stream|svg/);
  });
  test("업로드할 때 형식을 octet-stream으로 뭉뚱그리지 않는다", () => {
    expect(hits(code, /contentType:\s*[^,}]*octet-stream/)).toEqual([]);
  });
});

describe("2. 무차별 대입·요청 제한", () => {
  test("app.ts에 전체 요청 제한과 trust proxy가 있다", () => {
    const app = readFileSync(join(ROOT, "server", "src", "app.ts"), "utf8");
    expect(app).toMatch(/app\.set\("trust proxy"/);
    expect(app).toMatch(/app\.use\("\/api", rateLimit\(/);
  });
  test("업로드 URL·열람 신청 경로에 limits.*가 붙어 있다", () => {
    const routes = files(join(ROOT, "server", "src", "routes"), /\.ts$/).map((p) => readFileSync(p, "utf8")).join("\n");
    for (const line of routes.split("\n").filter((l) => /upload-url|fill-url|router\.post\("\/", /.test(l))) expect(line).toMatch(/limits\.(upload|request)/);
  });
  test("▶ 이어서 저장 경로에 limits.save가 붙어 있다 (문제를 넘길 때마다 오는 저장)", () => {
    const routes = files(join(ROOT, "server", "src", "routes"), /\.ts$/).map((p) => readFileSync(p, "utf8")).join("\n");
    const saves = routes.split("\n").filter((l) => /\.put\("[^"]*\/resume\//.test(l));
    expect(saves.length).toBeGreaterThan(0);
    for (const line of saves) expect(line).toMatch(/limits\.save/);
  });
});

/**
 * 화면 CSP (vercel.json) — 로그인 토큰이 브라우저 저장소에 있어서, 끼어든 스크립트가 실행되면 토큰을 읽어 갈 수 있다.
 * 그래서 "우리 파일과 해시가 맞는 인라인 스크립트만 실행"을 배포 헤더로 강제한다.
 * vite 개발 서버에는 이 헤더가 없어 어긋나도 개발 중에는 안 보인다 → 여기서 잡는다.
 */
const VERCEL = join(ROOT, "vercel.json");
const INDEX_HTML = join(ROOT, "index.html");
type HeaderRule = { source: string; headers: { key: string; value: string }[] };
function cspHeader(key: string): string {
  const rules = (JSON.parse(readFileSync(VERCEL, "utf8")) as { headers?: HeaderRule[] }).headers ?? [];
  return rules.find((r) => r.source === "/(.*)")?.headers.find((h) => h.key.toLowerCase() === key)?.value ?? "";
}
const directive = (policy: string, name: string) =>
  policy.split(";").map((d) => d.trim()).find((d) => d.split(/\s+/)[0] === name)?.split(/\s+/).slice(1) ?? [];
/** 실행되는 인라인 스크립트의 해시 — 줄바꿈은 LF로 맞춘다(브라우저도 HTML을 읽을 때 그렇게 한다, 저장소·Vercel도 LF) */
function inlineScriptHashes(): string[] {
  const html = readFileSync(INDEX_HTML, "utf8").replace(/\r\n?/g, "\n");
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attrs]) => !/\bsrc\s*=/.test(attrs) && !/type\s*=\s*["']application\/(ld\+)?json["']/.test(attrs))
    .map(([, , body]) => `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);
}

(existsSync(VERCEL) && existsSync(INDEX_HTML) ? describe : describe.skip)("화면 CSP (vercel.json)", () => {
  const enforced = cspHeader("content-security-policy");
  const reportOnly = cspHeader("content-security-policy-report-only");

  test("스크립트 실행을 막는 정책이 강제로 걸려 있다 — 아무 인라인·eval을 허용하지 않는다", () => {
    const script = directive(enforced, "script-src");
    expect(script).toContain("'self'");
    for (const loose of ["'unsafe-inline'", "'unsafe-eval'", "*", "https:", "http:", "data:", "blob:"]) expect(script).not.toContain(loose);
    expect(directive(enforced, "object-src")).toEqual(["'none'"]);
    expect(directive(enforced, "base-uri")).toEqual(["'self'"]);
    expect(directive(enforced, "frame-ancestors")).toEqual(["'none'"]);
  });

  test("index.html의 인라인 스크립트 해시가 script-src에 있다 — 없으면 배포한 화면에서 그 스크립트가 실행되지 않는다", () => {
    const hashes = inlineScriptHashes();
    for (const [name, policy] of [["Content-Security-Policy", enforced], ["Content-Security-Policy-Report-Only", reportOnly]] as const) {
      const allowed = directive(policy, "script-src");
      const missing = hashes.filter((h) => !allowed.includes(h));
      // 여기서 걸리면: index.html의 인라인 스크립트를 고쳤거나 새로 넣은 것이다. 아래 해시를 vercel.json의 script-src에 넣는다(안 쓰는 옛 해시는 뺀다).
      expect({ header: name, "vercel.json script-src에 넣을 해시": missing }).toEqual({ header: name, "vercel.json script-src에 넣을 해시": [] });
      const stale = allowed.filter((s) => s.startsWith("'sha256-") && !hashes.includes(s));
      expect({ header: name, "이제 안 쓰는 해시": stale }).toEqual({ header: name, "이제 안 쓰는 해시": [] });
    }
  });

  test("'보고만' 정책은 강제 정책보다 느슨하지 않다 — 확인이 끝나면 이 값을 그대로 강제로 올릴 수 있게", () => {
    expect(directive(reportOnly, "default-src")).toEqual(["'self'"]);
    expect(directive(reportOnly, "script-src")).toEqual(directive(enforced, "script-src"));
    for (const name of ["worker-src", "object-src", "base-uri", "frame-ancestors"]) expect(directive(reportOnly, name)).toEqual(directive(enforced, name));
  });
});
