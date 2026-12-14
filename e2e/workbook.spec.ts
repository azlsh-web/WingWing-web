import { expect, test, type Page } from '@playwright/test';
import { pickAllIfAsked, setFilter } from './filter';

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

/** 문제집을 켜면 PC는 개념과 양옆으로 열린다(2026-12-02) — 개념을 꺼 문제집만 본다. 폰은 처음부터 문제집만 보인다(2026-12-13) */
async function conceptOff(page: Page) {
  const concept = page.getByRole('navigation', { name: '학습 도구' }).getByRole('button', { name: '개념', exact: true });
  if (await concept.getAttribute('aria-pressed') === 'true') await concept.click();
}
/** 개념을 다시 켠다 (PC: 문제집과 양옆) — conceptOff의 반대 */
async function conceptOn(page: Page) {
  const concept = page.getByRole('navigation', { name: '학습 도구' }).getByRole('button', { name: '개념', exact: true });
  if (await concept.getAttribute('aria-pressed') !== 'true') await concept.click();
}
/** ☰ 목차를 연다 — PC 목차는 무엇을 골라도 닫히지 않아(2026-12-12) 이미 열려 있으면 그대로 둔다 */
async function openToc(page: Page) {
  const menu = page.getByRole('button', { name: '목차', exact: true });
  if (await menu.getAttribute('aria-expanded') !== 'true') await menu.click();
  await expect(page.getByRole('navigation', { name: '목차', exact: true })).toBeVisible();
}

test('한쪽만 보다가 다른 쪽을 열면 읽던 단원에 맞춰 열린다', async ({ page, isMobile }) => {
  await openSubject(page);
  const concept = page.locator('main[data-tour="read"]');
  const list = workbook(page);
  const openWorkbook = page.getByRole('button', { name: '문제집', exact: true });
  const toc = page.getByRole('navigation', { name: '목차', exact: true });
  const remote = { name: '2.2.3 원격 저장소: push와 pull', exact: true } as const;
  const linux = { name: '1.1.1 리눅스와 오픈소스', exact: true } as const;

  await openToc(page);
  await toc.getByRole('button', remote).click();
  await expect(concept.getByRole('heading', remote)).toBeInViewport();
  await openWorkbook.click();
  await pickAllIfAsked(page);
  await expect(list.getByRole('heading', remote)).toBeInViewport();
  if (isMobile) {
    // 폰은 하나씩 (2026-12-13): 문제집만 보이고, 목차로 옮긴 뒤 개념을 누르면 문제집을 닫고 문제집을 열기 전 읽던 개념 자리로
    await expect(concept).toBeHidden();
    await openToc(page);
    await toc.getByRole('button', linux).click();
    await expect(list.getByRole('heading', linux)).toBeInViewport();
    await page.getByRole('navigation', { name: '학습 도구' }).getByRole('button', { name: '개념', exact: true }).click();
    await expect(list).toHaveCount(0);
    await expect(concept.getByRole('heading', remote)).toBeInViewport();
    return;
  }
  await expect(concept.getByRole('heading', remote)).toBeInViewport();

  await conceptOff(page);
  await openToc(page);
  await toc.getByRole('button', linux).click();
  await expect(list.getByRole('heading', linux)).toBeInViewport();
  await conceptOn(page);
  await expect(concept.getByRole('heading', linux)).toBeInViewport();
  await expect(list.getByRole('heading', linux)).toBeInViewport();

  await openWorkbook.click();
  await openToc(page);
  await toc.getByRole('button', remote).click();
  await expect(concept.getByRole('heading', remote)).toBeInViewport();
  await openWorkbook.click();
  await expect(list.getByRole('heading', remote)).toBeInViewport();
});

