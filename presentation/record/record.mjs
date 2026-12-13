// 발표용 루프 영상 녹화 — 브라우저 창을 띄워 놓고 손으로 조작하면, 그 구간만 잘라 media/에 넣는다.
//
//   node presentation/record/record.mjs --login            # 처음 한 번: 아주대 구글로 로그인 → .auth.json 저장
//   node presentation/record/record.mjs 04-pen-postit      # PC 한 편 (기본)
//   node presentation/record/record.mjs 04-pen-postit m    # 폰 한 편
//   node presentation/record/record.mjs --list             # 녹화할 목록과 이미 있는 파일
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
const AUTH = join(here, '.auth.json'); // .gitignore에 있다 — 로그인 정보라 절대 올리지 않는다
const TMP = join(here, '.tmp');
const SITE = process.env.WW_SITE ?? 'https://wingwing-web.vercel.app';

// SHOTLIST.md와 같은 목록. start = 녹화 창이 처음 여는 주소(거기서 손으로 옮겨 가도 된다).
const SHOTS = {
  // 발표 순서대로. 화면 확인은 SHOTLIST.md 의 "녹화 기준"을 따른다.
  '18-login': { start: '/', what: '첫 화면 → 아주대 구글 로그인 → 처음 한 번 뜨는 사용법 안내 넘기기' },
  '01-home': { start: '/', what: '홈: 이어서 공부하기 · 틀린 문제 수 · D-day 카드를 차례로 짚기' },
  '12-manage-calendar': { start: '/', what: '✎ 과목 관리 → 달력에서 하루 고르기: 수업 시간 · 휴강 · 보강 · 전사본 넣을 날 (저장은 하지 않아도 됨)' },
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
  '14-magic': { start: '/', what: '🪄 마술봉: 자료 넣기 → 만들기 진행 → 검사 → 반영 미리보기 (내 과목에서)', login: true },
  '17-share-group': { start: '/', what: '과목 판의 함께 만드는 사람 칸 · 👥 그룹 팝업 열기 (닉네임만 보임, 추가는 하지 않음)', login: true },
  '15-publish-admin': { start: '/', what: '공개 신청 → 관리자 화면에서 승인 → 🔍 검색해 담기. 남의 이름·메일이 보이지 않게', login: true },
  '13-ask-ai': { start: '/', what: '답을 확인한 문제에서 AI에게 물어보기 → 답 받기', login: true },
  '16-plans-pay': { start: '/#/plans', what: '요금제 → 플러스 고르기 → 토스 테스트 결제창까지 (카드 정보는 넣지 않음)', login: true },
};

const PC = { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 };
const PHONE = { ...devices['iPhone 13'] }; // 390x844, 터치 · 모바일 UA

const ask = (q) => new Promise((res) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.question(q, () => { rl.close(); res(); });
});
const hasFfmpeg = () => spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;

async function login() {
  const browser = await chromium.launch({ headless: false });
  const ctx = await browser.newContext(PC);
  const page = await ctx.newPage();
  await page.goto(SITE);
  await ask('브라우저 창에서 아주대 구글로 로그인하고, 홈이 보이면 여기서 Enter… ');
  await ctx.storageState({ path: AUTH });
  await browser.close();
  console.log(`로그인 상태를 저장했어요: ${AUTH} (저장소에는 올라가지 않아요)`);
}

async function record(shot, form) {
  const def = SHOTS[shot];
  if (!def) throw new Error(`모르는 이름: ${shot}. --list로 목록을 보세요.`);
  if (form === 'm' && def.pcOnly) console.log('(이 장면은 발표 화면에서 PC만 써요. 그래도 녹화합니다.)');
  const opts = form === 'm' ? PHONE : PC;
  const size = opts.viewport;
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  mkdirSync(MEDIA, { recursive: true });

  const browser = await chromium.launch({ headless: false });
  const ctx = await browser.newContext({
    ...opts,
    storageState: existsSync(AUTH) ? AUTH : undefined,
    recordVideo: { dir: TMP, size },
  });
  if (def.login && !existsSync(AUTH)) console.log('주의: 로그인이 필요한 장면이에요. 먼저 --login을 한 번 하세요.');
  const t0 = Date.now();
  const page = await ctx.newPage();
  await page.goto(SITE + def.start);
  console.log(`\n[${shot}-${form}] ${def.what}`);
  await ask('보여 줄 화면 앞까지 옮겨 놓고 Enter → 여기서부터 씁니다… ');
  const a = (Date.now() - t0) / 1000;
  await ask('조작이 끝나면 Enter (10~20초 정도가 루프로 보기 좋아요)… ');
  const b = (Date.now() - t0) / 1000;
  const video = page.video();
  await ctx.close();
  await browser.close();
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
    console.log(`${shot.padEnd(20)} PC:${mark('pc')}  폰:${d.pcOnly ? ' 안씀' : mark('m')}  ${d.login ? '[로그인] ' : ''}${d.what}`);
  }
}

const [arg, form = 'pc'] = process.argv.slice(2);
if (!arg || arg === '--list') list();
else if (arg === '--login') await login();
else await record(arg, form === 'm' || form === 'phone' ? 'm' : 'pc');
