import { expect, test, type Locator, type Page } from '@playwright/test';
import { pickAllIfAsked } from './filter';

/**
 * 펜툴은 AI가 만든 모든 글에 (2026-11-30): 펫쌤 설명 · 문제 질문 · 선지까지, 개념과 📒 문제집 어디서나.
 * 남의 과목 글은 ✏️로 내 화면에만 고치고(점 표시), ↺ 원래대로 돌린다. PC만 — 폰 펜 동작은 study.spec이 본다.
 */
test.skip(({ isMobile }) => isMobile, 'PC에서만');

async function open(page: Page, url = '/') {
  await page.addInitScript(() => {
    localStorage.setItem('wingwing:home-tour-v1', '1');
    localStorage.setItem('wingwing:tour-v1', '1');
    localStorage.setItem('wingwing:show-notes', '1'); // 🐾 펫쌤 설명 펼치기
  });
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (tour) => {
    await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
  });
  await page.goto(url);
  await page.getByRole('button', { name: '학습 시작' }).first().click();
  await expect(page.locator('.read-box').first()).toBeVisible();
}

const pen = (page: Page) => page.getByRole('toolbar', { name: '펜툴' });

/** 글 안 첫 글자 몇 개를 끌어 칠한다 */
async function drag(page: Page, text: Locator) {
  await text.scrollIntoViewIfNeeded();
  const line = await text.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node: Text | null = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n as Text).data.trim().length >= 4) { node = n as Text; break; }
    const t = node!;
    const i = t.data.search(/\S/);
    const range = document.createRange();
    range.setStart(t, i);
    range.setEnd(t, Math.min(t.data.length, i + 4));
    const r = range.getClientRects()[0]!;
    return { start: r.left + 1, end: r.right - 1, y: r.top + r.height / 2 };
  });
  await page.mouse.move(line.start, line.y);
  await page.mouse.down();
  await page.mouse.move(line.end, line.y, { steps: 5 });
  await page.mouse.up();
}

const savedMarks = (page: Page) => page.evaluate(async (portPath) => {
  const { createMockPort } = await import(portPath) as typeof import('../src/data/mock/mockPort');
  const port = createMockPort();
  const subject = (await port.listSubjects())[0]!;
  return (await port.listMarks(subject.id)).map((m) => (m.quizId ? `quiz:${m.quizPart}` : 'block'));
}, '/src/data/mock/mockPort.ts');

test('펫쌤 설명에도 형광펜을 칠한다', async ({ page }) => {
  await open(page);
  await pen(page).getByRole('button', { name: '형광펜', exact: true }).click();
  await drag(page, page.locator('.read-supp [data-mark-block]').first());
  await expect.poll(() => savedMarks(page)).toEqual(['block']);
});

test('📒 문제집에서도 질문 · 선지에 칠하고, 펜을 든 동안 선지를 눌러도 답이 골라지지 않는다', async ({ page }) => {
  await open(page);
  await page.locator('button[data-tour="notes"]').click();
  await pickAllIfAsked(page);
  const book = page.getByRole('region', { name: '문제집', exact: true });
  await expect(book).toBeVisible();
  // 문제집에선 포스트잇 도구는 못 쓴다
  await expect(pen(page).getByRole('button', { name: '포스트잇' })).toBeDisabled();
  await pen(page).getByRole('button', { name: '형광펜', exact: true }).click();
  const card = book.locator('.solve-card').filter({ has: page.locator('.solve-choices:not(.is-ox) [data-mark-block]') }).first();
  await drag(page, card.locator('.solve-question'));
  const choice = card.locator('.solve-choices [data-mark-block]').first();
  await drag(page, choice);
  await expect.poll(async () => (await savedMarks(page)).sort()).toEqual(['quiz:c0', 'quiz:q']);
  await expect(card.locator('.solve-choices button[aria-pressed="true"]')).toHaveCount(0);
});

test('남의 과목 글은 ✏️로 내 화면에만 고치고 ↺ 원래대로 돌린다', async ({ page }) => {
  await open(page, '/?viewer=1');
  const block = page.locator('.blk-concept, .blk-item').first();
  const body = block.locator('[data-mark-block]').first();
  const before = (await body.innerText()).trim();
  await block.hover();
  await block.getByRole('button', { name: /고치기$/ }).click();
  const area = page.getByRole('textbox', { name: /^(설명|개념)$/ }).last();
  await area.fill('내가 고친 글');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.blk-mine-dot')).toHaveCount(1);
  await expect(page.getByText('내가 고친 글', { exact: true })).toBeVisible();

  const mine = page.locator('.blk').filter({ has: page.locator('.blk-mine-dot') }).first();
  await mine.hover();
  await mine.getByRole('button', { name: /고치기$/ }).click();
  await page.getByRole('button', { name: '원래대로' }).click();
  await expect(page.locator('.blk-mine-dot')).toHaveCount(0);
  await expect(page.getByText(before.split('\n')[0]!.slice(0, 8)).first()).toBeVisible();
});
