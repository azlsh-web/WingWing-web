import { expect, test, type Page } from '@playwright/test';

/**
 * 사용자 행동 하나를 처음부터 끝까지 따라간다:
 * 홈 → 과목 → 목차에서 개념 읽기 → ⚔️ 4단계 고르기 → 문제 풀이 → 📒 오답노트에 기록 남음 → 새로고침 뒤에도 유지.
 * 완료 기준: 화면에 보이는 것(문구·진행도·기록)과 저장된 상태(새로고침 후)를 모두 확인한다.
 */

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

/** 폰에서는 목차가 ☰ 버튼 뒤에 있다. PC에서는 늘 보여서 아무것도 하지 않는다 */
async function showToc(page: Page) {
  const open = page.getByRole('button', { name: /^목차 열기/ });
  if (await open.isVisible()) await open.click();
}

test('홈에서 과목을 열면 목차와 개념 본문이 보인다', async ({ page }) => {
  await ignoreTours(page);
  await page.goto('/');
  await expect(page.getByText('오픈소스SW입문 (샘플)').first()).toBeVisible();
  await page.getByRole('button', { name: '학습 시작' }).click();
  await showToc(page);
  await expect(page.getByRole('button', { name: '1장 리눅스 기초' }).first()).toBeVisible();
  // 본문은 가운데 열에 단원 순서대로 나온다
  await expect(page.getByText('리눅스 = 커널').first()).toBeVisible();
});

test('목차에서 단원을 고르면 그 단원의 필기가 화면에 보인다', async ({ page }) => {
  await openSubject(page);
  await showToc(page);
  await page.getByRole('button', { name: '2.2.3 원격 저장소: push와 pull', exact: true }).first().click();
  await expect(page.getByText('pull = fetch + merge')).toBeInViewport();
});

/** ⚔️ ① 범위(전체) → ② 유형(OX) → ③ 문제집(공식)까지 가서 ④ 도전 줄을 연다 */
async function openChallenge(page: Page) {
  await page.getByRole('button', { name: '문제 도전: 지금 범위의 문제 풀기' }).click();
  await page.getByRole('button', { name: /^다음 · 문제/ }).click();
  await page.getByRole('button', { name: /^OX 6/ }).click();
  await page.getByRole('button', { name: /^WingWing 공식/ }).click();
}

test('안 푼 문제를 풀면 새로고침 뒤에도 안 푼 문제가 0으로 남는다', async ({ page }) => {
  await openSubject(page);

  // 샘플 데이터에는 안 푼 OX가 1개 있다. ④ 도전에서 [안 푼]을 골라 시작한다
  await openChallenge(page);
  await expect(page.getByRole('button', { name: /^안 푼 1/ })).toBeVisible();
  await page.getByRole('button', { name: /^안 푼 1/ }).click();
  await page.getByRole('button', { name: '시작', exact: true }).click();

  // 풀이 화면: 1 / 1 에서 O 또는 X를 고르는 순간 채점된다
  await expect(page.getByText('1 / 1')).toBeVisible();
  await page.getByRole('button', { name: 'O', exact: true }).click();
  // 기록은 IndexedDB에 비동기로 쓰인다. 느린 CI에서 쓰기 전에 새로고침하면 사라지므로 잠깐 기다린다
  await page.waitForTimeout(1500);

  // 새로고침해도 풀이 기록은 브라우저 저장소에 남아 있다 (홈으로 돌아오거나 과목이 그대로 열린다)
  await page.reload();
  const start = page.getByRole('button', { name: '학습 시작' });
  const challenge = page.getByRole('button', { name: '문제 도전: 지금 범위의 문제 풀기' });
  await expect(start.or(challenge)).toBeVisible();
  if (await start.isVisible()) await start.click();
  await openChallenge(page);
  await expect(page.getByRole('button', { name: /^안 푼 0/ })).toBeVisible();
});

test('풀이 화면에서 O를 누르면 바로 채점되어 다음 문제로 넘어갈 수 있다', async ({ page }) => {
  await openSubject(page);
  await openChallenge(page);
  await page.getByRole('button', { name: /^모두 6/ }).click();
  await page.getByRole('button', { name: '시작', exact: true }).click();
  await expect(page.getByText('1 / 6')).toBeVisible();
  await page.getByRole('button', { name: 'O', exact: true }).click();
  await page.getByRole('button', { name: '다음 ›' }).click();
  await expect(page.getByText('2 / 6')).toBeVisible();
});

test('빈칸 채우기를 켜면 핵심어가 가려지고, 눌러서 확인할 수 있다', async ({ page }) => {
  await openSubject(page);
  const toggle = page.getByRole('button', { name: /빈칸 채우기$/ }).first();
  await toggle.hover({ force: true });
  await toggle.click({ force: true });
  const blank = page.getByRole('button', { name: '빈칸 — 눌러서 정답 보기' }).first();
  await expect(blank).toBeVisible();
  await blank.click();
  await expect(page.getByRole('button', { name: '정답 가리기' }).first()).toBeVisible();
});

test('창 크기가 바뀌어도(확대·축소) 보던 글이 같은 높이에 남는다', async ({ page, isMobile }) => {
  test.skip(isMobile, '폰은 화면 전체가 스크롤이라 PC에서만 확인한다');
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
