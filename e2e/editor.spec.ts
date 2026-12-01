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
  // 새 기능 소식은 2초쯤 뒤에 뜬다 — 고치는 도중에 떠서 닫히면 편집기 초점이 빠지므로 먼저 띄워 닫는다 (study.spec과 같은 방법)
  const news = page.getByRole('dialog', { name: '사용법 안내' });
  if (await news.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await page.locator('.read h1').first().hover();
    await expect(news).toHaveCount(0);
  }
}

/** 폰 펜툴은 아래 막대 펜 버튼을 눌러야 말풍선으로 열린다 (study.spec과 같은 방법). PC는 늘 보임 */
async function postitTool(page: Page) {
  const button = page.getByRole('navigation', { name: '학습 도구' }).getByRole('button', { name: '펜툴', exact: true });
  if (await button.count() && await button.getAttribute('aria-expanded') === 'false') await button.click();
  await page.getByRole('toolbar', { name: '펜툴' }).getByRole('button', { name: '포스트잇', exact: true }).click();
}

async function startEdit(page: Page) {
  const block = page.locator('.blk-concept, .blk-item').first();
  await block.hover();
  await block.getByRole('button', { name: /고치기$/ }).click();
  const area = page.getByRole('textbox', { name: '개념' }).last();
  await expect(area).toBeFocused();
  return area;
}

test('✏️ 고치기: 목록 · 굵게 · 형광펜이 치는 순간 모양, / 표(크기 고르기 · + 버튼), 글 모양 막대(색 · 기울임 · 취소선 · 초기화), 저장한 화면도 같다', async ({ page }, info) => {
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

  // / 메뉴는 점 목록 · 번호 목록 · 표 · 수식 · 구분선만
  await area.pressSequentially('/');
  const menu = page.getByRole('listbox', { name: '블록 넣기' });
  await expect(menu.getByRole('option')).toHaveText([/점 목록/, /번호 목록/, /표/, /수식/, /구분선/]);
  await page.screenshot({ path: info.outputPath('편집기-슬래시-메뉴.png') });
  await area.pressSequentially('표');
  await area.press('Enter');
  // 표 크기 고르기: 방향키로 3 × 3 (머리줄 포함)
  const sizer = page.getByRole('group', { name: '표 크기 고르기' });
  await expect(sizer).toBeVisible();
  await area.press('ArrowRight');
  await area.press('ArrowDown');
  await expect(sizer).toContainText('3 × 3');
  await page.screenshot({ path: info.outputPath('편집기-표-크기.png') });
  await area.press('Enter');
  await expect(area.locator('table tr')).toHaveCount(3);
  await expect(area.locator('table tr').first().locator('th')).toHaveCount(3);
  await page.keyboard.type('용어');
  await page.keyboard.press('Tab');
  await page.keyboard.type('뜻');
  await expect(area.locator('table th').first()).toHaveText('용어');
  // 표 + : 오른쪽 끝은 칸, 아래 끝은 줄
  await page.getByRole('button', { name: '칸 더하기' }).click();
  await expect(area.locator('table tr').first().locator('th')).toHaveCount(4);
  await page.getByRole('button', { name: '줄 더하기' }).click();
  await expect(area.locator('table tr')).toHaveCount(4);
  // 지우기는 커서가 든 칸(열) — 새로 더한 마지막 칸을 지운다
  await area.locator('table tr').first().locator('th').last().click();
  await page.getByRole('button', { name: '이 칸 지우기' }).click();
  await expect(area.locator('table tr').first().locator('th')).toHaveCount(3);
  await page.screenshot({ path: info.outputPath('편집기-표.png') });

  // 글을 끌어 고르면 막대: 굵게 · 기울임 · 취소선 · 글자 색 · 형식 초기화
  await area.locator('table th').first().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+Home');
  const bar = page.getByRole('toolbar', { name: '글 모양' });
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: '기울임' }).click();
  await expect(area.locator('table th em')).toHaveText('용어');
  await bar.getByRole('button', { name: /글자 색/ }).click();
  await bar.getByRole('button', { name: '빨강' }).click();
  await expect(area.locator('table th .ui-tc-red')).toHaveText('용어');
  await page.screenshot({ path: info.outputPath('편집기-글-모양.png') });
  await page.keyboard.press('Control+Shift+X');
  await expect(area.locator('table th del, table th s')).toHaveCount(1);
  await bar.getByRole('button', { name: '형식 초기화' }).click();
  await expect(area.locator('table th em, table th .ui-tc-red, table th del, table th s')).toHaveCount(0);
  await bar.getByRole('button', { name: /글자 색/ }).click();
  await bar.getByRole('button', { name: '파랑' }).click();

  await expect(save).toBeEnabled();
  await area.press('Control+Enter');
  await expect(area).toHaveCount(0);
  const read = page.locator('.blk-concept, .blk-item').first();
  await expect(read.locator('li').filter({ hasText: '첫 점' })).toHaveCount(1);
  await expect(read.locator('strong', { hasText: '굵은' })).toHaveCount(1);
  await expect(read.locator('mark', { hasText: '형광' })).toHaveCount(1);
  await expect(read.locator('table th .ui-tc-blue')).toHaveText('용어');
  await expect(read.locator('table tr')).toHaveCount(4);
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

