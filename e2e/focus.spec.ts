import { expect, test, type Page } from '@playwright/test';

const BIO = `http://127.0.0.1:${Number(process.env.PW_PORT ?? 5173) + 1}/`;
const firstBranch = '자연관에서 자연선택으로';
const map = (page: Page, chapter = 7) => page.getByRole('dialog', { name: `${chapter}장 개념 탐험 맵`, exact: true });
const overview = (page: Page) => page.getByRole('dialog', { name: '장 전체 지도' });
const reading = (page: Page) => page.getByRole('region', { name: '개념 본문' });

async function openSubject(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('wingwing:home-tour-v1', '1');
    localStorage.setItem('wingwing:tour-v1', '1');
  });
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (tour) => {
    await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
  });
  await page.goto(BIO);
  await page.getByRole('button', { name: /생명과학 NEW 학습 시작/ }).click();
}

async function openMap(page: Page) {
  await openSubject(page);
  await page.getByRole('button', { name: '탐험 맵', exact: true }).click();
  await expect(map(page)).toBeVisible();
}

async function startExploring(page: Page) {
  await openMap(page);
  await map(page).getByRole('button', { name: '탐험 시작' }).click();
  await expect(overview(page)).toBeVisible();
}

async function openFirstBoard(page: Page) {
  await startExploring(page);
  await overview(page).getByRole('button', { name: firstBranch }).click();
  await overview(page).getByRole('button', { name: /^아리스토텔레스/ }).click();
  await expect(reading(page).getByRole('heading', { name: /^아리스토텔레스/ })).toBeVisible();
  await expect(map(page).locator('.iris-curtain')).toHaveCount(0);
}

test('장 안내에서 전체 지도와 7장의 네 갈림길을 바로 연다', async ({ page }) => {
  await openMap(page);
  await expect(map(page).getByRole('heading', { name: /^지구 위의 수많은 생물/ })).toBeVisible();
  await expect(map(page).getByRole('heading', { name: '탐험 흐름' })).toBeVisible();
  await map(page).getByRole('button', { name: '탐험 시작' }).click();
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
  await reading(page).getByRole('button', { name: /소진화와 유전자형 빈도.*가정이 깨질 때/ }).click();
  await expect(reading(page).getByRole('heading', { name: /^소진화와 유전자형 빈도/ })).toBeVisible();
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
  test.setTimeout(60_000);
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
    await expect(overview(page).getByRole('button', { name: branch, exact: true })).toBeVisible();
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

test('개념 몹에게 OX 힌트를 받고 해설까지 확인한다', async ({ page }) => {
  await openFirstBoard(page);
  await map(page).getByRole('button', { name: 'OX 대결', exact: true }).click();
  const battle = page.getByRole('dialog', { name: /아리스토텔레스.*OX 대결/ });
  await expect(battle.getByText('계단서열 석상', { exact: true }).first()).toBeVisible();
  await battle.getByRole('button', { name: '힌트 보기 (Space)' }).click();
  const hint = battle.getByRole('region', { name: '문제 힌트' });
  await expect(hint.locator('.fb-explain-body')).not.toHaveText('');
  await hint.getByRole('button', { name: /문제로 돌아가기/ }).click();
  await battle.getByRole('button', { name: '왼쪽 레인으로 이동' }).click();
  await battle.getByRole('button', { name: 'O로 고르기 (Space)' }).click();
  const feedback = battle.getByRole('region', { name: '문제 해설' });
  await expect(feedback.getByLabel(/정답 [OX]/)).toBeVisible();
  await expect(feedback.locator('.fb-explain-body')).not.toHaveText('');
});