test('범위 수정 완료를 눌렀을 때만 목차 · 개념 · 문제집에 반영된다', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
  await openSubject(page);
  await page.getByRole('button', { name: '문제집', exact: true }).click();
  await pickAllIfAsked(page);
  const menu = page.getByRole('button', { name: '목차', exact: true });
  const toc = page.getByRole('navigation', { name: '목차', exact: true });
  const unit = '2.2.3 원격 저장소: push와 pull';
  const list = workbook(page);
  const heading = list.getByRole('heading', { name: unit, exact: true });
  const concept = page.locator('main[data-tour="read"]');
  const conceptHeading = concept.getByRole('heading', { name: unit, exact: true });
  await expect(heading).toBeVisible();
  // 폰은 하나씩 (2026-12-13): 문제집을 보는 동안 개념은 밑에 감춰 두어(inert) 제목이 읽히지 않는다
  if (isMobile) await expect(concept).toHaveAttribute('inert', '');
  else await expect(conceptHeading).toHaveCount(1);

  await menu.click();
  const range = toc.getByRole('button', { name: '범위 수정', exact: true });
  const done = toc.getByRole('button', { name: '범위 수정 완료', exact: true });
  const startY = (await range.boundingBox())!.y;
  await range.click();
  await expect(done).toBeVisible();
  const checkbox = toc.getByRole('checkbox', { name: unit, exact: true });
  await expect(toc.getByRole('checkbox').first()).toBeChecked();
  await expect(checkbox).toBeChecked();
  await expect(toc.getByRole('button', { name: '이 범위로 문제 풀기' })).toHaveCount(0);
  const scrollTop = await toc.locator('.toc-body').evaluate((body) => {
    body.scrollTop = body.scrollHeight;
    return body.scrollTop;
  });
  expect(scrollTop).toBeGreaterThan(0);
  expect((await done.boundingBox())!.y).toBe(startY);
  // 목차를 끝까지 내려도 모두 선택 · 모두 해제가 보인다
  await expect(toc.getByRole('button', { name: '모두 선택' })).toBeInViewport();
  await expect(toc.getByRole('button', { name: '모두 해제' })).toBeInViewport();
  await checkbox.uncheck();
  const chapterCheck = toc.getByRole('checkbox', { name: '2장 Git 기초', exact: true });
  await expect(chapterCheck).toHaveJSProperty('indeterminate', true);
  await expect(page.locator('.notes-pane [data-unit] .ed-h2').filter({ hasText: unit })).toHaveCount(1);
  await menu.click();
  await expect(heading).toBeVisible();

  await menu.click();
  await range.click();
  await expect(checkbox).toBeChecked();
  await checkbox.uncheck();
  await done.click();
  await expect(range).toBeVisible();
  const tocUnit = toc.getByRole('button', { name: unit, exact: true });
  await expect(tocUnit).toHaveCount(0);
  await expect(toc.getByRole('button', { name: '2장 Git 기초', exact: true })).toBeVisible();
  await menu.click();
  await expect(heading).toHaveCount(0);
  await expect(conceptHeading).toHaveCount(0);
  expect(await list.locator('.wb-unit').count()).toBeGreaterThan(0);
  expect(await concept.locator('[data-unit]').count()).toBeGreaterThan(0);

  await menu.click();
  await range.click();
  await expect(checkbox).not.toBeChecked();
  await toc.getByRole('button', { name: '모두 해제' }).click();
  await done.click();
  await expect(toc.getByText('선택한 범위가 없어요.')).toBeVisible();
  await menu.click();
  await expect(list.getByText('이 범위에 문제가 없어요.')).toBeVisible();
  await expect(concept.getByText('고른 범위가 없어요')).toBeAttached();

  await menu.click();
  await range.click();
  await toc.getByRole('button', { name: '모두 선택' }).click();
  await done.click();
  await expect(tocUnit).toBeVisible();
  await menu.click();
  await expect(heading).toBeVisible();
  if (isMobile) await expect(concept.locator('[data-unit]').filter({ hasText: unit })).not.toHaveCount(0);
  else await expect(conceptHeading).toHaveCount(1);
});

test('문제집 목차에서 장이나 단원을 고르면 문제집이 그 자리로 간다 (PC 목차는 열린 채, 폰은 본문을 덮으니 닫힌다)', async ({ page, isMobile }) => {
  await openSubject(page);
  const concept = page.locator('main[data-tour="read"]');
  await expect(concept.locator('[data-group]').first()).toBeVisible();
  const groupTitles = await concept.locator('[data-group]').allTextContents();
  const unitTitles = await concept.locator('[data-unit] .ed-h2').allTextContents();
  await page.getByRole('button', { name: '문제집', exact: true }).click();
  await pickAllIfAsked(page);
  await conceptOff(page);
  const list = workbook(page);
  // 문제가 없는 단원(과 그 장 · 절)은 빠지지만, 남은 제목은 개념과 같은 글 · 같은 순서다
  const listGroups = await list.locator('[data-group]').allTextContents();
  const listUnits = await list.locator('[data-unit] .ed-h2').allTextContents();
  expect(listUnits.length).toBeGreaterThan(0);
  expect(groupTitles.filter((t) => listGroups.includes(t))).toEqual(listGroups);
  expect(unitTitles.filter((t) => listUnits.includes(t))).toEqual(listUnits);
  await expect(list.locator('.wb-unit:not(:has(.wb-question))')).toHaveCount(0);
  await expect(list.getByRole('button', { name: /문제 풀기/ })).toHaveCount(0);

  const menu = page.getByRole('button', { name: '목차', exact: true });
  for (const label of ['2장 Git 기초', '2.2.3 원격 저장소: push와 pull']) {
    await openToc(page);
    await page.getByRole('navigation', { name: '목차', exact: true }).getByRole('button', { name: label, exact: true }).click();
    // PC는 고른 뒤에도 목차를 열어 둔다 — 이어서 다른 곳을 고를 수 있게 (사용자 2026-12-12)
    await expect(menu).toHaveAttribute('aria-expanded', isMobile ? 'false' : 'true');
    await expect(list).toBeVisible();
    await expect(list.getByRole('heading', { name: label, exact: true })).toBeInViewport();
    await expect(concept).toBeHidden();
  }
});

