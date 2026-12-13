// 발표용 루프 영상 녹화 — 브라우저 창을 띄워 놓고 손으로 조작하면, 그 구간만 잘라 media/에 넣는다.
//
//   node presentation/record/record.mjs --list                  # 녹화할 목록 · 장면별 계정 · 이미 있는 파일
//   node presentation/record/record.mjs --wake                  # Render 서버 깨우기
//   node presentation/record/record.mjs --open user [m]         # 녹화 없이 그 계정 창 열기: 처음 로그인 · 미리 풀기 · 목소리 미리 받기
//   node presentation/record/record.mjs 04-pen-postit           # PC 한 편 (기본)
//   node presentation/record/record.mjs 04-pen-postit m         # 폰 한 편
//   node presentation/record/record.mjs 15-publish-admin --as admin   # 장면에 정한 계정 대신 다른 계정으로
//
// 계정마다 브라우저 프로필(record/.profile-<계정>)을 따로 둔다. 로그인 · 쌤 목소리 모델 · 미리 만든 소리가 남아서
// 매 편마다 다시 로그인하거나 목소리를 다시 받지 않는다. 계정: user(일반 학생) · admin(과목 주인 겸 관리자) · fresh(매번 빈 창, 로그인 장면용).
//
// 녹화 중 터미널에서: 첫 Enter = 여기서부터 쓰기, 두 번째 Enter = 끝. 그 사이만 잘라서 저장한다.
// ffmpeg가 있으면 <shot>-pc.mp4(소리 없음, 웹 재생용)로, 없으면 자르지 않은 .webm으로 둔다. 발표 화면은 둘 다 읽는다.
// 저장소에 이미 있는 @playwright/test를 쓴다. 브라우저가 없다고 나오면 `npx playwright install chromium` 한 번.
import { chromium, devices } from '@playwright/test';
import { existsSync, mkdirSync, renameSync, rmSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const here = dirname(fileURLToPath(import.meta.url));
const MEDIA = join(here, '..', 'media');
const profileDir = (as) => join(here, `.profile-${as}`); // .gitignore에 있다 — 로그인 정보라 절대 올리지 않는다
const ACCOUNTS = ['user', 'admin', 'fresh'];
const API = process.env.WW_API ?? 'https://wingwing-api.onrender.com';
const TMP = join(here, '.tmp');
const SITE = process.env.WW_SITE ?? 'https://wingwing-web.vercel.app';

// SHOTLIST.md와 같은 목록. start = 녹화 창이 처음 여는 주소(거기서 손으로 옮겨 가도 된다).
const SHOTS = {
  // 발표 순서대로. 화면 확인은 SHOTLIST.md 의 "녹화 기준"을 따른다.
  '18-login': { as: 'fresh', start: '/', what: '첫 화면 → 아주대 구글 로그인 → 처음 한 번 뜨는 사용법 안내 넘기기' },
  '01-home': { start: '/', what: '홈: 이어서 공부하기 · 틀린 문제 수 · D-day 카드를 차례로 짚기' },
  '12-manage-calendar': { as: 'admin', start: '/', what: '✎ 과목 관리 → 달력에서 하루 고르기: 수업 시간 · 휴강 · 보강 · 전사본 넣을 날 (저장은 하지 않아도 됨)' },
  '02-read': { start: '/', what: '생명과학 NEW → 개념 읽기: ☰ 목차로 한 절 이동, 개념 박스 스크롤, 출처 쪽 누르기' },
  '03-pet-listen': { start: '/', what: '개념 블록에서 펫쌤 설명 펼치기 → 🎧 듣기 누르기' },
  '04-pen-postit': { start: '/', what: '펜으로 한 줄 긋기 → 포스트잇 하나 붙이기 → ✏️ 내 화면에서 글 한 줄 고치기' },
  '05-cello': { start: '/', what: '셀로판지 켜기 → 가려진 낱말 눌러 보기' },
  '06-quiz': { start: '/', what: '문제집: OX 하나, 5지 하나 풀기 (하나는 일부러 틀리기)' },
  '07-wrong-to-concept': { start: '/', what: '틀린 문제 → "개념 보기"로 그 블록에 도착' },
  '11-star-myquiz': { start: '/', what: '★ 별표 달기 → ✍️ 내 문제 만들기 창 열기(저장하지 않음) → 🚩 신고 창 열기(보내지 않음)' },
  '08-review': { start: '/', what: '틀린 것 · ★만 거르기 → 다시 풀기. 폰은 같은 계정으로 이어서' },
  '09-explore-game': { start: '/', what: '🎮 탐험 맵 열기 → 맵에서 한 칸 이동 → 문제로 전투 한 번' },
  '10-theme-sound': { start: '/', what: '⚙ 테마 두세 개 바꿔 보기 → 배경 놀이 · 소리 켜기 (끝나면 원래 테마로)' },
  '14-magic': { as: 'admin', start: '/', what: '🪄 마술봉: 자료 넣기 → 만들기 진행 → 검사 → 반영 미리보기 (내 과목에서)' },
  '15-publish-request': { start: '/', what: '내 테스트 과목 → 공개 신청 누르기 → 신청됨 표시까지' },
  '15-publish-admin': { as: 'admin', start: '/', what: '관리자 화면에서 그 신청 승인 → 🔍 검색해 담기. 남의 이름·메일이 보이지 않게' },
  // 뺀 장면(P2, 사이트 화면에서 빠짐): '17-share-group' — 되살리면 { as: 'admin', start: '/', what: '함께 만드는 사람 칸 · 👥 그룹 팝업' }
  '13-ask-ai': { start: '/', what: '답을 확인한 문제에서 AI에게 물어보기 → 답 받기' },
  '16-plans-pay': { start: '/#/plans', what: '요금제 → 플러스 고르기 → 토스 테스트 결제창까지 (카드 정보는 넣지 않음)' },
};

const PC = { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 };
const PHONE = { ...devices['iPhone 13'] }; // 390x844, 터치 · 모바일 UA

const ask = (q) => new Promise((res) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.question(q, () => { rl.close(); res(); });
});
const hasFfmpeg = () => spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;

