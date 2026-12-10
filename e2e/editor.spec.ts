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
  await area.locator('table').evaluate((table) => table.scrollIntoView({ block: 'center' }));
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
  await expect(input).toHaveAttribute('aria-placeholder', /\/ 로 목록·표/);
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

/** 새 포스트잇을 붙이고 입력칸을 돌려준다 */
async function newPostit(page: Page, isMobile: boolean) {
  await open(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await postitTool(page);
  const r = (await page.locator('.read-box').first().boundingBox())!;
  if (isMobile) await page.touchscreen.tap(r.x + 24, r.y + 60); else await page.mouse.click(r.x + 24, r.y + 60);
  const input = page.getByRole('textbox', { name: '포스트잇 내용' });
  await expect(input).toBeFocused();
  return input;
}

test('포스트잇 크기: 표에 맞춰 저절로 넓어지고, 표 버튼이 종이 밖으로 나가지 않고, 글자 색이 제 색으로 보인다', async ({ page, isMobile }, info) => {
  const input = await newPostit(page, isMobile);
  const card = page.locator('.note-card[data-ui="draft"]');
  await input.pressSequentially('/표');
  await input.press('Enter');
  for (let i = 0; i < 3; i++) await input.press('ArrowRight'); // 5칸
  await input.press('Enter');
  const before = (await card.boundingBox())!.width;
  for (const word of ['', '세포벽', '핵막', '리보솜', '미토콘드리아']) { await page.keyboard.type(word); await page.keyboard.press('Tab'); }
  const paper = async () => (await card.boundingBox())!;
  const body = card.locator('.nc-body');
  const over = () => body.evaluate((el) => el.scrollWidth - el.clientWidth);
  if (!isMobile) {
    await expect.poll(async () => (await paper()).width).toBeGreaterThan(before);
    await expect.poll(over).toBeLessThanOrEqual(0); // 표가 다 들어온다
    await expect(page.getByRole('button', { name: '칸 더하기' })).toBeVisible();
  }
  // 표 버튼은 늘 종이 안
  for (const name of ['칸 더하기', '줄 더하기', '이 칸 지우기']) {
    const button = page.getByRole('button', { name });
    if (!await button.count()) continue;
    const b = (await button.boundingBox())!;
    const c = await paper();
    expect(b.x).toBeGreaterThanOrEqual(c.x - 0.5);
    expect(b.x + b.width).toBeLessThanOrEqual(c.x + c.width + 0.5);
    expect(b.y + b.height).toBeLessThanOrEqual(c.y + c.height + 0.5);
  }
  // 글자 색 판: 10개(기본 + 9색)가 모두 다른 색
  await input.locator('th').nth(1).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+Home');
  const bar = page.getByRole('toolbar', { name: '글 모양' });
  await bar.getByRole('button', { name: /글자 색/ }).click();
  const colors = await bar.getByRole('group', { name: '글자 색' }).getByRole('button').evaluateAll((els) => els.map((e) => getComputedStyle(e).color));
  expect(new Set(colors).size).toBe(10);
  await page.screenshot({ path: info.outputPath('포스트잇-표-색판.png') });
  await bar.getByRole('button', { name: '빨강' }).click();
  await expect(input.locator('th .ui-tc-red')).toHaveText(/벽$/); // 폰은 칸이 접혀 Shift+Home이 그 줄만 고른다
  await input.press('Control+Enter');
  await expect(page.locator('.note-card[data-note]')).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('포스트잇-표-저장.png') });
});