test('문제집에서 답을 고르고 관련 개념을 다녀온 뒤 기록을 확인한다', async ({ page, isMobile }) => {
  await openSubject(page);
  await page.getByRole('button', { name: '문제집', exact: true }).click();
  await pickAllIfAsked(page);
  await conceptOff(page);
  const first = workbook(page).locator('.wb-question').first();
  const text = await first.locator('.solve-question').innerText();
  const history = first.locator('.wb-rec > span');
  const before = await history.count();
  // 연습장은 답을 고르기 전에도 모든 문제에 있다 (그려진 카드만 센다 — 화면에서 먼 카드는 빈 칸 .wb-ghost로 둔다)
  const cards = workbook(page).locator('.wb-question:not(.wb-ghost)');
  await expect(workbook(page).getByRole('textbox', { name: '내 메모' })).toHaveCount(await cards.count());
  // 위 줄 버튼 넷은 답하기 전에도 같은 자리에 있다: 다시 답하기는 흐리게.
  // 개념 보기는 폰은 눌리고(개념으로 갔다 돌아온다), PC에서 문제집만 볼 땐 흐리다(개념을 켜 옆에 둘 때만)
  const tools = first.locator('.wb-question-tools');
  const topLook = tools.getByRole('button', { name: '관련 개념 보기' });
  if (isMobile) await expect(topLook).toBeEnabled(); else await expect(topLook).toBeDisabled();
  await expect(tools.getByRole('button', { name: '다시 답하기' })).toBeDisabled();
  await first.getByRole('button', { name: 'O', exact: true }).click();
  await expect(first.locator('.solve-choices .is-hit')).toHaveCount(1);
  await expect(history).toHaveCount(before + 1);
  await expect(first.getByRole('button', { name: '다시 답하기' })).toBeEnabled();
  if (!isMobile) {
    await expect(first.locator('.solve-look')).toHaveCount(0); // 해설 끝 📖도 없다
    await conceptOn(page);
    await topLook.click();
    await expect(page.locator('main[data-tour="read"] .quiz-peek-item')).toBeInViewport();
    await expect(page.getByRole('button', { name: '문제집으로', exact: true })).toHaveCount(0); // 문제집은 옆에 그대로
    return;
  }
  const review = first.getByRole('button', { name: '관련 개념 보기' }).first();
  await review.focus();
  const scrollBefore = await workbook(page).evaluate((pane) => pane.scrollTop);
  await review.press('Enter');
  await expect(page.locator('main[data-tour="read"] .quiz-peek-item')).toBeInViewport();
  await page.getByRole('button', { name: '문제집으로', exact: true }).click();
  await expect(review).toBeFocused();
  expect(await workbook(page).evaluate((pane) => pane.scrollTop)).toBeCloseTo(scrollBefore, 0);

  await page.reload();
  const start = page.getByRole('button', { name: '학습 시작' }).first();
  const open = page.getByRole('button', { name: '문제집', exact: true });
  await expect(start.or(open)).toBeVisible();
  if (await start.isVisible()) await start.click();
  await open.click();
  const saved = workbook(page).locator('.wb-question').filter({ hasText: text }).first();
  await expect(saved.locator('.wb-rec > span')).toHaveCount(before + 1);
});