// Render 무료 서버는 한동안 안 쓰면 잠든다. 첫 요청이 30초~1분 걸려서 녹화 중에 빈 화면이 찍히지 않게 먼저 깨운다.
async function wake() {
  const t = Date.now();
  for (let i = 0; i < 12; i++) {
    try {
      const r = await fetch(`${API}/health`, { signal: AbortSignal.timeout(15000) });
      if (r.ok) { console.log(`서버 깨어 있음 (${((Date.now() - t) / 1000).toFixed(0)}초)`); return; }
    } catch { /* 잠에서 깨는 중 */ }
    await new Promise((res) => setTimeout(res, 5000));
  }
  console.log('주의: 서버가 1분 넘게 답하지 않아요. Render 상태를 확인하세요.');
}

/** 계정 프로필로 창을 연다. fresh는 매번 비운다. */
async function openCtx(as, form, extra = {}) {
  if (!ACCOUNTS.includes(as)) throw new Error(`모르는 계정: ${as} (user · admin · fresh)`);
  const dir = profileDir(as);
  if (as === 'fresh') rmSync(dir, { recursive: true, force: true });
  const opts = form === 'm' ? PHONE : PC;
  const { defaultBrowserType: _ignored, ...ctxOpts } = opts;
  return chromium.launchPersistentContext(dir, { headless: false, ...ctxOpts, ...extra });
}

async function open(as, form) {
  await wake();
  const ctx = await openCtx(as, form);
  const page = ctx.pages()[0] ?? await ctx.newPage();
  await page.goto(SITE);
  await ask(`[${as}-${form}] 창에서 준비(로그인 · 미리 풀기 · 목소리 받기)를 마치면 여기서 Enter… `);
  await ctx.close();
}

async function record(shot, form, as) {
  const def = SHOTS[shot];
  if (!def) throw new Error(`모르는 이름: ${shot}. --list로 목록을 보세요.`);
  if (form === 'm' && def.pcOnly) console.log('(이 장면은 발표 화면에서 PC만 써요. 그래도 녹화합니다.)');
  const size = (form === 'm' ? PHONE : PC).viewport;
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  mkdirSync(MEDIA, { recursive: true });

  const who = as ?? def.as ?? 'user';
  if (who !== 'fresh' && !existsSync(profileDir(who))) console.log(`주의: ${who} 계정 창이 처음이에요. 먼저 --open ${who} 로 로그인해 두세요.`);
  await wake();
  const ctx = await openCtx(who, form, { recordVideo: { dir: TMP, size } });
  const t0 = Date.now();
  const page = ctx.pages()[0] ?? await ctx.newPage();
  await page.goto(SITE + def.start);
  console.log(`\n[${shot}-${form} · ${who}] ${def.what}`);
  await ask('보여 줄 화면 앞까지 옮겨 놓고 Enter → 여기서부터 씁니다… ');
  const a = (Date.now() - t0) / 1000;
  await ask('조작이 끝나면 Enter (10~20초 정도가 루프로 보기 좋아요)… ');
  const b = (Date.now() - t0) / 1000;
  const video = page.video();
  await ctx.close();
  const raw = await video.path();

  const base = join(MEDIA, `${shot}-${form}`);
  if (hasFfmpeg()) {
    const out = `${base}.mp4`;
    const r = spawnSync('ffmpeg', ['-y', '-ss', a.toFixed(2), '-to', b.toFixed(2), '-i', raw,
      '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-preset', 'slow', '-movflags', '+faststart', out], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('ffmpeg 변환 실패 — 원본은 ' + raw);
    rmSync(`${base}.webm`, { force: true });
    console.log(`저장: ${out}  (${(b - a).toFixed(1)}초)`);
  } else {
    renameSync(raw, `${base}.webm`);
    console.log(`저장: ${base}.webm  (ffmpeg가 없어 자르지 않았어요. 앞 ${a.toFixed(1)}초는 이동 장면)`);
  }
  rmSync(TMP, { recursive: true, force: true });
}

function list() {
  const have = new Set(existsSync(MEDIA) ? readdirSync(MEDIA) : []);
  for (const [shot, d] of Object.entries(SHOTS)) {
    const mark = (f) => (['mp4', 'webm'].some((x) => have.has(`${shot}-${f}.${x}`)) ? '영상' : have.has(`${shot}-${f}.png`) ? '정지' : ' -- ');
    console.log(`${shot.padEnd(20)} PC:${mark('pc')}  폰:${d.pcOnly ? ' 안씀' : mark('m')}  [${d.as ?? 'user'}] ${d.what}`);
  }
}

const argv = process.argv.slice(2);
const asIdx = argv.indexOf('--as');
const asOpt = asIdx >= 0 ? argv.splice(asIdx, 2)[1] : undefined;
const [arg, second] = argv;
const formOf = (x) => (x === 'm' || x === 'phone' ? 'm' : 'pc');
if (!arg || arg === '--list') list();
else if (arg === '--wake') await wake();
else if (arg === '--open') await open(second ?? 'user', formOf(argv[2]));
else await record(arg, formOf(second), asOpt);
