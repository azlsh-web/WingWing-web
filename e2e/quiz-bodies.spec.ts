/** 과목 나눠 받기 (SPLIT_QUIZ_BODIES): 글이 먼저, 문제 본문은 뒤이어 — ?slow=로 늦춰 그 사이를 본다 */
import { expect, test, type Page } from '@playwright/test';
import { pickAllIfAsked } from './filter';

const BIO = `http://127.0.0.1:${Number(process.env.PW_PORT ?? 5173) + 1}/`;
const SLOW = '?slow=4000';
// 탐험 맵은 여는 연출(아이리스)이 있어 더 늦춰야 본문이 오기 전에 화면이 바뀐다
const SLOW_GAME = '?slow=7000';

async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('wingwing:home-tour-v1', '1');
    localStorage.setItem('wingwing:tour-v1', '1');
  });
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (tour) => {
    await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
  });
}

test('문제 본문이 오기 전에도 글은 읽고, 문제집은 뼈대로 기다렸다가 뜬다', async ({ page }) => {
  await prepare(page);
  await page.goto(`/${SLOW}`);
  await page.getByRole('button', { name: '학습 시작' }).first().click();
  const concept = page.locator('main[data-tour="read"]');
  await expect(concept.getByRole('heading').first()).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: '문제집', exact: true }).click();
  const list = page.getByRole('region', { name: '문제집', exact: true });
  await expect(list.getByRole('status')).toContainText('문제 불러오는 중');
  await expect(page.locator('.rail-filter')).toHaveCount(0);

  await expect(list.getByRole('heading', { name: /문제집$/ })).toBeVisible({ timeout: 20_000 });
  await pickAllIfAsked(page);
  await expect(list.locator('.wb-question').first()).toBeVisible();
  await expect(list.getByRole('status', { name: /불러오는 중/ })).toHaveCount(0);
});

test('탐험 맵도 본문을 기다렸다가 연다', async ({ page }) => {
  test.setTimeout(90_000);
  await prepare(page);
  await page.goto(`${BIO}${SLOW_GAME}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /생명과학 NEW 학습 시작/ }).click({ timeout: 30_000 });
  await expect(page.locator('main[data-tour="read"]').getByRole('heading').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: '탐험 맵', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '문제 불러오는 중' })).toBeAttached();
  await expect(page.getByRole('dialog', { name: /개념 탐험 맵$/ })).toBeVisible({ timeout: 30_000 });
});