test('연습장: 풀기 전에도 있고, 다시 답하면 쓰던 메모가 접혀 쌓이고, 한 장씩 지운다', async ({ page }) => {
  await openSubject(page);
  await page.getByRole('button', { name: '문제집', exact: true }).click();
  await pickAllIfAsked(page);
  await conceptOff(page);
  const first = workbook(page).locator('.wb-question').first();
  const pad = first.getByRole('textbox', { name: '내 메모' });
  const past = first.locator('.solve-past li');
  const toggle = first.getByRole('button', { name: /예전 메모/ });
  for (const [i, text] of ['첫 풀이', '둘째 풀이'].entries()) {
    await pad.fill(text);
    await first.getByRole('button', { name: 'O', exact: true }).click();
    await expect(past).toHaveCount(i); // 답을 고르면 예전 것이 저절로 펼쳐진다
    await first.getByRole('button', { name: '다시 답하기' }).click();
    await expect(pad).toHaveValue('');
    await expect(toggle).toHaveText(`예전 메모 ${i + 1}`);
    await expect(past).toHaveCount(0); // 풀기 전엔 접혀 있다
  }
  await toggle.click();
  await expect(past.locator('p')).toHaveText(['둘째 풀이', '첫 풀이']);
  await past.first().getByRole('button', { name: '이 메모 지우기' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '지우기', exact: true }).click();
  await expect(past.locator('p')).toHaveText(['첫 풀이']);

  await page.reload();
  const start = page.getByRole('button', { name: '학습 시작' }).first();
  const open = page.getByRole('button', { name: '문제집', exact: true });
  await expect(start.or(open)).toBeVisible();
  if (await start.isVisible()) await start.click();
  await open.click();
  await expect(toggle).toHaveText('예전 메모 1');
  await expect(pad).toHaveValue('');
});

test('필터를 좁히면 문제가 없는 단원 상자는 그리지 않고, 목차에서 고르면 다음 보이는 단원으로 간다', async ({ page }) => {
  await openSubject(page);
  const concept = page.locator('main[data-tour="read"]');
  await expect(concept.locator('[data-unit]').first()).toBeVisible();
  const allUnits = (await concept.locator('[data-unit] .ed-h2').allTextContents()).map((t) => t.trim());
  await page.getByRole('button', { name: '문제집', exact: true }).click();
  await pickAllIfAsked(page);
  await setFilter(page, { formats: [/^OX/] });
  const list = workbook(page);
  await expect(list.locator('.wb-question').first()).toBeVisible();
  const boxes = list.locator('.wb-unit');
  // 단원 상자 수 = 문제가 있는 단원 수, 그리고 몇 단원은 빠졌다
  await expect(boxes).toHaveCount(await boxes.filter({ has: page.locator('.wb-question') }).count());
  const shown = (await list.locator('[data-unit] .ed-h2').allTextContents()).map((t) => t.trim());
  expect(shown.length).toBeGreaterThan(0);
  expect(shown.length).toBeLessThan(allUnits.length);
  // 빠진 단원을 목차에서 고르면 그 뒤 첫 보이는 단원으로 간다
  // 맨 위에서 이미 보이지 않게, 뒤쪽에서 고른다
  const hidden = allUnits.findLastIndex((t, i) => !shown.includes(t) && allUnits.slice(i + 1).some((n) => shown.includes(n)));
  expect(hidden).toBeGreaterThan(-1);
  const next = list.getByRole('heading', { name: allUnits.slice(hidden + 1).find((n) => shown.includes(n))!, exact: true });
  await expect(next).not.toBeInViewport();
  await page.getByRole('button', { name: '목차', exact: true }).click();
  await page.getByRole('navigation', { name: '목차', exact: true }).getByRole('button', { name: allUnits[hidden]!, exact: true }).click();
  await expect(next).toBeInViewport();
});

test('개념 · 문제집 · 목차 모두 시험 범위(목업 기말 = 1.1 · 2장 · 9장)로 고른 가지만 보여 준다', async ({ page }) => {
  await openSubject(page);
  // 목업의 1.2.1 단원은 기말 범위 밖 (문제도 있다)
  const outside = { name: '1.2.1 기본 명령어: ls, cd, pwd', exact: true } as const;
  const concept = page.locator('main[data-tour="read"]');
  await expect(concept.locator('[data-unit]').first()).toBeVisible();
  await expect(concept.getByRole('heading', outside)).toHaveCount(0);
  await page.getByRole('button', { name: '문제집', exact: true }).click();
  await pickAllIfAsked(page);
  const list = workbook(page);
  await expect(list.locator('.wb-question').first()).toBeVisible();
  await expect(list.getByRole('heading', outside)).toHaveCount(0);
  await page.getByRole('button', { name: '목차', exact: true }).click();
  const toc = page.getByRole('navigation', { name: '목차', exact: true });
  await expect(toc.getByRole('button').first()).toBeVisible();
  await expect(toc.getByRole('button', outside)).toHaveCount(0);
});

