import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });
test.describe.configure({ timeout: 55_000 });

const BIO = `http://127.0.0.1:${Number(process.env.PW_PORT ?? 5173) + 1}/`;
const firstBranch = '자연관에서 자연선택으로';
const map = (page: Page, chapter = 7) => page.getByRole('dialog', { name: `${chapter}장 개념 탐험 맵`, exact: true });
const overview = (page: Page) => page.getByRole('dialog', { name: '장 전체 지도' });
const reading = (page: Page) => page.getByRole('region', { name: '개념 본문' });
const quest = (page: Page) => map(page).getByRole('region', { name: '지금 할 일' });

async function openSubject(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('wingwing:home-tour-v1', '1');
    localStorage.setItem('wingwing:tour-v1', '1');
  });
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (tour) => {
    await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
  });
  await page.goto(BIO, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /생명과학 NEW 학습 시작/ }).click();
  await expect(page.locator('main[data-tour="read"]')).toBeVisible({ timeout: 20_000 });
  const news = page.getByRole('dialog', { name: '사용법 안내' });
  if (await news.waitFor({ timeout: 3500 }).then(() => true, () => false)) {
    await page.locator('.read h1').first().hover();
    await expect(news).toHaveCount(0);
  }
}

async function openMap(page: Page) {
  await openSubject(page);
  await page.getByRole('button', { name: '탐험 맵', exact: true }).click();
  await expect(map(page)).toBeVisible();
}

async function startExploring(page: Page) {
  await openMap(page);
  await map(page).getByRole('button', { name: '탐험 시작' }).click();
  await map(page).getByRole('button', { name: '전체 지도', exact: true }).click();
  await expect(overview(page)).toBeVisible();
}

async function openFirstBoard(page: Page) {
  await startExploring(page);
  await overview(page).getByRole('button', { name: firstBranch }).click();
  await overview(page).getByRole('button', { name: /^아리스토텔레스/ }).click();
  await expect(reading(page).getByRole('heading', { name: /^아리스토텔레스/ })).toBeVisible();
  await expect(map(page).locator('.iris-curtain')).toHaveCount(0);
}

test('장 안내를 끝내면 지금 할 일이 보이고 전체 지도에 7장의 네 갈림길이 열린다', async ({ page }) => {
  await openMap(page);
  await expect(map(page).getByRole('heading', { name: /^지구 위의 수많은 생물/ })).toBeVisible();
  await expect(map(page).getByRole('heading', { name: '탐험 흐름' })).toBeVisible();
  await map(page).getByRole('button', { name: '탐험 시작' }).click();
  await expect(quest(page)).toContainText('안내원 만나기');
  await map(page).getByRole('button', { name: '전체 지도', exact: true }).click();
  const guide = overview(page);
  await expect(guide.getByRole('heading', { name: '7장 · 전체 지도' })).toBeVisible();
  await expect(guide.getByRole('img')).toBeVisible();
  await expect(guide.getByText('개념 사이 연결')).toBeVisible();
  await expect(guide.getByRole('navigation').getByRole('button')).toHaveText([
    firstBranch,
    '진화를 뒷받침하는 증거',
    '개체군의 변이와 평형',
    '평형을 바꾸는 힘',
    '장 광장으로 이동',
  ]);
});

test('갈림길은 단원마다 개념을 보여 주고, 다른 구역의 관련 개념까지 양쪽으로 이어진다', async ({ page }) => {
  await startExploring(page);
  await overview(page).getByRole('button', { name: '개체군의 변이와 평형' }).click();
  await expect(overview(page).getByRole('heading', { name: /개체군 유전학/ })).toBeVisible();
  await overview(page).getByRole('button', { name: /^유전적 평형의 다섯 가지 조건/ }).click();
  await expect(reading(page).getByRole('heading', { name: /^유전적 평형의 다섯 가지 조건/ })).toBeVisible();
  await expect(reading(page).getByRole('heading', { name: '왜 배울까?' })).toBeVisible();
  await expect(map(page).locator('.iris-curtain')).toHaveCount(0);
  await reading(page).getByRole('button', { name: /소진화와 유전자형 빈도.*가정이 깨질 때/ }).click();
  await expect(reading(page).getByRole('heading', { name: /^소진화와 유전자형 빈도/ })).toBeVisible();
  await expect(map(page).locator('.iris-curtain')).toHaveCount(0);
  await reading(page).getByRole('button', { name: /유전적 평형의 다섯 가지 조건.*가정이 깨질 때/ }).click();
  await expect(reading(page).getByRole('heading', { name: /^유전적 평형의 다섯 가지 조건/ })).toBeVisible();
  await page.getByRole('button', { name: '맵으로', exact: true }).click();
  await expect(map(page).getByRole('button', { name: '전체 지도', exact: true })).toBeVisible();
});

test('주제별 길목으로 이동하고 다시 장 광장으로 돌아온다', async ({ page }) => {
  await startExploring(page);
  const branch = '평형을 바꾸는 힘';
  await overview(page).getByRole('button', { name: branch }).click();
  await overview(page).getByRole('button', { name: '이 구역에서 걷기' }).click();
  await expect(overview(page)).toBeHidden();
  await expect(map(page).getByRole('button', { name: branch, exact: true })).toBeInViewport();
  await map(page).getByRole('button', { name: '전체 지도', exact: true }).click();
  await overview(page).getByRole('button', { name: '장 광장으로 이동' }).click();
  await expect(overview(page)).toBeHidden();
  await expect(map(page).getByRole('button', { name: '전체 지도', exact: true })).toBeFocused();
});

