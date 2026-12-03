/** 집중모드: 마인드맵 ↔ 원래 화면, 문제 드로어, 가리기 */
import { expect, test, type Page } from '@playwright/test';

async function openFocus(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('wingwing:home-tour-v1', '1');
    localStorage.setItem('wingwing:tour-v1', '1');
  });
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (tour) => {
    await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
  });
  await page.goto('/');
  await page.getByRole('button', { name: '학습 시작' }).first().click();
  await page.getByRole('button', { name: '집중모드', exact: true }).click();
  const focus = page.getByRole('region', { name: '집중모드', exact: true });
  // 개발 서버가 집중모드 코드를 처음 변환할 때는 5초를 넘긴다
  await expect(focus).toBeVisible({ timeout: 20_000 });
  return focus;
}
const rail = (page: Page, name: string) => page.getByRole('navigation', { name: '학습 도구' }).getByRole('button', { name, exact: true });

test('집중모드를 켜면 마인드맵이 내용 칸 전체를 쓰고, 개념 · 문제집 버튼으로 원래 화면에 돌아간다', async ({ page }) => {
  const focus = await openFocus(page);
  const concept = page.locator('main[data-tour="read"]');
  await expect(concept).toBeHidden();
  const [box, grid] = [await focus.boundingBox(), await page.locator('.subject-grid').boundingBox()];
  expect(box!.width).toBeCloseTo(grid!.width, 0);
  await expect(focus.locator('.fm-card').first()).toBeVisible();
  // 가로로 넘치지 않는다
  expect(await focus.locator('.fm-canvas').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

  await rail(page, '개념').click();
  await expect(focus).toHaveCount(0);
  await expect(concept).toBeVisible();

  await rail(page, '집중모드').click();
  await rail(page, '문제집').click();
  await expect(page.getByRole('region', { name: '집중모드', exact: true })).toHaveCount(0);
  await expect(page.locator('.notes-pane')).toBeVisible();
});

test('문제 N을 누르면 드로어에서 그 개념 문제만 풀고, 다음 개념으로 넘어가고, 닫으면 결과가 노드에 보인다', async ({ page }) => {
  const focus = await openFocus(page);
  const first = focus.locator('.fm-card .fm-quiz, .fm-label .fm-quiz').first();
  const key = await first.getAttribute('data-quiz-of');
  const count = Number((await first.textContent())!.match(/문제 (\d+)/)![1]);
  await first.click();
  const drawer = page.getByRole('dialog', { name: '문제 풀기' });
  await expect(drawer.locator('.wb-question')).toHaveCount(count);
  await expect(drawer.getByRole('button', { name: '이전 개념' })).toBeDisabled();
  const title = await drawer.getByRole('heading', { level: 2 }).textContent();
  await drawer.locator('.solve-choices button').first().click();
  await expect(drawer.getByRole('button', { name: '다시 답하기' })).toHaveCount(1);

  await drawer.getByRole('button', { name: '다음 개념' }).click();
  await expect(drawer.getByRole('heading', { level: 2 })).not.toHaveText(title!);
  await drawer.getByRole('button', { name: '이전 개념' }).click();
  await expect(drawer.getByRole('heading', { level: 2 })).toHaveText(title!);
  await drawer.getByRole('button', { name: '닫기' }).click();
  await expect(drawer).toHaveCount(0);
  await expect(focus.locator(`[data-quiz-of="${key}"] .fm-mark`).first()).toBeVisible();
  await expect(focus.locator(`[data-quiz-of="${key}"]`)).toBeFocused();
});

test('오답만 풀기는 마지막에 틀린 문제만 띄우고, 맞혀도 목록이 바뀌지 않는다. Esc로 닫힌다', async ({ page }) => {
  const focus = await openFocus(page);
  await focus.getByRole('button', { name: '오답만 풀기' }).click();
  const drawer = page.getByRole('dialog', { name: '문제 풀기' });
  const questions = drawer.locator('.wb-question');
  const n = await questions.count();
  expect(n).toBeGreaterThan(0);
  await drawer.locator('.solve-choices button').first().click();
  await expect(questions).toHaveCount(n);
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
});

test('가리기를 켜면 답이 가려지고, 누르면 그것 하나만 보인다. 다시 켜면 다시 가려진다', async ({ page }) => {
  const focus = await openFocus(page);
  const hide = focus.getByRole('button', { name: '가리기', exact: true });
  await expect(focus.locator('.blank')).toHaveCount(0);
  await hide.click();
  const blanks = focus.locator('.fm-card .fm-blank');
  const total = await blanks.count();
  expect(total).toBeGreaterThan(1);
  await expect(focus.locator('.fm-blank[aria-pressed="false"]')).toHaveCount(total);
  await expect(blanks.first().locator('.fm-answer').first()).toHaveCSS('visibility', 'hidden');
  await blanks.first().click();
  await expect(focus.locator('.fm-blank[aria-pressed="true"]')).toHaveCount(1);
  await hide.click();
  await hide.click();
  await expect(focus.locator('.fm-blank[aria-pressed="true"]')).toHaveCount(0);
});

test('목차에서 고르면 그 가지가 펼쳐진다', async ({ page }) => {
  const focus = await openFocus(page);
  await rail(page, '목차').click();
  await page.getByRole('navigation', { name: '목차', exact: true }).getByRole('button', { name: '2.2.3 원격 저장소: push와 pull', exact: true }).click();
  await expect(page.getByRole('navigation', { name: '목차', exact: true })).toHaveCount(0);
  await expect(focus.locator('.fm-label').getByRole('button', { name: '2.2.3 원격 저장소: push와 pull', exact: true })).toBeInViewport();
});

test('좁은 화면(900px)에서도 세로로 이어지고 드로어가 내용 칸을 다 쓴다', async ({ page }) => {
  await page.setViewportSize({ width: 880, height: 800 });
  const focus = await openFocus(page);
  expect(await focus.locator('.fm-canvas').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await focus.locator('.fm-quiz').first().click();
  const [drawer, box] = [await page.getByRole('dialog', { name: '문제 풀기' }).evaluate((el) => (el as HTMLElement).offsetWidth), await focus.evaluate((el) => (el as HTMLElement).offsetWidth)];
  expect(drawer).toBe(box);
});

test('위쪽 줄이 현재 장 · 단원을 따라가고, 눌러서 다른 장 · 단원으로 간다', async ({ page }) => {
  const focus = await openFocus(page);
  const bar = focus.getByRole('navigation', { name: '현재 위치' });
  await expect(bar).toBeInViewport();
  const chapter = bar.locator('[data-menu="chapter"]'), unit = bar.locator('[data-menu="unit"]');
  await chapter.click();
  await bar.getByRole('list', { name: '장 고르기' }).getByRole('button').last().click();
  await expect(bar.getByRole('list')).toHaveCount(0);
  await unit.click();
  const last = bar.getByRole('list', { name: '단원 고르기' }).getByRole('button').last();
  const label = (await last.textContent())!;
  await last.click();
  await expect(unit).toHaveText(label);
  // 맨 위로 스크롤하면 표시도 따라 바뀐다
  await focus.locator('.fm-canvas').evaluate((el) => { el.scrollTop = 0; });
  await expect(unit).not.toHaveText(label);
  await expect(bar).toBeInViewport();
});

test('목차 버튼은 마인드맵을 밀지 않고 위에 덮어 열리고, 바깥을 누르거나 단원을 고르면 닫힌다', async ({ page }, info) => {
  const focus = await openFocus(page);
  const toc = page.getByRole('navigation', { name: '목차', exact: true });
  await expect(toc).toHaveCount(0);
  const width = (await focus.locator('.fm-canvas').boundingBox())!.width;
  const button = focus.getByRole('button', { name: '목차', exact: true });
  await button.click();
  await expect(toc).toBeVisible();
  expect((await focus.locator('.fm-canvas').boundingBox())!.width).toBe(width);
  if (info.project.name === 'PC') {
    await page.mouse.click(1100, 500);
    await expect(toc).toHaveCount(0);
    await button.click();
  }
  await toc.getByRole('button', { name: '2.2.3 원격 저장소: push와 pull', exact: true }).click();
  await expect(toc).toHaveCount(0);
});
