import { expect, test, type Locator, type Page } from '@playwright/test';
import { pickAllIfAsked } from './filter';

/**
 * 펜툴은 AI가 만든 모든 글에 (2026-11-30): 펫쌤 설명 · 문제 질문 · 선지까지, 개념과 📒 문제집 어디서나.
 * 글자를 끌어 고르면 그 자리에 펜툴이 뜬다 — [복사] | [지우개] | [색] [형광펜] [밑줄] (2026-12-12).
 * 누구 과목이든 글은 ✏️로 내 화면에만 고치고, 🕘에서 내 버전과 원래 글을 오간다. PC만 — 폰 펜 동작은 study.spec이 본다.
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

/** 글 안 첫 글자 몇 개를 끌어 고른다 — 펜툴이 그 위에 뜬다 */
async function drag(page: Page, text: Locator) {
  await text.scrollIntoViewIfNeeded();
  // 스크롤하면 아직 안 그린 단원의 높이가 실제 높이로 바뀌며 글이 한 번 더 움직인다 — 멈춘 뒤에 잰다.
  // 바로 재면 움직이기 전 자리를 끌어서 아무것도 안 칠해진다 (2026-12-11 글꼴을 바꾸며 높이 차가 커져 드러났다)
  await text.evaluate((el) => new Promise<void>((done) => {
    let last = NaN;
    let still = 0;
    const tick = () => {
      const top = el.getBoundingClientRect().top;
      still = top === last ? still + 1 : 0;
      last = top;
      if (still >= 10) done(); else requestAnimationFrame(tick);
    };
    tick();
  }));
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
  await expect(pen(page)).toBeVisible();
}

/** 끌어 고른 뒤 펜툴에서 형광펜 · 밑줄을 누른다 */
async function paint(page: Page, text: Locator, style: '형광펜' | '밑줄' = '형광펜') {
  await drag(page, text);
  await pen(page).getByRole('button', { name: style, exact: true }).click();
  await expect(pen(page)).toHaveCount(0);
}

test('글자를 끌어 고르면 펜툴이 뜨고, 달아 둔 표시를 누르면 그 자리에서 색 · 종류를 바꾸고 지운다', async ({ page }) => {
  await open(page);
  const text = page.locator('.read-supp [data-mark-block]').first();
  await drag(page, text);
  // [복사] | [지우개] | [네 색] | [형광펜] [밑줄] — 포스트잇은 펜툴에 없다(개념 오른쪽 아래 버튼)
  expect(await pen(page).getByRole('button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label'))))
    .toEqual(['복사', '지우개', '노랑 펜', '초록 펜', '파랑 펜', '분홍 펜', '형광펜', '밑줄']);
  await expect(pen(page).getByRole('button', { name: '지우개' })).toBeDisabled();
  // 색을 고르면 그 색으로 칠한다
  await pen(page).getByRole('button', { name: '초록 펜' }).click();
  await expect(pen(page).getByRole('button', { name: '초록 펜' })).toHaveAttribute('aria-pressed', 'true');
  await pen(page).getByRole('button', { name: '형광펜', exact: true }).click();
  const count = (name: string) => page.evaluate((n) => CSS.highlights.get(n)?.size ?? 0, name);
  await expect.poll(() => count('pen-highlight-green')).toBe(1);
  await expect(pen(page)).toHaveCount(0);
  const tap = async () => {
    const at = await page.evaluate(() => {
      const range = [...CSS.highlights].filter(([n]) => n.startsWith('pen-')).flatMap(([, h]) => [...h])[0] as Range;
      const r = range.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.click(at.x, at.y);
  };
  const pop = page.getByRole('toolbar', { name: '펜 표시 바꾸기' });
  await tap();
  // 지우개가 맨 왼쪽, 그 뒤로 구분선 · 네 색 · 구분선 · 종류
  expect(await pop.getByRole('button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label'))))
    .toEqual(['지우개', '노랑 펜', '초록 펜', '파랑 펜', '분홍 펜', '형광펜', '밑줄']);
  await expect(pop.locator('.pen-sep')).toHaveCount(2);
  await pop.getByRole('button', { name: '파랑 펜' }).click();
  await expect.poll(() => count('pen-highlight-blue')).toBe(1);
  await pop.getByRole('button', { name: '밑줄' }).click();
  await expect.poll(() => count('pen-underline-blue')).toBe(1);
  expect(await count('pen-highlight-blue')).toBe(0);
  await page.screenshot({ path: test.info().outputPath('pop.png') });
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  // 같은 곳을 다시 고르면 [지우개]로 지운다
  await drag(page, text);
  await pen(page).getByRole('button', { name: '지우개' }).click();
  await expect.poll(() => savedMarks(page)).toEqual([]);
});

