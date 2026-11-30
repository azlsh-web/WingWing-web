import { expect, test, type Page } from '@playwright/test';

/**
 * 사용법 안내(처음 들어올 때, 새 기능 소식)는 언제 뜰지 모른다.
 * 뜨는 순간마다 자동으로 닫도록 걸어 두어, 아래 시나리오가 안내에 막히지 않게 한다.
 */
async function ignoreTours(page: Page) {
  // 처음 들어올 때의 안내는 "이미 봤다"고 기억해 두고 시작한다 (키는 src/features/*/Tour.tsx와 같다)
  await page.addInitScript(() => {
    localStorage.setItem('wingwing:home-tour-v1', '1');
    localStorage.setItem('wingwing:tour-v1', '1');
  });
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (tour) => {
    await tour.getByRole('button', { name: /건너뛰기|닫기|확인|끝/ }).first().click();
  });
}

async function openSubject(page: Page) {
  await ignoreTours(page);
  await page.goto('/');
  await page.getByRole('button', { name: '학습 시작' }).click();
}

async function showToc(page: Page) {
  const toc = page.getByRole('button', { name: '목차', exact: true });
  if (await toc.getAttribute('aria-expanded') === 'false') await toc.click();
}

async function openWorkbook(page: Page) {
  await page.getByRole('button', { name: '문제집', exact: true }).click();
  return page.locator('.wb');
}

test('홈에서 과목을 열면 목차와 개념 본문이 보인다', async ({ page }) => {
  await ignoreTours(page);
  await page.goto('/');
  await expect(page.getByText('오픈소스SW입문 (샘플)').first()).toBeVisible();
  await page.getByRole('button', { name: '학습 시작' }).click();
  await showToc(page);
  await page.getByRole('navigation', { name: '목차' }).getByRole('button', { name: '1장 리눅스 기초', exact: true }).click();
  // 본문은 가운데 열에 단원 순서대로 나온다
  await expect(page.getByText('리눅스 = 커널').first()).toBeVisible();
});

test('목차에서 단원을 고르면 그 단원의 필기가 화면에 보인다', async ({ page }) => {
  await openSubject(page);
  await showToc(page);
  await page.getByRole('button', { name: '2.2.3 원격 저장소: push와 pull', exact: true }).first().click();
  await expect(page.getByText('pull = fetch + merge')).toBeInViewport();
});

test('문제집의 목차 제목이 개념과 같은 순서로 나오고 목차로 이동한다', async ({ page }) => {
  await openSubject(page);
  const concept = page.locator('main[data-tour="read"]');
  const groupTitles = await concept.locator('[data-group]').allTextContents();
  const unitTitles = await concept.locator('[data-unit] .ed-h2').allTextContents();

  const workbook = await openWorkbook(page);
  expect(await workbook.locator('[data-group]').allTextContents()).toEqual(groupTitles);
  expect(await workbook.locator('[data-unit] .ed-h2').allTextContents()).toEqual(unitTitles);
  const firstQuestion = workbook.locator('.wb-question').first();
  await expect(firstQuestion.locator('.solve-question')).toBeVisible();
  await expect(firstQuestion.getByRole('button', { name: 'O', exact: true })).toBeEnabled();
  await expect(page.getByRole('navigation', { name: '학습 도구' }).getByRole('button', { name: /OX 문제/ })).toHaveCount(0);

  await showToc(page);
  await page.getByRole('navigation', { name: '목차' }).getByRole('button', { name: '2장 Git 기초', exact: true }).click();
  await expect(workbook.getByRole('heading', { name: '2장 Git 기초', exact: true })).toBeInViewport();
  await expect(workbook).toBeVisible();
});

test('선지를 바로 고르고 채점 결과를 새로고침 뒤에도 확인한다', async ({ page }) => {
  await openSubject(page);
  let workbook = await openWorkbook(page);
  const first = workbook.locator('.wb-question').first();
  const question = await first.locator('.solve-question').innerText();
  const history = first.locator('.wb-rec > span');
  const previous = await history.count();
  await first.getByRole('button', { name: 'O', exact: true }).click();
  await expect(first.locator('.solve-choices .is-hit')).toHaveCount(1);
  await expect(first.getByRole('button', { name: '다시 답하기' })).toBeVisible();
  await expect(history).toHaveCount(previous + 1);

  const readingLink = first.getByRole('button', { name: '관련 개념 보기' }).first();
  await readingLink.focus();
  await readingLink.press('Enter');
  await expect(page.locator('main[data-tour="read"] .quiz-peek-item')).toBeInViewport();
  await page.getByRole('button', { name: '문제집으로', exact: true }).click();
  await expect(first.getByRole('button', { name: '다시 답하기' })).toBeInViewport();

  await page.reload();
  const start = page.getByRole('button', { name: '학습 시작' });
  const workbookButton = page.getByRole('button', { name: '문제집', exact: true });
  await expect(start.or(workbookButton)).toBeVisible();
  if (await start.isVisible()) await start.click();
  workbook = await openWorkbook(page);
  const saved = workbook.locator('.wb-question').filter({ hasText: question }).first();
  await expect(saved.locator('.wb-rec > span')).toHaveCount(previous + 1);
});

test('빈칸 채우기를 켜면 핵심어가 가려지고, 눌러서 확인할 수 있다', async ({ page }) => {
  await openSubject(page);
  const toggle = page.getByRole('button', { name: '빈칸', exact: true }).first();
  await toggle.hover({ force: true });
  await toggle.click({ force: true });
  const blank = page.getByRole('button', { name: '빈칸 — 눌러서 정답 보기' }).first();
  await expect(blank).toBeVisible();
  await blank.click();
  await expect(page.getByRole('button', { name: '정답 가리기' }).first()).toBeVisible();
});

test('창 크기가 바뀌어도(확대·축소) 보던 글이 같은 높이에 남는다', async ({ page, isMobile }) => {
  test.skip(isMobile, 'PC에서 창 너비가 바뀔 때의 동작을 확인한다');
  await openSubject(page);
  const line = page.getByText('pull = fetch + merge').first();
  await line.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300); // 스크롤이 끝나고 화면이 보던 곳을 기억할 시간 (사람은 스크롤 직후 곧바로 확대하지 않는다)
  const before = await line.evaluate((n) => n.getBoundingClientRect().top);
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.waitForTimeout(400);
  const after = await line.evaluate((n) => n.getBoundingClientRect().top);
  expect(Math.abs(after - before)).toBeLessThan(120);
});
