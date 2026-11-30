import { expect, test, type Page } from '@playwright/test';
import { pickAllIfAsked } from './filter';

async function openSubject(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('wingwing:home-tour-v1', '1');
    localStorage.setItem('wingwing:tour-v1', '1');
  });
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (tour) => {
    await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
  });
  await page.goto('/');
  await page.getByRole('button', { name: '학습 시작' }).first().click();
}

const workbook = (page: Page) => page.getByRole('region', { name: '문제집', exact: true });

test('문제집 목차에서 장이나 단원을 고르면 목차가 닫히고 문제집은 유지된다', async ({ page }) => {
  await openSubject(page);
  const concept = page.locator('main[data-tour="read"]');
  await expect(concept.locator('[data-group]').first()).toBeVisible();
  const groupTitles = await concept.locator('[data-group]').allTextContents();
  const unitTitles = await concept.locator('[data-unit] .ed-h2').allTextContents();
  await page.getByRole('button', { name: '문제집', exact: true }).click();
  await pickAllIfAsked(page);
  const list = workbook(page);
  expect(await list.locator('[data-group]').allTextContents()).toEqual(groupTitles);
  expect(await list.locator('[data-unit] .ed-h2').allTextContents()).toEqual(unitTitles);
  await expect(list.getByRole('button', { name: /문제 풀기/ })).toHaveCount(0);

  const menu = page.getByRole('button', { name: '목차', exact: true });
  for (const label of ['2장 Git 기초', '2.2.3 원격 저장소: push와 pull']) {
    await menu.click();
    await page.getByRole('navigation', { name: '목차', exact: true }).getByRole('button', { name: label, exact: true }).click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('navigation', { name: '목차', exact: true })).toHaveCount(0);
    await expect(list).toBeVisible();
    await expect(list.getByRole('heading', { name: label, exact: true })).toBeInViewport();
    await expect(concept).toBeHidden();
  }
});

test('문제집에서 답을 고르고 관련 개념을 다녀온 뒤 기록을 확인한다', async ({ page }) => {
  await openSubject(page);
  await page.getByRole('button', { name: '문제집', exact: true }).click();
  await pickAllIfAsked(page);
  const first = workbook(page).locator('.wb-question').first();
  const text = await first.locator('.solve-question').innerText();
  const history = first.locator('.wb-rec > span');
  const before = await history.count();
  await first.getByRole('button', { name: 'O', exact: true }).click();
  await expect(first.locator('.solve-choices .is-hit')).toHaveCount(1);
  await expect(history).toHaveCount(before + 1);
  const review = first.getByRole('button', { name: '관련 개념 보기' }).first();
  await review.focus();
  const scrollBefore = await workbook(page).evaluate((pane) => pane.scrollTop);
  await review.press('Enter');
  await expect(page.locator('main[data-tour="read"] .quiz-peek-item')).toBeInViewport();
  await page.getByRole('button', { name: '문제집으로', exact: true }).click();
  await expect(review).toBeFocused();
  expect(await workbook(page).evaluate((pane) => pane.scrollTop)).toBeCloseTo(scrollBefore, 0);
  await expect(first.getByRole('button', { name: '다시 답하기' })).toBeVisible();

  await page.reload();
  const start = page.getByRole('button', { name: '학습 시작' }).first();
  const open = page.getByRole('button', { name: '문제집', exact: true });
  await expect(start.or(open)).toBeVisible();
  if (await start.isVisible()) await start.click();
  await open.click();
  const saved = workbook(page).locator('.wb-question').filter({ hasText: text }).first();
  await expect(saved.locator('.wb-rec > span')).toHaveCount(before + 1);
});