test('전체 지도를 키보드로 열고 닫으면 조작이 맵으로 돌아온다', async ({ page }) => {
  await startExploring(page);
  const close = overview(page).getByRole('button', { name: '전체 지도 닫기' });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(overview(page).getByRole('button', { name: '장 광장으로 이동' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  const toggle = map(page).getByRole('button', { name: '전체 지도', exact: true });
  await expect(toggle).toBeFocused();
  await toggle.press('Enter');
  await expect(close).toBeFocused();
});

test('제공된 여섯 장에서 각자 다른 갈림길을 탐험한다', async ({ page }) => {
  test.setTimeout(85_000);
  await startExploring(page);
  await overview(page).getByRole('button', { name: '전체 지도 닫기' }).click();
  const chapters = [
    [7, firstBranch],
    [8, '종과 생식의 경계'],
    [9, '생명과 세포의 기원'],
    [12, '뉴런과 신호 전달'],
    [13, '환기와 기체교환'],
    [14, '장벽과 선천면역'],
  ] as const;
  let current = 7;
  await expect(map(page).getByRole('option')).toHaveText(chapters.map(([number]) => new RegExp(`^${number}장`)));
  for (const [number, branch] of chapters.slice(1)) {
    const select = map(page, current).getByLabel('챕터 선택');
    const id = await select.getByRole('option', { name: new RegExp(`^${number}장`) }).getAttribute('value');
    await select.selectOption(id!);
    await map(page, number).getByRole('button', { name: '탐험 시작' }).click();
    await map(page, number).getByRole('button', { name: '전체 지도', exact: true }).click();
    await expect(overview(page).getByRole('button', { name: branch, exact: true })).toBeVisible();
    if (number === 12) await expect(overview(page).getByRole('button', { name: /운동과 골격/ })).toHaveCount(0);
    await overview(page).getByRole('button', { name: '전체 지도 닫기' }).click();
    current = number;
  }
  await map(page, current).getByRole('button', { name: '탐험 나가기' }).click();
  await expect(page.locator('main[data-tour="read"]')).toBeVisible();
  await page.getByRole('button', { name: '탐험 맵', exact: true }).click();
  await expect(map(page, 14)).toBeVisible();
});

test('작은 화면에서 갈림길과 개념을 가로 스크롤 없이 고른다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await startExploring(page);
  const guide = overview(page);
  await expect(guide.getByRole('img')).toBeInViewport();
  expect(await guide.evaluate((panel) => panel.scrollWidth - panel.clientWidth)).toBeLessThanOrEqual(1);
  await guide.getByRole('button', { name: firstBranch }).click();
  await guide.getByRole('button', { name: /^다윈 이론의 네 가지 특징/ }).click();
  await expect(reading(page).getByRole('heading', { name: /^다윈 이론의 네 가지 특징/ })).toBeVisible();
  await expect(reading(page).getByRole('heading', { name: '1쪽 정리' })).toBeAttached();
});

test('게시판에서 연결된 개념을 읽고 나가도 탐험을 다시 열 수 있다', async ({ page }) => {
  await openFirstBoard(page);
  await reading(page).getByRole('button', { name: /자연신학.*고정된 자연관/ }).click();
  await expect(reading(page).getByRole('heading', { name: /^자연신학/ })).toBeVisible();
  await expect(map(page).locator('.iris-curtain')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await map(page).getByRole('button', { name: '탐험 나가기' }).click();
  await expect(page.locator('main[data-tour="read"]')).toBeVisible();
  await page.getByRole('button', { name: '탐험 맵', exact: true }).click();
  await expect(map(page)).toBeVisible();
  await expect(map(page).getByRole('button', { name: '전체 지도', exact: true })).toBeVisible();
});

test('시험에서 빠진 장과 하위 단원은 과목 목차와 필기에 표시되지 않는다', async ({ page }) => {
  await openSubject(page);
  await page.getByRole('navigation', { name: '학습 도구' }).getByRole('button', { name: '목차', exact: true }).click();
  const contents = page.getByRole('tree').first();
  await expect(contents.getByRole('button', { name: /^12장 신경계와 감각계/ })).toBeVisible();
  await expect(contents.getByRole('button', { name: /^(1[01]장|7\.2\.4|12\.4)/ })).toHaveCount(0);
  const notes = page.locator('main[data-tour="read"]');
  await expect(notes.getByText('내부 아가미와 역류교환', { exact: true })).toHaveCount(0);
  await expect(notes.getByText('곤충의 기관계', { exact: true })).toHaveCount(0);
});

async function followQuest(page: Page, action: string) {
  const controls = quest(page);
  const walk = controls.getByRole('button', { name: '목표로 이동' });
  if (await walk.isVisible()) await walk.click();
  await controls.getByRole('button', { name: action, exact: true }).click();
}

test('안내원과 게시판을 끝낼 때마다 맵에서 다음 목표를 찾아가고, 격파하면 도감에 모인다', async ({ page }) => {
  test.setTimeout(105_000);
  await openMap(page);
  await map(page).getByRole('button', { name: '탐험 시작' }).click();
  await expect(quest(page)).toContainText('안내원 만나기');
  await followQuest(page, '안내 듣기');
  await map(page).getByRole('button', { name: /안내 완료 · 맵으로/ }).click();
  await expect(quest(page)).toContainText('개념 게시판 읽기');
  await expect(quest(page)).toContainText('아리스토텔레스');
  await expect(reading(page)).toHaveCount(0);
  await followQuest(page, '게시판 열기');
  await reading(page).getByRole('button', { name: '읽기 완료 · 맵으로' }).click();
  const battle = page.getByRole('dialog', { name: /아리스토텔레스.*OX 대결/ });
  await expect(quest(page)).toContainText('개념 몹 OX 대결');
  await expect(quest(page)).toContainText('계단서열 석상');
  await expect(battle).toHaveCount(0);
  await followQuest(page, '대결 준비');
  await map(page).getByRole('button', { name: /^OX 대결/ }).click();
  await expect(battle.getByText('계단서열 석상', { exact: true }).first()).toBeVisible();
  await battle.getByRole('button', { name: '힌트 보기 (Space)' }).click();
  const hint = battle.getByRole('region', { name: '문제 힌트' });
  await expect(hint.locator('.fb-explain-body')).not.toHaveText('');
  await hint.getByRole('button', { name: /문제로 돌아가기/ }).click();

  const answers = await page.evaluate(async () => {
    const { bioNewSubject } = await import('/src/data/mock/bioFixture.ts');
    const { gameChapters } = await import('/src/features/subject/focus/game.ts');
    const { buildTopDownWorld } = await import('/src/features/subject/focus/battle/mapLayout.ts');
    const { resolveMobBattle } = await import('/src/features/subject/focus/battle/adapter.ts');
    const source = bioNewSubject('bio-quest-test');
    const revisions = Object.fromEntries(source.revisions.map((r) => [r.blockId, r]));
    const [chapter] = gameChapters({ ...source, revisions }, 'ttak');
    const world = buildTopDownWorld(chapter.number, chapter.title, chapter.units, new Set(chapter.quizzes.keys()), chapter.game);
    const first = world.boards[0];
    const target = world.mobs.find((mob) => mob.nodeId === first.nodeId);
    const config = resolveMobBattle(target, first, chapter.quizzes.get(first.nodeId) ?? []);
    return Object.fromEntries(config.questions.map((q) => [q.prompt, q.answer]));
  }) as Record<string, boolean>;

  const health = battle.getByRole('meter', { name: /보스 체력/ }).locator('.fb-hp-seg');
  await expect(health).toHaveCount(3);
  for (let hit = 0; hit < 3; hit++) {
    const question = battle.locator('.fb-boss-bubble .fb-bubble-text');
    await expect(question).toBeVisible();
    const answer = answers[await question.innerText()];
    expect(typeof answer).toBe('boolean');
    const arrow = battle.getByRole('button', { name: answer ? '왼쪽 레인으로 이동' : '오른쪽 레인으로 이동' });
    await arrow.click();
    await expect(battle.getByRole('button', { name: `${answer ? 'O' : 'X'}로 고르기 (Space)` })).toBeVisible();
    await arrow.click();
    const critical = battle.getByRole('button', { name: `${answer ? 'O' : 'X'} 크리티컬로 고르기 (Space)` });
    await critical.press('Enter');
    const feedback = battle.getByRole('region', { name: '문제 해설' });
    await expect(feedback.getByLabel(/정답 [OX].*맞힘/)).toBeVisible();
    await expect(feedback.locator('.fb-explain-body')).not.toHaveText('');
    await expect(health.nth(2 - hit)).toHaveClass(/is-empty/);
    if (hit < 2) await expect(health.first()).not.toHaveClass(/is-empty/);
    await feedback.getByRole('button', { name: hit < 2 ? /다음 문제/ : /결과 보기/ }).click();
  }
  await expect(battle.getByRole('heading', { name: '계단서열 석상의 표식' })).toBeVisible();
  await battle.getByRole('button', { name: /완료 · 맵으로/ }).click();
  await expect(quest(page)).toContainText('자연신학');
  await map(page).getByRole('button', { name: '전리품 도감', exact: true }).click();
  const collection = page.getByRole('dialog', { name: '전리품 도감', exact: true });
  await expect(collection.getByText(/^1\/\d+ 획득$/)).toBeVisible();
  await collection.getByRole('button', { name: /계단서열 석상의 표식/ }).click();
  await expect(collection.getByRole('heading', { name: '계단서열 석상의 표식' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(collection).toBeHidden();
  await expect(quest(page)).toContainText('개념 게시판 읽기');
});

test('도감에서 확인을 거쳐 이 브라우저의 탐험 기록만 초기화한다', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('wingwing:focus-maple:progress:v3', JSON.stringify({ clearedKeys: ['chapter:7'] }));
    localStorage.setItem('wingwing:focus-maple:progress:v2', '{}');
    localStorage.setItem('wingwing:focus-maple:pos:v3', '{}');
    localStorage.setItem('wingwing:focus-maple:q-history:v1', JSON.stringify({ mob: ['old-question'] }));
    localStorage.setItem('wingwing:focus-maple:memory:v1', '{}');
    localStorage.setItem('wingwing:focus-maple:daily:v1', '{}');
    localStorage.setItem('wingwing:focus-maple:mock:v1', '{"records":[]}');
    localStorage.setItem('wingwing.workbookPick.reset-check', '{}');
  });
  await openMap(page);
  await map(page).getByRole('button', { name: '탐험 시작' }).click();
  await map(page).getByRole('button', { name: '전리품 도감' }).click();
  const collection = page.getByRole('dialog', { name: '전리품 도감', exact: true });
  const confirm = page.getByRole('dialog', { name: '탐험 기록 초기화', exact: true });
  await expect(collection.getByText(/^1\/\d+ 획득$/)).toBeVisible();
  await collection.getByRole('button', { name: '탐험 기록 초기화' }).click();
  await confirm.getByRole('button', { name: '취소' }).click();
  await expect(collection.getByText(/^1\/\d+ 획득$/)).toBeVisible();
  await collection.getByRole('button', { name: '탐험 기록 초기화' }).click();
  await confirm.getByRole('button', { name: '초기화하고 다시 시작' }).click();
  await map(page).getByRole('button', { name: '탐험 시작' }).click();
  await expect(quest(page)).toContainText('안내원 만나기');
  await map(page).getByRole('button', { name: '전리품 도감' }).click();
  await expect(collection.getByText(/^0\/\d+ 획득$/)).toBeVisible();
  expect(await page.evaluate(() => ({
    adventureHistory: ['progress:v2', 'progress:v3', 'pos:v3', 'q-history:v1', 'memory:v1', 'daily:v1', 'mock:v1'].map((key) => localStorage.getItem(`wingwing:focus-maple:${key}`)),
    workbookPick: localStorage.getItem('wingwing.workbookPick.reset-check'),
  }))).toEqual({ adventureHistory: [null, null, null, null, null, null, null], workbookPick: '{}' });
});

/** 답 쪽 끝 레인(크리티컬)까지 가서 고른다 */
async function answerSure(battle: Locator, side: boolean) {
  const letter = side ? 'O' : 'X';
  const arrow = battle.getByRole('button', { name: side ? '왼쪽 레인으로 이동' : '오른쪽 레인으로 이동' });
  await arrow.click();
  await expect(battle.getByRole('button', { name: `${letter}로 고르기 (Space)` })).toBeVisible();
  await arrow.click();
  await battle.getByRole('button', { name: `${letter} 크리티컬로 고르기 (Space)` }).press('Enter');
}

/** 복습 창이 화면 밖으로 나가거나 옆으로 넘치지 않는다 (PC · 폰). inner = 창 안의 내용 칸, close = 닫기 버튼 이름 */
async function expectHubFits(page: Page, hub: Locator, inner = '.mm-review', close = '복습 닫기') {
  const size = page.viewportSize();
  const box = await hub.boundingBox();
  expect(size && box).toBeTruthy();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(size!.width + 1);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(size!.height + 1);
  expect(await hub.locator(inner).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(hub.getByRole('button', { name: close })).toBeInViewport();
}

/** 복습 창의 탭을 고른다 */
async function pickHubTab(hub: Locator, name: '오늘' | '기억 상태' | '시험 준비도') {
  const tab = hub.getByRole('tab', { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

test('복습 창: 오답 노트 문제를 다시 맞히면 노트에서 떼고, 확신하고 틀리면 착각으로 남긴다', async ({ page }) => {
  test.setTimeout(105_000);
  // 기록을 심으려면 개념 · 문제 id가 필요하다: 사이트를 한 번 열어 모의 데이터에서 읽고, 이 브라우저 저장소에 적는다
  await page.goto(BIO, { waitUntil: 'domcontentloaded' });
  const seed = await page.evaluate(async () => {
    const { bioNewSubject } = await import('/src/data/mock/bioFixture.ts');
    const { gameChapters } = await import('/src/features/subject/focus/game.ts');
    const { resolveReviewBattle } = await import('/src/features/subject/focus/battle/adapter.ts');
    const source = bioNewSubject('bio-review-test');
    const revisions = Object.fromEntries(source.revisions.map((r) => [r.blockId, r]));
    const [chapter] = gameChapters({ ...source, revisions }, 'ttak');
    const concepts = chapter.units.flatMap((unit) => unit.nodes)
      .filter((node) => !node.out)
      .map((node) => ({ node, quizzes: chapter.quizzes.get(node.id) ?? [], chapterNumber: chapter.number }))
      .filter((concept) => concept.quizzes.length > 0 || Boolean(concept.node.game?.ox.length))
      .slice(0, 3);
    const questions = concepts.map((concept) => resolveReviewBattle('probe', '복습', [concept])?.questions ?? []);
    const [first, second, third] = concepts.map((concept) => concept.node.id);
    const noted = questions[0][1];
    const now = Date.now();
    const HOUR = 3_600_000;
    const DAY = 24 * HOUR;
    const base = { misconception: false, seen: 3, right: 3, sure: 3, sureRight: 3, hints: 0, missed: [] };
    // 깬 개념 셋: ① 복습할 때 + 한 시간 전에 틀린 문제 하나 ② 사흘 뒤에 올 단단한 개념 ③ 기록 없이 깨 둔 개념 (첫 점검)
    localStorage.setItem('wingwing:focus-maple:progress:v3', JSON.stringify({ clearedKeys: [first, second, third].map((id) => `node:${id}`) }));
    localStorage.setItem('wingwing:focus-maple:memory:v1', JSON.stringify({
      [first]: { ...base, box: 2, dueAt: now - 1000, lastAt: now - DAY, missed: [noted.id], missedAt: { [noted.id]: now - HOUR } },
      [second]: { ...base, box: 4, dueAt: now + 3 * DAY, lastAt: now - DAY },
    }));
    const answers = Object.fromEntries([...questions[0], ...questions[2]].map((q) => [q.prompt, q.answer]));
    return { first, thirdTitle: concepts[2].node.title, notedPrompt: noted.prompt, answers };
  }) as { first: string; thirdTitle: string; notedPrompt: string; answers: Record<string, boolean> };

  await openMap(page);
  await map(page).getByRole('button', { name: '탐험 시작' }).click();
  await map(page).getByRole('button', { name: '복습 (지금 2개)', exact: true }).click();
  const hub = page.getByRole('dialog', { name: '복습', exact: true });
  // 처음에는 오늘 탭: 지금 복습할 개념과 오답 노트에 남은 문제를 한 줄씩 보여 준다
  const today = hub.getByRole('region', { name: '오늘 할 일' });
  await expect(hub.getByRole('tab', { name: '오늘', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(today.getByText('지금 2개', { exact: true })).toBeVisible();
  await expect(today.getByText('1문제 남음', { exact: true })).toBeVisible();
  await expect(today.getByRole('button', { name: '복습 시작 (지금 2개)' })).toBeVisible();
  await expectHubFits(page, hub);
  await pickHubTab(hub, '기억 상태');
  await expect(hub.getByText('지금 복습할 개념 2개')).toBeVisible();
  await expect(hub.getByText('오답 노트 1문제')).toBeVisible();
  await expect(hub.getByText(/방금 본/)).toHaveCount(0);
  await expect(hub.getByText('첫 점검')).toHaveCount(1);
  await expect(hub.getByRole('button', { name: '복습 시작 · 2문제' })).toBeVisible();
  await expectHubFits(page, hub);

  // 오답 노트 다시 풀기: 노트에 붙은 그 문제가 나오고, 한 시간 쉰 뒤라 힌트 없이 맞히면 떼어진다
  await hub.getByRole('button', { name: '틀린 문제 다시 풀기 · 1문제' }).click();
  const noteBattle = page.getByRole('dialog', { name: '오답 노트 다시 풀기 OX 대결', exact: true });
  await expect(noteBattle.locator('.fb-boss-bubble .fb-bubble-text')).toHaveText(seed.notedPrompt);
  await answerSure(noteBattle, seed.answers[seed.notedPrompt]);
  const noteFeedback = noteBattle.getByRole('region', { name: '문제 해설' });
  await expect(noteFeedback.getByLabel(/정답 [OX].*맞힘/)).toBeVisible();
  await expect(noteFeedback.locator('.fb-explain-memory')).toHaveText('오답 노트에 있던 문제를 맞혔어요. 노트에서 뗄게요.');
  await expect(noteFeedback.locator('.fb-explain-memory')).toBeInViewport();
  await noteFeedback.getByRole('button', { name: /결과 보기/ }).click();
  await expect(noteBattle.getByRole('region', { name: '기억 단계' })).toBeInViewport();
  await expect(noteBattle.getByRole('button', { name: /완료 · 맵으로/ })).toBeInViewport();
  await noteBattle.getByRole('button', { name: /완료 · 맵으로/ }).click();
  await expect(noteBattle).toHaveCount(0);
  expect(await page.evaluate((id) => {
    const saved = JSON.parse(localStorage.getItem('wingwing:focus-maple:memory:v1') ?? '{}')[id];
    return { box: saved?.box, missed: saved?.missed };
  }, seed.first)).toEqual({ box: 3, missed: [] });

  // 남은 한 개념(첫 점검)을 확신하고 틀린다: 착각으로 표시되고, 그 문제가 오답 노트에 붙는다
  await map(page).getByRole('button', { name: '복습 (지금 1개)', exact: true }).click();
  // 오늘 탭에 방금 한 일이 적힌다: 복습한 개념 하나, 오답 노트에서 뗀 문제 하나
  await expect(today.getByText('지금 1개 · 오늘 1개 했어요', { exact: true })).toBeVisible();
  await expect(today.getByText('남은 문제가 없어요 · 오늘 1문제 뗐어요', { exact: true })).toBeVisible();
  await pickHubTab(hub, '기억 상태');
  await expect(hub.getByText('지금 복습할 개념 1개')).toBeVisible();
  await expect(hub.locator('.mm-review-missed')).toHaveCount(0);
  await hub.getByRole('button', { name: '복습 시작 · 1문제' }).click();
  const dueBattle = page.getByRole('dialog', { name: '7장 복습 OX 대결', exact: true });
  const question = dueBattle.locator('.fb-boss-bubble .fb-bubble-text');
  await expect(question).toBeVisible();
  const wrongPrompt = (await question.innerText()).trim();
  const answer = seed.answers[wrongPrompt];
  expect(typeof answer).toBe('boolean');
  await answerSure(dueBattle, !answer);
  const dueFeedback = dueBattle.getByRole('region', { name: '문제 해설' });
  await expect(dueFeedback.getByLabel(/정답 [OX].*틀림/)).toBeVisible();
  await expect(dueFeedback.locator('.fb-explain-memory')).toHaveText('확신하고 틀린 개념이에요. 복습에서 가장 먼저 다시 물어볼게요. 문제는 게시판 오답 노트에 붙여 둘게요.');
  await dueBattle.getByRole('button', { name: '맵으로', exact: true }).click();
  await expect(dueBattle).toHaveCount(0);

  // 방금 틀린 개념은 10분 뒤에 다시 온다: 지금 복습할 건 없고, 오답 노트에는 '방금 본 문제'로 남는다
  await map(page).getByRole('button', { name: '복습', exact: true }).click();
  await expect(today.getByText('지금 복습할 개념이 없어요 · 오늘 2개 했어요', { exact: true })).toBeVisible();
  await expect(today.getByRole('button', { name: '오답 노트 다시 풀기 (1문제)' })).toBeVisible();
  await pickHubTab(hub, '기억 상태');
  await expect(hub.getByText('지금 복습할 개념이 없어요')).toBeVisible();
  await expect(hub.getByText(/다음 복습 \d+분 뒤/)).toBeVisible();
  await expect(hub.getByText('오답 노트 1문제')).toBeVisible();
  await expect(hub.getByText('방금 본 1문제는 본 지 10분이 지나야 떼어져요')).toBeVisible();
  await expect(hub.locator('.mm-review-tag.is-slip')).toHaveCount(1);
  await expectHubFits(page, hub);

  // 시험 준비도 탭: 장마다 막대가 있고, 방금 확신하고 틀린 개념이 점수를 가장 깎는 개념으로 올라온다
  await pickHubTab(hub, '시험 준비도');
  await expect(hub.getByText(/지금 시험을 보면 OX 문제의 약/)).toBeVisible();
  await expect(hub.getByRole('meter', { name: '7장 준비도' })).toBeVisible();
  await expect(hub.locator('.mm-ready-weak-row').first()).toContainText(seed.thirdTitle);
  await expectHubFits(page, hub);

  // 그 개념의 게시판에도 틀린 문제가 붙는다: 답은 접혀 있고, 펼치면 정답이 보인다
  await hub.getByRole('button', { name: `${seed.thirdTitle} 게시판 열기` }).click();
  await expect(hub).toBeHidden();
  const boardNote = reading(page).getByRole('region', { name: '전에 틀린 문제' });
  await expect(boardNote.locator('.board-missed-prompt')).toHaveText(wrongPrompt);
  const fold = boardNote.locator('details');
  await expect(fold).toHaveJSProperty('open', false);
  await fold.locator('summary').click();
  await expect(fold).toHaveJSProperty('open', true);
  await expect(fold.locator('strong').first()).toHaveText(answer ? 'O' : 'X');
});

test('백지 복습: 제목만 보고 적은 뒤 핵심 줄과 맞춰 스스로 채점하면 기억 단계에 남는다', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(BIO, { waitUntil: 'domcontentloaded' });
  const seed = await page.evaluate(async () => {
    const { bioNewSubject } = await import('/src/data/mock/bioFixture.ts');
    const { gameChapters } = await import('/src/features/subject/focus/game.ts');
    const source = bioNewSubject('bio-recall-test');
    const revisions = Object.fromEntries(source.revisions.map((r) => [r.blockId, r]));
    const [chapter] = gameChapters({ ...source, revisions }, 'ttak');
    const [first, second] = chapter.units.flatMap((unit) => unit.nodes)
      .filter((node) => !node.out && ((chapter.quizzes.get(node.id) ?? []).length > 0 || Boolean(node.game?.ox.length)));
    const now = Date.now();
    const DAY = 24 * 3_600_000;
    const base = { misconception: false, seen: 3, right: 3, sure: 3, sureRight: 3, hints: 0, missed: [] };
    // 깬 개념 둘, 모두 복습할 때가 됐다 (2단계)
    localStorage.setItem('wingwing:focus-maple:progress:v3', JSON.stringify({ clearedKeys: [first.id, second.id].map((id) => `node:${id}`) }));
    localStorage.setItem('wingwing:focus-maple:memory:v1', JSON.stringify({
      [first.id]: { ...base, box: 2, dueAt: now - 2000, lastAt: now - DAY },
      [second.id]: { ...base, box: 2, dueAt: now - 1000, lastAt: now - DAY },
    }));
    return { first: first.id, second: second.id, firstTitle: first.title, secondTitle: second.title };
  }) as { first: string; second: string; firstTitle: string; secondTitle: string };

  await openMap(page);
  await map(page).getByRole('button', { name: '탐험 시작' }).click();
  await map(page).getByRole('button', { name: '복습 (지금 2개)', exact: true }).click();
  const hub = page.getByRole('dialog', { name: '복습', exact: true });
  await hub.getByRole('button', { name: '백지 복습 시작' }).click();
  await expect(hub).toBeHidden();
  const sheet = page.getByRole('dialog', { name: '백지 복습', exact: true });

  // 개념 둘을 차례로: 첫 개념은 모두 떠올린 것으로, 둘째 개념은 하나도 못 떠올린 것으로 채점한다 (나오는 순서는 정해 두지 않는다)
  for (const turn of [1, 2]) {
    const write = sheet.getByRole('region', { name: '적기' });
    await expect(write.getByText(`${turn}/2`, { exact: true })).toBeVisible();
    const title = (await write.locator('.mm-recall-title').innerText()).trim();
    const isFirst = title.endsWith(seed.firstTitle);
    expect(isFirst || title.endsWith(seed.secondTitle)).toBe(true);
    // 적는 동안에는 핵심 줄이 보이지 않는다
    await expect(sheet.getByRole('checkbox')).toHaveCount(0);
    const input = write.getByRole('textbox');
    await expect(input).toBeFocused();
    if (isFirst) {
      await input.fill('기억나는 내용을 적어 봤어요');
      await write.getByRole('button', { name: '맞춰 보기', exact: true }).click();
    } else {
      await write.getByRole('button', { name: '하나도 안 떠올라요 · 맞춰 보기' }).click();
    }
    const check = sheet.getByRole('region', { name: '맞춰 보기' });
    const boxes = check.getByRole('checkbox');
    const total = await boxes.count();
    expect(total).toBeGreaterThan(0);
    if (isFirst) {
      await expect(check.getByText('기억나는 내용을 적어 봤어요')).toBeVisible();
      for (let index = 0; index < total; index += 1) await boxes.nth(index).check();
      await expect(check.getByText(`${total}/${total}`, { exact: true })).toBeVisible();
    }
    if (turn === 1) await expectHubFits(page, sheet, '.mm-recall', '백지 복습 닫기');
    await check.getByRole('button', { name: '채점 끝' }).click();
  }

  // 결과: 모두 떠올린 개념은 한 단계 오르고, 못 떠올린 개념은 1단계로 돌아가 빠뜨린 줄을 보여 준다
  const result = sheet.getByRole('region', { name: '결과' });
  await expect(result.locator('.mm-recall-result')).toHaveCount(2);
  await expect(result.getByText('빠뜨린 줄', { exact: true })).toHaveCount(1);
  await expect(result.getByText('빠뜨린 줄은 게시판에서 다시 읽고, 다음 복습 때 한 번 더 적어 보세요.')).toBeVisible();
  await expectHubFits(page, sheet, '.mm-recall', '백지 복습 닫기');
  expect(await page.evaluate(({ first, second }) => {
    const book = JSON.parse(localStorage.getItem('wingwing:focus-maple:memory:v1') ?? '{}');
    const days = Object.values(JSON.parse(localStorage.getItem('wingwing:focus-maple:daily:v1') ?? '{}')) as { recalled: string[] }[];
    return { first: book[first]?.box, second: book[second]?.box, recalled: days.flatMap((day) => day.recalled).sort() };
  }, seed)).toEqual({ first: 3, second: 1, recalled: [seed.first, seed.second].sort() });

  // 빠뜨린 개념의 게시판을 바로 연다
  await result.getByRole('button', { name: `${seed.secondTitle} 게시판 열기` }).click();
  await expect(sheet).toBeHidden();
  await expect(reading(page)).toBeVisible();
});

test('모의고사: 힌트 없이 끝까지 풀고 내면 점수 · 기억 단계 · 오답 노트에 남고, 약점 요약지에서 약한 개념을 본다', async ({ page }) => {
  test.setTimeout(105_000);
  await page.goto(BIO, { waitUntil: 'domcontentloaded' });
  const seed = await page.evaluate(async () => {
    const { bioNewSubject } = await import('/src/data/mock/bioFixture.ts');
    const { gameChapters } = await import('/src/features/subject/focus/game.ts');
    const source = bioNewSubject('bio-mock-test');
    const revisions = Object.fromEntries(source.revisions.map((r) => [r.blockId, r]));
    const [chapter] = gameChapters({ ...source, revisions }, 'ttak');
    const [first, second] = chapter.units.flatMap((unit) => unit.nodes)
      .filter((node) => !node.out && ((chapter.quizzes.get(node.id) ?? []).length > 0 || Boolean(node.game?.ox.length)));
    const now = Date.now();
    const DAY = 24 * 3_600_000;
    const base = { misconception: false, seen: 3, right: 3, sure: 3, sureRight: 3, hints: 0, missed: [] };
    // 깬 개념 둘, 모두 복습할 때가 됐다 (2단계)
    localStorage.setItem('wingwing:focus-maple:progress:v3', JSON.stringify({ clearedKeys: [first.id, second.id].map((id) => `node:${id}`) }));
    localStorage.setItem('wingwing:focus-maple:memory:v1', JSON.stringify({
      [first.id]: { ...base, box: 2, dueAt: now - 2000, lastAt: now - DAY },
      [second.id]: { ...base, box: 2, dueAt: now - 1000, lastAt: now - DAY },
    }));
    return { first: first.id, second: second.id, firstTitle: first.title, chapter: chapter.number, seededAt: now };
  }) as { first: string; second: string; firstTitle: string; chapter: number; seededAt: number };

  await openMap(page);
  await map(page).getByRole('button', { name: '탐험 시작' }).click();
  await map(page).getByRole('button', { name: '복습 (지금 2개)', exact: true }).click();
  const hub = page.getByRole('dialog', { name: '복습', exact: true });
  // 오늘 탭 아래: 최근 2주 기록 (아직 한 일이 없다)
  const activity = hub.getByRole('region', { name: '공부 기록' });
  await expect(activity.getByRole('listitem')).toHaveCount(14);
  await expect(activity.getByText('최근 7일 동안 남은 기록이 없어요.')).toBeVisible();
  await expectHubFits(page, hub);

  await pickHubTab(hub, '시험 준비도');
  const tryout = hub.getByRole('region', { name: '시험 직전 점검' });
  await tryout.getByRole('button', { name: '모의고사 보기' }).click();
  await expect(hub).toBeHidden();
  const exam = page.getByRole('dialog', { name: '모의고사', exact: true });

  // 시작: 만난 개념이 둘뿐이라 전체 범위로 열린다. 만난 개념만으로 바꾸면 두 문제가 된다
  const start = exam.getByRole('region', { name: '시작' });
  await expect(start.getByRole('radio', { name: /^시험 범위 전체/ })).toBeChecked();
  await start.getByRole('radio', { name: '만난 개념만 (2개)' }).check();
  await expect(start.getByRole('radio', { name: '2문제 (전부)' })).toBeChecked();
  await expect(start.getByText('제한 시간 1:00 · 문제당 30초')).toBeVisible();
  await expectHubFits(page, exam, '.mm-mock', '모의고사 닫기');
  await start.getByRole('button', { name: '시작', exact: true }).click();

  // 풀기: 첫 문제는 확신하고 O, 둘째 문제는 자신 없이 X. 푸는 동안에는 해설도 게시판 버튼도 없다
  const paper = exam.getByRole('region', { name: '풀기' });
  await expect(paper.getByRole('timer')).toBeVisible();
  await expect(paper.getByRole('button', { name: /게시판 열기/ })).toHaveCount(0);
  await paper.getByRole('button', { name: 'O', exact: true }).click();
  await expect(paper.getByRole('button', { name: '1번 문제, 답함' })).toBeVisible();
  await paper.getByRole('button', { name: '다음', exact: true }).click();
  await expect(paper.getByRole('button', { name: '2번 문제, 안 품' })).toHaveAttribute('aria-current', 'true');
  await paper.getByRole('button', { name: 'X', exact: true }).click();
  await paper.getByRole('button', { name: '자신 없어요' }).click();
  await expect(paper.getByRole('button', { name: '자신 없어요' })).toHaveAttribute('aria-pressed', 'true');
  await expectHubFits(page, exam, '.mm-mock', '모의고사 닫기');

  // 풀다가 Esc를 눌러도 바로 닫히지 않고 한 번 묻는다
  await page.keyboard.press('Escape');
  await expect(paper.getByText('지금 닫으면 이번 모의고사는 기록되지 않아요.')).toBeVisible();
  await expect(exam).toBeVisible();
  await paper.getByRole('button', { name: '계속 풀기' }).click();
  await expect(paper.getByText('답한 문제 2/2')).toBeVisible();
  await paper.getByRole('button', { name: '제출', exact: true }).click();

  // 결과: 점수가 기록에 남고, 맞힌 개념은 단계를 지키거나 오르고 틀린 개념은 1단계로 돌아가 오답 노트에 붙는다
  const result = exam.getByRole('region', { name: '결과' });
  await expect(result.locator('.mm-mock-score')).toBeVisible();
  const saved = await page.evaluate(({ first, second }) => {
    const log = JSON.parse(localStorage.getItem('wingwing:focus-maple:mock:v1') ?? '{}') as { records?: { total: number; right: number; scope: string; estimate?: number }[] };
    const book = JSON.parse(localStorage.getItem('wingwing:focus-maple:memory:v1') ?? '{}') as Record<string, { box: number; lastAt: number; missed: string[] }>;
    const days = Object.values(JSON.parse(localStorage.getItem('wingwing:focus-maple:daily:v1') ?? '{}')) as { reviewed: string[] }[];
    return { records: log.records ?? [], memories: [book[first]!, book[second]!], reviewed: days.flatMap((day) => day.reviewed).sort() };
  }, seed);
  expect(saved.records).toHaveLength(1);
  const record = saved.records[0]!;
  expect(record).toMatchObject({ total: 2, scope: 'met' });
  expect(typeof record.estimate).toBe('number');
  await expect(result.locator('.mm-mock-score')).toContainText(`${record.right}/2`);
  expect(saved.reviewed).toEqual([seed.first, seed.second].sort());
  expect(saved.memories.every((memory) => memory.lastAt >= seed.seededAt)).toBe(true);
  expect(saved.memories.filter((memory) => memory.box >= 2)).toHaveLength(record.right);
  expect(saved.memories.filter((memory) => memory.box === 1 && memory.missed.length === 1)).toHaveLength(2 - record.right);
  await expect(result.locator('.mm-mock-item')).toHaveCount(2 - record.right);
  await expectHubFits(page, exam, '.mm-mock', '모의고사 닫기');

  // 닫으면 복습 창의 시험 준비도 탭으로 돌아와 지난 점수를 보여 준다
  await result.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(exam).toBeHidden();
  await expect(hub.getByRole('tab', { name: '시험 준비도', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(tryout.getByText(`지난번 ${record.right}/2`, { exact: false })).toBeVisible();
  await pickHubTab(hub, '오늘');
  await expect(activity.locator('[aria-current="date"]')).toHaveAttribute('aria-label', /복습 2개/);
  await pickHubTab(hub, '시험 준비도');

  // 약점 요약지: 겨뤄 본 개념 둘의 핵심 줄이 장별로 모인다
  await tryout.getByRole('button', { name: '약점 요약지 보기' }).click();
  await expect(hub).toBeHidden();
  const weak = page.getByRole('dialog', { name: '약점 요약지', exact: true });
  await expect(weak.getByText('지금 가장 틀리기 쉬운 개념 2개의 핵심만 모았어요.')).toBeVisible();
  await expect(weak.locator('.mm-weak-card')).toHaveCount(2);
  await expect(weak.getByRole('heading', { name: `${seed.chapter}장`, exact: true })).toBeVisible();
  expect(await weak.locator('.mm-weak-points li').count()).toBeGreaterThan(1);
  await expectHubFits(page, weak, '.mm-weak', '약점 요약지 닫기');
  await weak.getByRole('button', { name: `${seed.firstTitle} 게시판 열기`, exact: true }).click();
  await expect(weak).toBeHidden();
  await expect(reading(page)).toBeVisible();
});