const savedMarks = (page: Page) => page.evaluate(async (portPath) => {
  const { createMockPort } = await import(portPath) as typeof import('../src/data/mock/mockPort');
  const port = createMockPort();
  const subject = (await port.listSubjects())[0]!;
  return (await port.listMarks(subject.id)).map((m) => (m.quizId ? `quiz:${m.quizPart}` : 'block'));
}, '/src/data/mock/mockPort.ts');

test('펫쌤 설명에도 형광펜을 칠한다', async ({ page }) => {
  await open(page);
  await paint(page, page.locator('.read-supp [data-mark-block]').first());
  await expect.poll(() => savedMarks(page)).toEqual(['block']);
});

test('📒 문제집에서도 질문 · 선지에 칠하고, 선지 글자를 끌어 골라도 답이 골라지지 않는다', async ({ page }) => {
  await open(page);
  await page.locator('button[data-tour="notes"]').click();
  await pickAllIfAsked(page);
  const book = page.getByRole('region', { name: '문제집', exact: true });
  await expect(book).toBeVisible();
  // 개념을 끄고 문제집만 보면 포스트잇 버튼은 없다 (개념에서만)
  await page.getByRole('navigation', { name: '학습 도구' }).getByRole('button', { name: '개념', exact: true }).click();
  await expect(page.getByRole('button', { name: '포스트잇', exact: true })).toHaveCount(0);
  const card = book.locator('.solve-card').filter({ has: page.locator('.solve-choices:not(.is-ox) [data-mark-block]') }).first();
  await paint(page, card.locator('.solve-question'));
  const choice = card.locator('.solve-choices [data-mark-block]').first();
  await paint(page, choice);
  await expect.poll(async () => (await savedMarks(page)).sort()).toEqual(['quiz:c0', 'quiz:q']);
  await expect(card.locator('.solve-choices button[aria-pressed="true"]')).toHaveCount(0);
  // 답한 뒤에도 선지 글자에 칠한다 — 답한 선지는 disabled 버튼이라 mouseup이 오지 않아 펜툴이 안 뜨던 것 (2026-12-14)
  await card.locator('.solve-choices li button').first().click();
  await expect(card.locator('.solve-choices button:disabled').first()).toBeVisible();
  await paint(page, card.locator('.solve-choices button [data-mark-block]').nth(1));
  await expect.poll(async () => (await savedMarks(page)).sort()).toEqual(['quiz:c0', 'quiz:c1', 'quiz:q']);
});

for (const [who, url] of [['내 과목', '/'], ['남의 과목', '/?viewer=1']] as const) {
  test(`${who}: ✏️는 내 화면 글만 고치고, 🕘에서 내 버전과 원래 글을 오간다`, async ({ page }) => {
    await open(page, url);
    const block = page.locator('.blk-concept, .blk-item').first();
    const before = (await block.locator('[data-mark-block]').first().innerText()).trim().split('\n')[0]!.slice(0, 8);
    const edit = async (text: string) => {
      await block.hover();
      await block.getByRole('button', { name: /고치기$/ }).click();
      await page.getByRole('textbox', { name: /^(설명|개념)$/ }).last().fill(text);
      await expect(page.getByRole('button', { name: '원래대로' })).toHaveCount(0);
      await page.getByRole('button', { name: '저장', exact: true }).click();
      await expect(block.getByText(text, { exact: true })).toBeVisible();
    };
    const history = page.locator('.ed-hist button');
    const openHistory = async () => {
      await block.hover();
      await block.getByRole('button', { name: /버전 기록$/ }).click();
      await expect(history.first()).toBeVisible();
    };
    await edit('첫 글');
    await edit('둘째 글');
    await expect(page.locator('.blk-mine-dot')).toHaveCount(0);

    // 첫 글 · 둘째 글 · 원래 글
    await openHistory();
    await expect(history).toHaveCount(3);
    await expect(history.first()).toContainText('지금');
    await history.last().click();
    await page.getByRole('button', { name: '이 버전으로 되돌리기' }).click();
    await expect(block.getByText(before).first()).toBeVisible();

    // 원래 글로 돌려도 내 버전은 남아 있다
    await openHistory();
    await expect(history).toHaveCount(3);
    await expect(history.last()).toContainText('지금');
    await history.nth(1).click();
    await page.getByRole('button', { name: '이 버전으로 되돌리기' }).click();
    await expect(block.getByText('첫 글', { exact: true })).toBeVisible();

    // 공식 글(리비전)은 그대로
    const official = await page.evaluate(async (portPath) => {
      const { createMockPort } = await import(portPath) as typeof import('../src/data/mock/mockPort');
      const port = createMockPort();
      const snap = await port.getSnapshot((await port.listSubjects())[0]!.id);
      return Object.values(snap.revisions).filter((r) => r.source === 'user-edit' && /^(첫|둘째) 글$/.test(r.markdown)).length;
    }, '/src/data/mock/mockPort.ts');
    expect(official).toBe(0);
  });
}
