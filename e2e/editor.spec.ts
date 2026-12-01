import { expect, test, type Page } from '@playwright/test';

/**
 * 노션식 입력칸 (2026-12-01): ✏️ 고치기 칸에서 `- ` 점 목록 · Enter로 다음 점 · **굵게** · ==형광펜== 이 치는 순간 모양이 되고,
 * / 메뉴로 표를 넣어 글만 채운다. 저장하면 읽는 화면도 같은 모양. 그대로 두면 저장할 것이 없다(원래 글 그대로).
 */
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
}

async function startEdit(page: Page) {
  const block = page.locator('.blk-concept, .blk-item').first();
  await block.hover();
  await block.getByRole('button', { name: /고치기$/ }).click();
  const area = page.getByRole('textbox', { name: '개념' }).last();
  await expect(area).toBeFocused();
  return area;
}

test('✏️ 고치기: 목록 · 굵게 · 형광펜 · / 표 가 치는 순간 모양이 되고 저장한 화면도 같다', async ({ page }, info) => {
  await open(page);
  const area = await startEdit(page);
  const save = page.getByRole('button', { name: '저장', exact: true });
  await expect(save).toBeDisabled(); // 연 채 그대로면 바뀐 것이 없다

  // 글 끝에 새 문단 (끝이 목록이면 Enter 두 번에 목록을 나온다)
  await area.press('Control+End');
  await area.press('Enter');
  await area.press('Enter');
  await area.pressSequentially('- 첫 점');
  await expect(area.locator('ul li').last()).toHaveText('첫 점');
  await area.press('Enter');
  await area.pressSequentially('**굵은** 둘째 ==형광== 점');
  await expect(area.locator('ul li').last().locator('strong')).toHaveText('굵은');
  await expect(area.locator('ul li').last().locator('mark')).toHaveText('형광');
  await area.press('Enter');
  await area.press('Enter'); // 빈 점에서 Enter → 목록 끝

  await area.pressSequentially('/표');
  const menu = page.getByRole('listbox', { name: '블록 넣기' });
  await expect(menu.getByRole('option', { name: /표/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('편집기-슬래시-메뉴.png') });
  await area.press('Enter');
  await expect(menu).toHaveCount(0);
  await expect(area.locator('table')).toHaveCount(1);
  await page.keyboard.type('용어');
  await page.keyboard.press('Tab');
  await page.keyboard.type('뜻');
  await expect(area.locator('table th').first()).toHaveText('용어');
  // 마지막 칸에서 Tab → 줄이 하나 늘어난다
  const rows = await area.locator('table tr').count();
  for (let i = 0; i < rows * 2 - 1; i++) await page.keyboard.press('Tab');
  await expect(area.locator('table tr')).toHaveCount(rows + 1);
  await page.screenshot({ path: info.outputPath('편집기-고치는-중.png') });

  await expect(save).toBeEnabled();
  await area.press('Control+Enter');
  await expect(area).toHaveCount(0);
  const read = page.locator('.blk-concept, .blk-item').first();
  await expect(read.locator('li').filter({ hasText: '첫 점' })).toHaveCount(1);
  await expect(read.locator('strong', { hasText: '굵은' })).toHaveCount(1);
  await expect(read.locator('mark', { hasText: '형광' })).toHaveCount(1);
  await expect(read.locator('table th').first()).toHaveText('용어');
  await page.screenshot({ path: info.outputPath('편집기-저장한-화면.png') });
});

test('✏️ 고치기: Esc는 취소, / 메뉴가 열려 있으면 메뉴만 닫는다', async ({ page }) => {
  await open(page);
  const area = await startEdit(page);
  await area.press('Control+End');
  await area.pressSequentially(' /');
  const menu = page.getByRole('listbox', { name: '블록 넣기' });
  await expect(menu).toBeVisible();
  await area.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(area).toBeVisible();
  await area.press('Escape');
  await expect(area).toHaveCount(0);
});
