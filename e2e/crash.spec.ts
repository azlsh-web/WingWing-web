import { expect, test, type Page } from '@playwright/test';

/**
 * 빈 화면 막기 (2026-12-12): 사이트를 켜 둔 사이 새 배포가 나가면 ✏️ · 포스트잇 편집기 조각의 옛 파일이 사라져
 * 받기가 실패했고, 화면 전체가 하얗게 비었다. 이제 한 번 저절로 새로고침하고, 그래도 안 되면 새로고침 버튼을 보인다.
 * 옛 파일이 사라진 것은 편집기 조각 요청을 404로 돌려 흉내 낸다.
 */
const EDITOR = '**/ui/editor/MarkdownEditor.tsx*';

async function open(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('wingwing:home-tour-v1', '1');
    localStorage.setItem('wingwing:tour-v1', '1');
  });
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (tour) => {
    await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
  });
  await page.goto('/');
  await page.getByRole('button', { name: '학습 시작' }).first().click();
  await expect(page.locator('.read-box').first()).toBeVisible();
  // 학습 화면에 들어가고 2~3초 뒤 '새 기능' 안내가 저절로 뜬다. 새로고침 뒤에 떠서 편집기 포커스를 뺏지 않게, 먼저 뜨기를 기다려 닫는다(위 처리기가 닫음)
  await page.getByRole('dialog', { name: '사용법 안내' }).waitFor({ timeout: 4000 }).catch(() => {});
}

async function clickEdit(page: Page) {
  const block = page.locator('.blk-concept, .blk-item').first();
  await block.hover();
  await block.getByRole('button', { name: /고치기$/ }).click();
}

test('편집기 조각을 한 번 못 받으면 저절로 새로고침하고, 다시 누르면 편집기가 뜬다', async ({ page }) => {
  await open(page);
  let failed = 0;
  await page.route(EDITOR, (route) => (failed++ === 0 ? route.fulfill({ status: 404, body: '' }) : route.fallback()));
  const reloaded = page.waitForEvent('load');
  await clickEdit(page);
  await reloaded;
  expect(failed).toBeGreaterThan(0);
  await expect(page.locator('.read-box').first()).toBeVisible();
  await clickEdit(page);
  await expect(page.getByRole('textbox', { name: '개념' }).last()).toBeFocused();
});

test('계속 못 받으면 빈 화면 대신 새로고침 버튼이 보인다', async ({ page }) => {
  await open(page);
  await page.route(EDITOR, (route) => route.fulfill({ status: 404, body: '' }));
  // 방금 새로고침한 것으로 두어 저절로 새로고침하지 않게
  await page.evaluate(() => sessionStorage.setItem('ww-reloaded-at', String(Date.now())));
  await clickEdit(page);
  await expect(page.getByRole('alert')).toContainText('화면을 그리다 멈췄어요');
  await expect(page.getByRole('button', { name: '새로고침' })).toBeVisible();
});