test('설정 → 문제 풀기 → 한 문제씩: 문제집이 한 문제씩 넘어가고 진행률 · 펫쌤 진행도가 보이며, 목차로 옮기고, 이 기기에 기억한다', async ({ page, isMobile }) => {
  await openSubject(page);
  const settingsButton = page.getByRole('button', { name: '설정', exact: true });
  const settings = page.getByRole('region', { name: '설정', exact: true });
  const toggleSettings = async () => {
    if (isMobile && !await settingsButton.isVisible()) await page.getByRole('navigation', { name: '학습 도구' }).getByRole('button', { name: '목차' }).click();
    await settingsButton.click();
  };
  const pickQuizView = async (name: string) => {
    await toggleSettings();
    const views = settings.getByRole('radiogroup', { name: '문제 풀기' });
    // 기본은 지금 목록 그대로
    await views.getByRole('radio', { name, exact: true }).click();
    await expect(views.getByRole('radio', { name, exact: true })).toHaveAttribute('aria-checked', 'true');
    await toggleSettings();
    await expect(settings).toHaveCount(0);
  };
  await toggleSettings();
  await expect(settings.getByRole('radiogroup', { name: '문제 풀기' }).getByRole('radio', { name: '목록으로', exact: true })).toHaveAttribute('aria-checked', 'true');
  await toggleSettings();
  await pickQuizView('한 문제씩');

  await page.getByRole('button', { name: '문제집', exact: true }).click();
  await pickAllIfAsked(page);
  const one = workbook(page).getByRole('region', { name: '한 문제씩 풀기' });
  await expect(one).toBeVisible();
  await expect(one.locator('.wb-question')).toHaveCount(1);
  const count = one.locator('.solve-count');
  await expect(count).toHaveText(/^\d+ \/ \d+$/);
  const total = Number((await count.textContent())!.split('/')[1]);
  expect(total).toBeGreaterThan(1);
  // 아래: 단원 진행도 점 위에 펫쌤, 이전 · 다음 (폰에서도 화면 안)
  await expect(one.locator('.solve-pet > img')).toBeVisible();
  await expect(one.locator('.solve-dot[aria-current="step"]')).toHaveCount(1);
  const next = one.getByRole('navigation', { name: '문제 넘기기' }).getByRole('button').last();
  await expect(next).toBeInViewport();

  // 마지막 문제면 하나 앞으로 (다음 = 결과 보기)
  if ((await count.textContent())!.startsWith(`${total} /`)) {
    await one.getByRole('button', { name: '‹ 이전' }).click();
    await expect(count).not.toHaveText(new RegExp(`^${total} /`));
  }
  // 고르면 채점되고 진행률이 찬다 (단답이면 건너뛴다)
  const choices = one.locator('.solve-choices button:not(.solve-look)');
  if (await choices.count()) {
    await choices.first().click();
    await expect(one.locator('.solve-choices button.is-hit')).toBeVisible();
    await expect(one.getByRole('progressbar', { name: '이번에 푼 문제' })).toHaveAttribute('aria-valuenow', '1');
    await expect(next).toHaveText('다음 ›');
  }
  const before = await count.textContent();
  await next.click();
  await expect(count).not.toHaveText(before!);
  await expect(one.locator('.wb-question')).toHaveCount(1);

  // 목차에서 단원을 고르면 그 단원 첫 문제로
  const remote = '2.2.3 원격 저장소: push와 pull';
  const menu = page.getByRole('button', { name: '목차', exact: true });
  if (await menu.getAttribute('aria-expanded') !== 'true') await menu.click();
  await page.getByRole('navigation', { name: '목차', exact: true }).getByRole('button', { name: remote, exact: true }).click();
  await expect(one.locator('.solve-where')).toHaveText(remote);

  // 새로고침해도 이 기기는 한 문제씩
  await page.reload();
  const start = page.getByRole('button', { name: '학습 시작' }).first();
  await expect(start.or(page.getByRole('navigation', { name: '학습 도구' }))).toBeVisible();
  if (await start.isVisible()) await start.click();
  if (!await workbook(page).isVisible()) await page.getByRole('button', { name: '문제집', exact: true }).click();
  await pickAllIfAsked(page);
  await expect(workbook(page).getByRole('region', { name: '한 문제씩 풀기' })).toBeVisible();

  // 목록으로 돌리면 지금 방식 그대로
  await pickQuizView('목록으로');
  // 폰은 설정을 목차 판에서 열어서, 목차가 열려 있으면 닫고 본다
  if (isMobile && await menu.getAttribute('aria-expanded') === 'true') await menu.click();
  await expect(workbook(page).getByRole('region', { name: '한 문제씩 풀기' })).toHaveCount(0);
  await expect.poll(() => workbook(page).locator('.wb-question').count()).toBeGreaterThan(1);
});