test('포스트잇 크기: 일반 창처럼 네 변 · 네 모서리로 늘리고, 새로고침해도 그대로, 두 번 누르면 자동으로', async ({ page, isMobile }, info) => {
  test.setTimeout(90_000);
  const input = await newPostit(page, isMobile);
  await input.pressSequentially('크기 메모');
  await input.press('Control+Enter');
  const card = page.locator('.note-card[data-note]');
  await expect(card).toHaveCount(1);
  const box = async () => (await card.boundingBox())!;
  const auto = await box();
  const edge = async (name: string, dx: number, dy: number) => {
    const b = (await card.locator(`.nc-edge.${name}`).boundingBox())!;
    const at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + dx, at.y + dy, { steps: 6 });
    await page.mouse.up();
  };
  const near = (a: number, b: number) => Math.abs(a - b) < 2;
  // 먼저 줄인 뒤 늘린다 (폰은 기본 폭이 칸 폭에 가깝다)
  await edge('se', -40, 80);
  await expect.poll(async () => { const b = await box(); return near(b.width, auto.width - 40) && near(b.height, auto.height + 80) && near(b.x, auto.x) && near(b.y, auto.y); }).toBe(true);
  // 왼쪽 위 모서리: 오른쪽 아래는 그대로
  await edge('nw', 20, 30);
  await expect.poll(async () => { const b = await box(); return near(b.x, auto.x + 20) && near(b.y, auto.y + 30) && near(b.width, auto.width - 60) && near(b.height, auto.height + 50); }).toBe(true);
  for (const [name, dx, dy] of [['e', 15, 0], ['w', -15, 0], ['s', 0, 15], ['n', 0, -15], ['ne', 5, -5], ['sw', -5, 5]] as const) {
    const from = await box();
    await edge(name, dx, dy);
    await expect.poll(async () => { const b = await box(); return near(b.width, from.width + Math.abs(dx)) && near(b.height, from.height + Math.abs(dy)); }, { message: name }).toBe(true);
  }
  await page.screenshot({ path: info.outputPath('포스트잇-늘린-크기.png') });
  // 키보드
  const keyed = await box();
  await card.getByRole('button', { name: '포스트잇 크기 조절' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => near((await box()).height, keyed.height + 12)).toBe(true);
  const last = await box();
  // 자리만 옮겨도 크기는 그대로
  const strip = (await card.locator('.nc-strip').boundingBox())!;
  const grab = { x: strip.x + strip.width * 0.7, y: strip.y + strip.height / 2 };
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x, grab.y + 40, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => { const b = await box(); return near(b.y, last.y + 40) && near(b.width, last.width) && near(b.height, last.height); }).toBe(true);
  // 새로고침해도 같은 크기
  await page.reload();
  await expect(card).toHaveCount(1);
  await expect.poll(async () => { const b = await box(); return near(b.width, last.width) && near(b.height, last.height); }).toBe(true);
  // 다시 자동
  await expect(page.locator('.note-card .ed-prose')).toBeVisible();
  await card.locator('.nc-edge.se').dblclick();
  await expect.poll(async () => { const b = await box(); return near(b.width, auto.width) && near(b.height, auto.height); }).toBe(true);
  // 키보드로도: 방향키로 늘리고 Enter로 자동
  await card.getByRole('button', { name: '포스트잇 크기 조절' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => near((await box()).height, auto.height + 12)).toBe(true);
  await page.keyboard.press('Enter');
  await expect.poll(async () => near((await box()).height, auto.height)).toBe(true);
});

test('✏️ 고치기: ? 를 누르면 쓰는 법, 바깥을 누르면 닫힌다', async ({ page }) => {
  await open(page);
  await startEdit(page);
  const help = page.getByRole('note', { name: '쓰는 법' });
  await page.getByRole('button', { name: '쓰는 법' }).click();
  await expect(help).toContainText('목록 · 표');
  await expect(help).toContainText('Ctrl');
  // 판 바깥(입력칸 오른쪽 아래 끝)을 누르면 닫힌다
  const area = page.getByRole('textbox', { name: '개념' }).last();
  const box = (await area.boundingBox())!;
  await area.click({ position: { x: box.width - 8, y: box.height - 8 } });
  await expect(help).toHaveCount(0);
});