test('포스트잇: / 메뉴가 종이 밖까지 보이고, 고르면 포스트잇은 그대로 열려 있다', async ({ page, isMobile }) => {
  await open(page);
  await postitTool(page);
  const r = (await page.locator('.read-box').first().boundingBox())!;
  if (isMobile) await page.touchscreen.tap(r.x + r.width * 0.3, r.y + 40); else await page.mouse.click(r.x + r.width * 0.3, r.y + 40);
  const input = page.getByRole('textbox', { name: '포스트잇 내용' });
  await expect(input).toBeFocused();
  await input.pressSequentially('- 첫 메모');
  await input.press('Enter');
  await input.pressSequentially('/');
  const menu = page.getByRole('listbox', { name: '블록 넣기' });
  await expect(menu.getByRole('option', { name: /번호 목록/ })).toBeVisible();
  // 판은 종이 밖(body)에 그려져 잘리지 않는다
  expect(await menu.evaluate((el) => !el.closest('.note-card'))).toBe(true);
  await menu.getByRole('option', { name: /번호 목록/ }).click();
  await expect(input).toBeVisible();
  await expect(input.locator('ol li')).toHaveCount(2); // 점 목록 안에서 고르면 그 목록이 번호 목록으로
  await input.press('Control+Enter');
  // 저장된 포스트잇(data-note)에 번호 목록 그대로
  await expect(page.locator('.note-card[data-note] ol li')).toHaveCount(2);
});

test('포스트잇 표: 본문을 스크롤해도 + 버튼이 표를 따라온다', async ({ page, isMobile }) => {
  await open(page);
  await postitTool(page);
  const r = (await page.locator('.read-box').first().boundingBox())!;
  if (isMobile) await page.touchscreen.tap(r.x + r.width * 0.3, r.y + 40); else await page.mouse.click(r.x + r.width * 0.3, r.y + 40);
  const input = page.getByRole('textbox', { name: '포스트잇 내용' });
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('aria-placeholder', /\/ 목록·표/);
  await input.pressSequentially('/표');
  await input.press('Enter');
  await input.press('Enter');
  const table = input.locator('table');
  const add = page.getByRole('button', { name: '칸 더하기' });
  await expect(add).toBeVisible();
  const gap = async () => {
    const t = (await table.boundingBox())!;
    const b = (await add.boundingBox())!;
    return { x: Math.round(b.x - (t.x + t.width)), y: Math.round(b.y - t.y) };
  };
  const before = await gap();
  const tableY = (await table.boundingBox())!.y;
  // 개념 칸을 조금 스크롤한다 (포스트잇은 본문과 함께 움직인다)
  await page.locator('.col-2').first().evaluate(async (el) => {
    const { allowScroll } = await import('/src/features/subject/notes/scrollKeeper.ts');
    allowScroll();
    el.scrollTop += 60;
  });
  await expect.poll(async () => (await table.boundingBox())!.y).not.toBe(tableY); // 정말 움직였는지
  await expect.poll(gap).toEqual(before);
});

test('✏️ 고치기: ? 를 누르면 쓰는 법, 바깥을 누르면 닫힌다', async ({ page }) => {
  await open(page);
  await startEdit(page);
  const help = page.getByRole('note', { name: '쓰는 법' });
  await page.getByRole('button', { name: '쓰는 법' }).click();
  await expect(help).toContainText('점 목록 · 번호 목록 · 표');
  await expect(help).toContainText('Ctrl');
  // 판 바깥(입력칸 오른쪽 아래 끝)을 누르면 닫힌다
  const area = page.getByRole('textbox', { name: '개념' }).last();
  const box = (await area.boundingBox())!;
  await area.click({ position: { x: box.width - 8, y: box.height - 8 } });
  await expect(help).toHaveCount(0);
});
