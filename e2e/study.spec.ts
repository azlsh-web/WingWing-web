import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * 사용자 행동 하나를 처음부터 끝까지 따라간다 (재설계 화면, 2026-11-27):
 * 홈 → 과목 → ☰ 목차로 옮겨 가기 → 📒 맨 위 유형 · 문제집 · 상태 → N문제 풀기 → 범위 판 → 풀이 → 새로고침 뒤에도 기록 유지.
 * 🎧 듣기(개념 오른쪽 아래), 📒 오답노트(범위 판 → 목록 → ▶ 다 풀기), 빈칸도 확인한다.
 * 완료 기준: 화면에 보이는 것(문구·개수·기록)과 저장된 상태(새로고침 후)를 모두 확인한다.
 */

/**
 * 사용법 안내(처음 들어올 때, 새 기능 소식)는 언제 뜰지 모른다.
 * 뜨는 순간마다 자동으로 닫도록 걸어 두어, 아래 시나리오가 안내에 막히지 않게 한다.
 */
async function ignoreTours(page: Page, usePaper = false) {
  // 처음 들어올 때의 안내는 "이미 봤다"고 기억해 두고 시작한다 (키는 src/features/*/Tour.tsx와 같다)
  await page.addInitScript((paper) => {
    if (!paper && !localStorage.getItem('wingwing.quizPaper')) localStorage.setItem('wingwing.quizPaper', 'cards');
    localStorage.setItem('wingwing:home-tour-v1', '1');
    localStorage.setItem('wingwing:tour-v1', '1');
  }, usePaper);
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (tour) => {
    await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
  });
}

async function openSubject(page: Page, usePaper = false) {
  await ignoreTours(page, usePaper);
  await page.goto('/');
  await page.getByRole('button', { name: '학습 시작' }).first().click();
  await expect(page.locator('.read-box').first()).toBeVisible();
  // 새 기능 소식은 들어오고 2초쯤 뒤에 뜬다 — "도전!" 같은 팝업이 열린 뒤에 뜨면 그 팝업에 가려 닫지 못한다(폰에서 자주).
  // 먼저 떠서 닫히게 둔다: 아무 동작이나 하면 ignoreTours 처리기가 닫는다
  const news = page.getByRole('dialog', { name: '사용법 안내' });
  if (await news.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await page.locator('.read h1').first().hover();
    await expect(news).toHaveCount(0);
  }
}

/** PC는 왼쪽 버튼 줄, 폰은 아래 막대 — 이름은 같다 */
const rail = (page: Page) => page.getByRole('navigation', { name: '학습 도구' });
const viewToggle = (page: Page) => page.getByRole('button', { name: '개념과 오답노트 전환' });
const workbook = (page: Page) => page.getByRole('region', { name: '오답노트', exact: true });
async function openWorkbook(page: Page) {
  if (!await workbook(page).isVisible()) await viewToggle(page).click();
  await expect(workbook(page)).toBeVisible();
  return workbook(page);
}
async function openPracticeScope(page: Page) {
  const list = await openWorkbook(page);
  await list.getByRole('button', { name: /^\d+문제 풀기$/ }).click();
  return page.getByRole('region', { name: '오답노트 범위 고르기' });
}
async function pickAllScope(panel: Locator) {
  const all = panel.getByRole('button', { name: '모두 선택' });
  if (await all.isEnabled()) await all.click();
}
async function startScope(panel: Locator) {
  await pickAllScope(panel);
  await panel.getByRole('button', { name: /^시작 · 문제/ }).click();
}
async function startWorkbookPractice(page: Page) {
  await startScope(await openPracticeScope(page));
}
/** 단추 줄에서 want에 맞는 것만 켠다 — 하나는 늘 켜져 있어야 하니 먼저 켜고 나중에 끈다 */
async function pressOnly(group: Locator, want: RegExp[]) {
  const buttons = group.locator('button[aria-pressed]');
  const names = (await buttons.allTextContents()).map((t) => t.trim());
  const hit = (n: string) => want.some((w) => w.test(n));
  for (let i = 0; i < names.length; i++) if (hit(names[i]!) && await buttons.nth(i).getAttribute('aria-pressed') !== 'true') await buttons.nth(i).click();
  for (let i = 0; i < names.length; i++) if (!hit(names[i]!) && await buttons.nth(i).getAttribute('aria-pressed') === 'true') await buttons.nth(i).click();
}
/**
 * 📒 오답노트에서 유형(기본 OX만) · 상태(기본 셋 다)를 고르고 [N문제 풀기] → 범위 판(과목 전체)에서 시작한다.
 * 목록에 보이던 문제 수를 돌려준다 — 풀이는 그 수만큼이다.
 */
async function startOx(page: Page, { openBook, shuffle = false, formats = [/^OX/], results = [/./] }: { openBook?: boolean; shuffle?: boolean; formats?: RegExp[]; results?: RegExp[] } = {}) {
  const list = await openWorkbook(page);
  await pressOnly(list.getByRole('group', { name: '문제 유형' }), formats);
  await pressOnly(list.getByRole('group', { name: '풀이 상태' }), results);
  const panel = await openPracticeScope(page);
  await pickAllScope(panel);
  const n = Number((await panel.getByRole('button', { name: /^시작 · 문제/ }).textContent())?.match(/(\d+)개/)?.[1]);
  if (openBook !== undefined) {
    const sw = panel.getByRole('switch', { name: /^풀이 방식/ });
    if (await sw.getAttribute('aria-checked') !== String(openBook)) await sw.click();
  }
  const order = panel.getByRole('switch', { name: /^문제 순서/ });
  if (await order.getAttribute('aria-checked') !== String(shuffle)) await order.click();
  await panel.getByRole('button', { name: /^시작 · 문제/ }).click();
  return n;
}

test('홈에서 과목을 열면 개념 본문이 보이고, ☰ 목차에 장이 있다', async ({ page }) => {
  await ignoreTours(page);
  await page.goto('/');
  await expect(page.getByText('오픈소스SW입문 (샘플)').first()).toBeVisible();
  await page.getByRole('button', { name: '학습 시작' }).first().click();
  // 개념은 늘 과목 전체가 펼쳐져 있다
  await expect(page.getByText('리눅스 = 커널').first()).toBeVisible();
  await rail(page).getByRole('button', { name: '목차' }).click();
  await expect(page.getByRole('button', { name: '1장 리눅스 기초' }).first()).toBeVisible();
});

test('홈은 학기 글자와 과목만: ‹ ›로 한 학기씩 넘기고, 고른 학기를 기억한다', async ({ page }) => {
  await ignoreTours(page);
  await page.goto('/');
  // 홈에는 ⌂ · ⚙가 없다 (과목 안에만)
  await expect(page.getByRole('button', { name: /학습 시작/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: '설정' })).toHaveCount(0);
  const term = page.getByRole('navigation', { name: '학기' });
  const now = (await term.textContent()) ?? '';
  // 지난 학년도 과목을 하나 만든다 (＋ 과목 추가 → 만들면 🪄 마술봉으로 간다)
  await page.getByRole('button', { name: '과목 추가' }).first().click();
  await page.getByLabel('과목명').fill('일반화학');
  await page.locator('select[aria-label="학년도"]').selectOption({ index: 0 });
  await page.getByRole('button', { name: '과목 만들기' }).click();
  await expect(page).toHaveURL(/#\/make/);
  await page.goto('/');
  await expect(term).toHaveText(now);
  await term.getByRole('button', { name: '앞 학기' }).click();
  await expect(page.getByRole('button', { name: /일반화학 학습 시작/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /오픈소스SW입문/ })).toHaveCount(0);
  // 새로 고쳐도 고른 학기 그대로
  await page.reload();
  await expect(page.getByRole('button', { name: /일반화학 학습 시작/ })).toBeVisible();
  await term.getByRole('button', { name: '다음 학기' }).click();
  await expect(term).toHaveText(now);
  await expect(page.getByRole('button', { name: /오픈소스SW입문/ }).first()).toBeVisible();
});

test('✎는 내 과목에만: 누르면 그 과목 관리 판(🪄 · 정보 · 달력)이 뜨고 바깥을 누르면 닫힌다', async ({ page }) => {
  await ignoreTours(page);
  await page.goto('/');
  await page.getByRole('button', { name: /오픈소스SW입문 \(샘플\) 고치기/ }).click();
  const panel = page.getByRole('dialog', { name: '오픈소스SW입문 (샘플)' });
  await expect(panel.getByRole('button', { name: '🪄 마술봉' })).toBeVisible();
  await expect(panel.getByRole('button', { name: '과목 정보 고치기' })).toBeVisible();
  await expect(panel.getByLabel(/달력/)).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(panel).toBeHidden();
  // 친구(열람자) 화면엔 ✎ · ＋ 과목 추가가 없다
  await page.goto('/?viewer=1');
  await expect(page.getByRole('button', { name: /학습 시작/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /고치기/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '과목 추가' })).toHaveCount(0);
});

test('목차 버튼으로 열고 닫거나 왼쪽 도구를 골라도 PC 개념은 화면 가운데에 있다', async ({ page, isMobile }) => {
  await openSubject(page);
  const reading = page.locator('main.col-2 .read');
  const toolBar = rail(page);
  const toggle = toolBar.getByRole('button', { name: '목차' });
  await expect(toolBar.getByRole('button')).toHaveCount(isMobile ? 2 : 8);
  await expect(toolBar.getByRole('button', { name: '개념과 오답노트 전환' })).toHaveCount(isMobile ? 1 : 0);
  await expect(viewToggle(page).locator('img')).toHaveAttribute('src', '/icons/books-concept.svg');
  await expect(viewToggle(page)).toHaveAttribute('aria-pressed', 'false');
  if (isMobile) {
    const floating = page.getByRole('group', { name: '개념 도구' });
    await expect(floating.getByRole('button', { name: '듣기', exact: true })).toBeVisible();
    await expect(floating.getByRole('button', { name: '셀로판지' })).toBeVisible();
    expect((await floating.boundingBox())!.y).toBeLessThan((await toolBar.boundingBox())!.y);
  }
  await expect(workbook(page)).toHaveCount(0);
  const readPosition = async () => {
    const box = await reading.boundingBox();
    return box && { x: box.x, width: box.width };
  };
  const before = await readPosition();
  if (!isMobile) {
    expect(before).not.toBeNull();
    expect(before!.x + before!.width / 2).toBeCloseTo(page.viewportSize()!.width / 2, 0);
  }
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle.locator('svg')).toHaveClass(/lucide-x/);
  const toc = page.locator('.toc-open');
  if (isMobile) {
    await expect(toc.getByRole('button', { name: '홈으로' })).toBeVisible();
    await expect(toc.getByRole('button', { name: '설정', exact: true })).toBeVisible();
  }
  if (!isMobile) {
    expect(await readPosition()).toEqual(before);
    expect((await toc.boundingBox())!.x).toBeCloseTo((await toolBar.boundingBox())!.width, 0);
  }
  await page.getByRole('button', { name: '2.2.3 원격 저장소: push와 pull', exact: true }).first().click();
  await expect(page.getByText('pull = fetch + merge')).toBeInViewport();
  await expect(toc).toHaveCount(isMobile ? 0 : 1);
  if (isMobile) return;

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle.locator('svg')).toHaveClass(/lucide-menu/);
  const picker = page.locator('aside.sheet.pick');
  const settings = toolBar.getByRole('button', { name: '설정', exact: true });
  await settings.click();
  await expect(picker).toHaveCount(0);
  const settingsPanel = page.locator('.set-float');
  expect((await settingsPanel.boundingBox())!.x).toBeCloseTo((await toolBar.boundingBox())!.width, 0);
  expect(await readPosition()).toEqual(before);
  await settings.click();
  await expect(settingsPanel).toHaveCount(0);
});

test('설정을 열어도 오른쪽 아래 단추는 같은 자리에 남는다', async ({ page, isMobile }) => {
  await openSubject(page);
  const settings = page.getByRole('region', { name: '설정', exact: true });
  const openSettings = async () => {
    if (isMobile) await rail(page).getByRole('button', { name: '목차' }).click();
    await page.getByRole('button', { name: '설정', exact: true }).click();
    await expect(settings).toBeVisible();
  };
  const cello = page.getByRole('button', { name: '셀로판지', exact: true });
  const before = await cello.boundingBox();
  await openSettings();
  await expect(cello).toBeVisible();
  await expect(page.getByRole('button', { name: '듣기', exact: true })).toBeVisible();
  expect(await cello.boundingBox()).toEqual(before);
  if (isMobile) {
    const panel = (await page.locator('.set-float').boundingBox())!;
    expect(panel.y + panel.height).toBeLessThan(before!.y);
  }
  await cello.click({ trial: true });
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);

  // 오답노트에선 오른쪽 아래에 거르기가 없다 (목록 맨 위로 옮김) — 보기 전환만 남는다
  await openWorkbook(page);
  await expect(page.locator('.float-corner').getByRole('group', { name: '문제 유형' })).toHaveCount(0);
});

test('시험지에서 직접 고른 답과 상세 풀이에서 고른 답을 두 화면에서 확인할 수 있다', async ({ page, isMobile }) => {
  await openSubject(page, true);
  // 샘플의 📒 OX는 2문제 — 무작위 순서로 시험지를 연다
  const n = await startOx(page, { shuffle: true });
  expect(n).toBeGreaterThanOrEqual(2);
  const paper = page.getByRole('region', { name: '시험지' });
  await expect(paper.getByRole('button', { name: /번 문제 풀기/ })).toHaveCount(n);
  const second = paper.getByRole('button', { name: '2번 문제 풀기' });
  const choices = paper.getByRole('list', { name: '2번 문제 선지' });
  const paperO = choices.getByRole('button', { name: 'O', exact: true });
  const paperX = choices.getByRole('button', { name: 'X', exact: true });
  await paperO.focus();
  await page.keyboard.press('Enter');
  await expect(paperO).toHaveAttribute('aria-pressed', 'true');
  await expect(paperX).toBeDisabled();
  await expect(paper.locator('.quiz-paper-result').nth(1)).toHaveText(/정답|오답/);
  await expect(paper).toBeVisible();
  const otherChoices = paper.getByRole('list', { name: '1번 문제 선지' });
  await expect(otherChoices.getByRole('button', { name: 'X', exact: true })).toBeEnabled();

  await second.click();
  await expect(page.locator('.solve-count')).toHaveText(`2 / ${n}`);
  await expect(page.locator('.solve-choices button[aria-label="O"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.solve-choices button.is-hit')).toBeVisible();
  await page.getByRole('button', { name: '시험지로 돌아가기' }).click();
  await expect(second).toBeFocused();
  await expect(paperO).toHaveAttribute('aria-pressed', 'true');

  await paper.getByRole('button', { name: '1번 문제 풀기' }).click();
  await expect(page.locator('.solve-count')).toHaveText(`1 / ${n}`);
  await page.getByRole('button', { name: 'X', exact: true }).click();
  await page.getByRole('button', { name: '시험지로 돌아가기' }).click();
  await expect(otherChoices.getByRole('button', { name: 'X', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await paper.getByRole('button', { name: '시험지 닫기' }).click();

  if (isMobile) await rail(page).getByRole('button', { name: '목차' }).click();
  const settings = page.getByRole('button', { name: '설정', exact: true });
  await settings.click();
  const mode = page.getByRole('switch', { name: /^문제 보기/ });
  await expect(mode).toHaveAttribute('aria-checked', 'true');
  await mode.click();
  await expect(mode).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  await expect(mode).toHaveCount(0);
  if (isMobile && await page.locator('.toc-open').count()) await rail(page).getByRole('button', { name: '목차' }).click();
  // 방금 맞힌 문제는 📒에서 빠지니 유형을 다 켜고 다시 시작한다 — 이번엔 카드
  const next = await startOx(page, { formats: [/./] });
  await expect(page.locator('.solve-count')).toHaveText(`1 / ${next}`);
  await expect(paper).toHaveCount(0);
});

test('문제 범위는 현재 개념으로 다시 열리고 오픈북에서 목차로 이동해도 풀이가 유지된다', async ({ page, isMobile }) => {
  await openSubject(page);
  const tocButton = rail(page).getByRole('button', { name: '목차' });
  const toc = page.getByRole('navigation', { name: '목차' });
  const name = '1.1.2 셸과 터미널';
  await tocButton.click();
  await toc.getByRole('button', { name, exact: true }).click();
  // 풀기 범위 판은 지금 읽던 장으로 열린다
  if (isMobile && await toc.isVisible()) await tocButton.click();
  const pick = await openPracticeScope(page);
  await expect(pick.getByRole('checkbox', { name, exact: true })).toBeChecked();
  await pick.getByRole('button', { name: '모두 해제' }).click();
  await expect(pick.getByRole('button', { name: '범위를 골라 주세요' })).toBeDisabled();
  await page.keyboard.press('Escape');
  const n = await startOx(page, { openBook: true, formats: [/./] });
  await expect(page.locator('.solve-count')).toHaveText(`1 / ${n}`);
  if (isMobile || !await toc.isVisible()) await tocButton.click();
  await toc.getByRole('button', { name: '1.2.1 기본 명령어: ls, cd, pwd', exact: true }).click();
  await expect(page.locator('.solve-count')).toHaveText(`1 / ${n}`);
  if (isMobile) {
    await expect(page.locator('.subject')).toHaveClass(/is-flipped/);
    await page.getByRole('button', { name: /문제로 돌아가기/ }).click();
    await expect(page.locator('.subject')).not.toHaveClass(/is-flipped/);
    await page.getByRole('button', { name: /개념 보기 \(카드 뒤집기\)/ }).click();
    await expect(page.locator('.subject')).toHaveClass(/is-flipped/);
  }
});

test('OX 안 푼 문제를 풀면 새로고침 뒤에도 안 푼 문제가 0으로 남는다', async ({ page }) => {
  await openSubject(page);

  // 샘플 데이터에는 안 푼 OX가 1개 있다. 📒에서 OX · 안 푼만 켜고 시작한다. O를 고르는 순간 채점된다
  const n = await startOx(page, { results: [/안 푼/] });
  expect(n).toBe(1);
  await expect(page.locator('.solve-count')).toHaveText('1 / 1');
  await page.getByRole('button', { name: 'O', exact: true }).click();
  // 기록은 IndexedDB에 비동기로 쓰인다. 느린 CI에서 쓰기 전에 새로고침하면 사라지므로 잠깐 기다린다
  await page.waitForTimeout(1500);

  // 새로고침해도 풀이 기록은 브라우저 저장소에 남아 있다 (홈으로 돌아오거나 과목이 그대로 열린다)
  await page.reload();
  const start = page.getByRole('button', { name: '학습 시작' }).first();
  await expect(start.or(rail(page))).toBeVisible();
  if (await start.isVisible()) await start.click();
  const list = await openWorkbook(page);
  await pressOnly(list.getByRole('group', { name: '문제 유형' }), [/^OX/]);
  await expect(list.getByRole('group', { name: '풀이 상태' }).getByRole('button', { name: /안 푼/ }).locator('.cnt')).toHaveText('0');
});

test('풀이에서 O를 누르면 바로 채점되어 다음 문제로 넘어가고, 나가기는 묻지 않는다', async ({ page }) => {
  await openSubject(page);
  const n = await startOx(page);
  await expect(page.locator('.solve-count')).toHaveText(`1 / ${n}`);
  await page.getByRole('button', { name: 'O', exact: true }).click();
  await page.getByRole('button', { name: '다음 ›' }).click();
  await expect(page.locator('.solve-count')).toHaveText(`2 / ${n}`);
  // 나가기 = 팝업 없이 바로 개념으로 (풀던 자리는 ▶ 이어 풀기로 남는다)
  await page.getByRole('button', { name: '나가기', exact: true }).click();
  await expect(page.locator('.solve')).toHaveCount(0);
  const resume = page.locator('.resume-corner').getByRole('button', { name: /^이어 풀기:/ });
  await expect(resume).toBeVisible();
  const box = (await resume.boundingBox())!;
  expect(box.x + box.width).toBeGreaterThan(page.viewportSize()!.width - 76);
  expect(box.y).toBeLessThan(60);
});

/** 빛 펜 캔버스에 칠해진 픽셀 수 (캔버스가 없으면 -1) */
const litPixels = (page: Page) => page.evaluate(() => {
  const c = document.querySelector<HTMLCanvasElement>('.light-pen canvas');
  const g = c?.getContext('2d');
  if (!c || !g) return -1;
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]! > 20) n++;
  return n;
});

test('컨닝 10초 동안 빛 펜을 쓰고, 채점 뒤 개념에서는 저장한 표시를 볼 수 있다', async ({ page, isMobile }) => {
  await openSubject(page);
  // 클로즈북으로 시작 (오픈북엔 컨닝이 없다)
  const n = await startOx(page, { openBook: false });
  await expect(page.locator('.solve-count')).toHaveText(`1 / ${n}`);

  const concept = page.locator('main.col-2');
  const pet = page.getByRole('button', { name: /: 컨닝 \(남은/ });
  const stopPeek = isMobile ? page.getByRole('button', { name: '컨닝 끝내기' }) : pet;
  const tocButton = rail(page).getByRole('button', { name: '목차' });
  await tocButton.click();
  await expect(page.locator('.toc-label').first()).toBeDisabled();
  await tocButton.click();
  const scrollTop = () => concept.evaluate((el) => el.scrollTop);
  /** 스크롤(관성 · 컨닝이 그 항목으로 옮겨 가는 것)이 멈출 때까지 — 움직이는 중에 재면 한 칸(14px쯤) 어긋난다 */
  const settle = async () => {
    let last = -1;
    await expect.poll(async () => { const now = await scrollTop(); const same = now === last; last = now; return same; }, { intervals: [250] }).toBe(true);
  };
  /**
   * 컨닝은 10초뿐이라 느린 기계(CI)에선 한 번에 다 하면 도중에 끝나 빛 펜이 사라진다.
   * 그래서 확인 묶음마다 새로 컨닝한다(문제마다 3번) — 사용자도 10초 안에 한 가지씩 긋는다.
   */
  const peekFresh = async () => {
    if (await page.locator('.solve.is-peeking').count()) await stopPeek.click();
    await expect(page.locator('.light-pen')).toHaveCount(0);
    await pet.click();
    await expect(page.locator('.light-pen canvas')).toHaveCount(1);
    await settle();
  };
  /**
   * 그을 길: 개념 칸 가운데쯤에서 글자 위로만 지나는 줄 — 버튼 · 링크(출처 등)는 빛 펜이 아니라 제 일을 하므로 피한다.
   * 글꼴(CI 리눅스)에 따라 줄 자리가 달라 높이를 몇 군데 찾아본다.
   */
  const penPath = async () => {
    const box = (await concept.boundingBox())!;
    const line = (y: number) => Array.from({ length: 16 }, (_, i) => [box.x + box.width * (0.15 + i * 0.04), y + Math.sin(i / 3) * 16] as const);
    // 가운데부터 위아래로 번갈아
    const fs = Array.from({ length: 21 }, (_, i) => 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.03);
    for (const f of fs) {
      const path = line(box.y + box.height * f);
      const ok = await page.evaluate((pts) => pts.every(([x, y]) => {
        const el = document.elementFromPoint(x, y);
        return !!el?.closest('main.col-2') && !el.closest('input, textarea, select, [contenteditable], dialog, [role="dialog"], a, button:not(.ui-fig), [role="button"]');
      }), path.map((q) => [...q]));
      if (ok) return { box, path };
    }
    throw new Error('개념 칸 가운데에 그을 만한 글자 줄이 없다');
  };

  await pet.click();
  // 읽기 전용: 펜툴 · 포스트잇 · ✏️🕘 없이 읽기만, 테마 놀이 대신 빛 펜
  await expect(concept.locator('.read.read-only')).toHaveCount(1);
  await expect(concept.locator('.unit-rail, .unit-note, .note-layer')).toHaveCount(0);
  await expect(concept).toHaveAttribute('data-no-theme-play', '');
  await expect(page.locator('.light-pen canvas')).toHaveCount(1);
  expect(await litPixels(page)).toBe(0);
  await settle();

  if (!isMobile) {
    // PC: 누른 채 끌면 빛 펜 (글자는 골라지지 않는다)
    const { path } = await penPath();
    await page.mouse.move(...path[0]!);
    await page.mouse.down();
    for (const p of path.slice(1)) await page.mouse.move(...p);
    // 그리기는 다음 화면 그리기(rAF)에 — 한 번만 재지 않고 잠깐 기다린다
    await expect.poll(() => litPixels(page), { timeout: 2000 }).toBeGreaterThan(100);
    await page.mouse.up();
    expect(await page.evaluate(() => getSelection()?.toString() ?? '')).toBe('');
  } else {
    // 폰: 바로 끌면 스크롤(빛 없음), 0.18초 멈췄다 끌면 빛 펜(스크롤 안 됨) — 실제 터치 이벤트로
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: (readonly [number, number])[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, py]) => ({ x, y: py })) });
    const box = (await concept.boundingBox())!;
    const x0 = box.x + box.width / 2, y0 = box.y + box.height * 0.5 + 60;
    const before = await scrollTop();
    // 바로 끌기: 누르자마자 움직인다 — 누르기와 첫 움직임은 함께 보낸다. 하나씩 응답을 기다리며 보내면 느린 기계에선
    // 첫 움직임이 늦게(이 PC에서 0.12초까지) 닿아 0.18초를 넘기면 빛 펜이 된다. 나머지까지 한꺼번에 보내면 한 프레임에 합쳐져
    // 스크롤이 시작되지 않으니(손가락보다 빠름) 차례로. (한 CDP 세션의 명령은 보낸 순서대로 처리된다)
    // 기계가 바쁘면 흉내 낸 터치가 가끔 스크롤을 시작하지 않는다(앱은 막지도 되돌리지도 않음 — handoff/C14) — 손가락처럼 한 번 더 튕긴다.
    // 매번 빛은 켜지지 않아야 한다.
    const at = (i: number) => [[x0, y0 - i * 14] as const];
    for (let tries = 0; tries < 3 && (await scrollTop()) === before; tries++) {
      await Promise.all([touch('touchStart', at(0)), touch('touchMove', at(1))]);
      for (let i = 2; i <= 8; i++) await touch('touchMove', at(i));
      await touch('touchEnd', []);
      expect(await litPixels(page)).toBe(0);
      await expect.poll(scrollTop, { timeout: 800 }).not.toBe(before).catch(() => {});
    }
    expect(await scrollTop()).not.toBe(before);

    // 멈췄다 끌기는 새 컨닝에서 (10초가 모자라지 않게)
    await peekFresh();
    const { path } = await penPath();
    const still = await scrollTop();
    await touch('touchStart', [path[0]!]);
    await page.waitForTimeout(260);
    for (const p of path.slice(1)) await touch('touchMove', [p]);
    await expect.poll(() => litPixels(page), { timeout: 2000 }).toBeGreaterThan(100);
    await touch('touchEnd', []);
    expect(await scrollTop()).toBe(still);
  }
  // 저장하지 않고 1~2초 뒤 사라진다
  await expect.poll(() => litPixels(page), { timeout: 4000 }).toBe(0);

  // 컨닝을 끝내면(펫쌤 다시) 읽기 전용이 풀린다 — 10초가 이미 지났으면 저절로 끝나 있다
  if (await page.locator('.solve.is-peeking').count()) await stopPeek.click();
  await expect(page.locator('.light-pen')).toHaveCount(0);
  await expect(concept.locator('.read.read-only')).toHaveCount(0);
  await expect(concept).not.toHaveAttribute('data-no-theme-play');
  // 채점 뒤에도 풀이 화면이므로 펜툴이 숨겨져 있다.
  await page.getByRole('button', { name: 'O', exact: true }).click();
  await expect(concept.locator('.unit-rail').first()).toBeAttached();
  await expect(page.getByRole('toolbar', { name: '펜툴' })).toHaveCount(0);
});

test('컨닝 끝 시각이 지나면 풀이 판이 컨닝을 못 지워도 읽기 전용이 풀린다', async ({ page }) => {
  test.setTimeout(60_000);
  // 풀이 판의 컨닝 끝 타이머(10초)를 한 번 삼켜 peek이 남은 상태를 만든다 (C11이 본 "읽기 전용이 남는" 길)
  await page.addInitScript(() => {
    const orig = window.setTimeout.bind(window);
    let dropped = false;
    window.setTimeout = ((handler: TimerHandler, ms?: number, ...args: unknown[]) => {
      if (!dropped && document.body?.dataset.dropPeek === '1' && typeof ms === 'number' && ms > 9000 && ms <= 10_000) { dropped = true; return 0; }
      return orig(handler, ms, ...args);
    }) as typeof window.setTimeout;
  });
  await openSubject(page);
  const n = await startOx(page, { openBook: false });
  await expect(page.locator('.solve-count')).toHaveText(`1 / ${n}`);

  const concept = page.locator('main.col-2');
  await page.evaluate(() => { document.body.dataset.dropPeek = '1'; });
  await page.getByRole('button', { name: /: 컨닝 \(남은/ }).click();
  await expect(concept.locator('.read.read-only')).toHaveCount(1);
  await expect(concept).toHaveAttribute('data-no-theme-play', '');
  // 10초가 지나면 풀이 판은 아직 컨닝 중이라 여겨도(타이머를 삼킴) 개념은 평소대로
  await expect(concept.locator('.read.read-only')).toHaveCount(0, { timeout: 14_000 });
  await expect(page.locator('.solve.is-peeking')).toHaveCount(1);
  await expect(concept).not.toHaveAttribute('data-no-theme-play');
  await expect(page.locator('.light-pen')).toHaveCount(0);
  // 채점하면 풀이 중에 볼 수 있는 개념과 포스트잇이 다시 보인다.
  await page.getByRole('button', { name: 'O', exact: true }).click();
  await expect(concept.locator('.unit-rail').first()).toBeAttached();
  await expect(concept.locator('.note-layer').first()).toBeAttached();
});

test.describe('🎧 듣기', () => {
  // 펫쌤을 켜 둔다. 소리는 내지 않고 문장이 끝나지 않게 해 읽는 줄이 그대로 머물게 한다 (CI 브라우저엔 목소리가 없을 수 있다)
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('wingwing:show-notes', '1');
      if ('speechSynthesis' in window) window.speechSynthesis.speak = () => {};
    });
  });

  test('개념 오른쪽 아래 🎧를 누르면 보던 단원부터 읽고(읽는 줄 칠함), ⏹면 다시 🎧', async ({ page, isMobile }) => {
    await openSubject(page);
    await page.getByRole('button', { name: '듣기', exact: true }).click();
    await expect(page.getByRole('button', { name: '듣기 중지' })).toBeVisible();
    expect(await page.evaluate(() => CSS.highlights.has('tts-now') || !!document.querySelector('.tts-li'))).toBe(true);
    // 폰은 듣는 동안 아래 막대가 통째로 조작이 된다
    if (isMobile) await expect(rail(page).getByRole('button', { name: '목차' })).toBeVisible();
    await page.getByRole('button', { name: '듣기 중지' }).click();
    await expect(page.getByRole('button', { name: '듣기', exact: true })).toBeVisible();
    await expect(rail(page).getByRole('button', { name: '목차' })).toBeVisible();
  });

  test('듣는 중에 오답노트를 열면 재생이 멈춘다', async ({ page }) => {
    await openSubject(page);
    await page.getByRole('button', { name: '듣기', exact: true }).click();
    await expect(page.getByRole('button', { name: '듣기 중지' })).toBeVisible();
    await openWorkbook(page);
    await expect(page.getByRole('button', { name: '듣기 중지' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '듣기', exact: true })).toBeHidden();
  });
});

test('펫쌤이 꺼져 있으면 듣기를 누를 수 없다', async ({ page }) => {
  await openSubject(page);
  await expect(page.getByRole('button', { name: '듣기', exact: true })).toBeDisabled();
});

test('오답노트 맨 위에서 유형 · 문제집 · 상태를 같은 모양으로 고르고 숫자를 미리 본다', async ({ page }) => {
  await openSubject(page);
  const list = await openWorkbook(page);
  const formats = list.getByRole('group', { name: '문제 유형' });
  const bookRow = list.getByRole('group', { name: '문제집' });
  const results = list.getByRole('group', { name: '풀이 상태' });
  // 세 줄 모두 목록 맨 위에 있고(오른쪽 아래 도구엔 없다), 목록보다 위에 있다
  await expect(page.getByRole('group', { name: '문제 유형' })).toHaveCount(1);
  await expect(formats.getByRole('button')).toHaveCount(3);
  await expect(bookRow.getByRole('button').first()).toBeVisible();
  await expect(results.getByRole('button')).toHaveCount(3);
  const firstRow = (await list.locator('.wb-row').first().boundingBox())!;
  for (const g of [formats, bookRow, results]) expect((await g.boundingBox())!.y).toBeLessThan(firstRow.y);

  const chosenResults = results.locator('button[aria-pressed="true"]');
  await expect(chosenResults).toHaveText([/안 푼 \d+$/, /★ \d+$/, /X \d+$/]);
  const unsolved = results.getByRole('button', { name: /^안 푼 \d+$/ });
  const wrong = results.getByRole('button', { name: /^X \d+$/ });
  const starred = results.getByRole('button', { name: /^★ \d+$/ });
  await unsolved.click();
  await wrong.click();
  await expect(chosenResults).toHaveText([/★/]);
  await expect(starred).toBeDisabled();
  await expect(list.locator('.wb-row')).toHaveCount(1);
  await unsolved.click(); await wrong.click();

  // 숫자: 유형 버튼 숫자의 합 = 보이는 문제 수 = 풀기 버튼 숫자 (유형 셋 다 켜짐)
  const num = async (b: Locator) => Number((await b.locator('.cnt').textContent()) ?? 'NaN');
  const ox = formats.getByRole('button', { name: /^OX \d+$/ });
  const mc3 = formats.getByRole('button', { name: /^3지 \d+$/ });
  const mc5 = formats.getByRole('button', { name: /^5지 \d+$/ });
  const rows = await list.locator('.wb-row').count();
  expect(await num(ox) + await num(mc3) + await num(mc5)).toBe(rows);
  await expect(list.getByRole('button', { name: `${rows}문제 풀기` })).toBeVisible();

  // 유형을 끄면 그 유형 문제가 빠지고, 꺼진 버튼의 숫자는 그대로 보인다
  const oxN = await num(ox);
  await ox.click();
  await expect(ox).toHaveAttribute('aria-pressed', 'false');
  await expect(list.getByRole('button', { name: / — OX/ })).toHaveCount(0);
  expect(await num(ox)).toBe(oxN);
  await mc3.click();
  await expect(mc5).toBeDisabled();
  await ox.click(); await mc3.click();

  // 문제집: 하나 끄면 그만큼 빠진다, 마지막 하나는 못 끈다
  const books = bookRow.locator('button[aria-pressed]');
  // 맨 뒤 ＋는 내 문제 만들기
  await expect(bookRow.getByRole('button').last()).toHaveAccessibleName('내 문제 만들기');
  const nBooks = await books.count();
  if (nBooks > 1) {
    const first = books.first();
    const n = await num(first);
    await first.click();
    await expect(first).toHaveAttribute('aria-pressed', 'false');
    await expect(list.locator('.wb-row')).toHaveCount(rows - n);
    await first.click();
  } else {
    await expect(books.first()).toBeDisabled();
  }

  // 풀기는 세 줄을 그대로 적용한다
  await ox.click();
  const shown = await list.locator('.wb-row').count();
  await startWorkbookPractice(page);
  await expect(page.locator('.solve-count')).toHaveText(`1 / ${shown}`);
  await page.getByRole('button', { name: '나가기', exact: true }).click();
  await expect(ox).toHaveAttribute('aria-pressed', 'false');
  await list.locator('.wb-row').first().click();
  await expect(page.locator('.solve-count')).toHaveText('1 / 1');
  await page.getByRole('button', { name: '나가기', exact: true }).click();

  // ＋ = 내 문제 만들기, 닫으면 목록으로
  await bookRow.getByRole('button', { name: '내 문제 만들기' }).click();
  await expect(page.locator('aside.make')).toBeVisible();
  await page.locator('aside.make').getByRole('button', { name: '문제집으로 돌아가기' }).click();
  await expect(page.locator('aside.make')).toHaveCount(0);
  await expect(list).toBeVisible();
});

test('시험지는 길어도 끝까지 스크롤된다', async ({ page }) => {
  await openSubject(page, true);
  await openWorkbook(page);
  await startWorkbookPractice(page);
  const paper = page.getByRole('region', { name: '시험지' });
  await expect(paper).toBeVisible();
  const last = paper.locator('.quiz-paper-question').last();
  const vp = page.viewportSize()!;
  await page.mouse.move(vp.width / 2, vp.height / 2);
  for (let i = 0; i < 40; i++) await page.mouse.wheel(0, 800);
  await expect(last).toBeInViewport();
});

test('시험지의 한국어 3지·5지 선지가 한 열로 읽히고 오답 바로 아래에 해설이 나온다', async ({ page }) => {
  await openSubject(page, true);
  await openWorkbook(page);
  await page.getByRole('group', { name: '문제 유형' }).getByRole('button', { name: /^OX \d+$/ }).click();
  await startWorkbookPractice(page);
  const paper = page.getByRole('region', { name: '시험지' });
  const three = paper.locator('.quiz-paper-question').filter({ hasText: '브랜치의 실체에' });
  const five = paper.locator('.quiz-paper-question').filter({ hasText: 'chmod 754 a.sh' });
  for (const [question, count] of [[three, 3], [five, 5]] as const) {
    const choices = question.locator('.quiz-paper-choices > li');
    await expect(choices).toHaveCount(count);
    const rows = await choices.evaluateAll((items) => items.map((item) => {
      const row = item.getBoundingClientRect();
      const text = item.querySelector('.ui-markdown')?.getBoundingClientRect();
      return { x: row.x, y: row.y, width: row.width, textWidth: text?.width ?? 0 };
    }));
    expect(rows.map((row) => row.x)).toEqual(rows.map(() => rows[0]!.x));
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      expect(row.textWidth).toBeGreaterThan(row.width * 0.6);
      if (i > 0) expect(row.y).toBeGreaterThan(rows[i - 1]!.y);
    }
  }
  await expect(three.getByText('복사하지 않는다', { exact: false })).toHaveCount(0);
  await three.getByRole('button', { name: /전체의 복사본/ }).click();
  await expect(three.getByText('복사하지 않는다', { exact: false })).toBeVisible();
  await expect(paper).toBeVisible();
});

test('신고 내용 입력칸에서 Ctrl+Enter로 신고를 보낼 수 있다', async ({ page }) => {
  await openSubject(page);
  const list = await openWorkbook(page);
  await list.locator('.wb-row').first().click();
  await page.getByRole('button', { name: '문제 신고' }).click();
  const report = page.getByRole('textbox', { name: '신고 내용' });
  await report.press('Control+Enter');
  await expect(report).toBeVisible();
  await report.fill('선지 설명을 검토해 주세요.');
  await report.press('Control+Enter');
  await expect(page.getByText('신고를 보냈어요.', { exact: false })).toBeVisible();
  await expect(report).toHaveCount(0);
});

test('📒 [클로즈북 | 오픈북]: 처음은 다가오는 시험 설정, 고르면 다 풀기 · 문제 하나에 그대로, 새로고침 뒤에도 기억', async ({ page, isMobile }, info) => {
  await openSubject(page);
  const list = await openWorkbook(page);
  await expect(list.getByRole('switch', { name: /^풀이 방식/ })).toHaveCount(0);
  let panel = await openPracticeScope(page);
  const sw = () => panel.getByRole('switch', { name: /^풀이 방식/ });
  await expect(sw()).toHaveAttribute('aria-checked', 'false');
  const peekBtn = page.getByRole('button', { name: /: 컨닝 \(남은/ });
  await startScope(panel);
  await expect(peekBtn).toBeVisible();
  await page.getByRole('button', { name: '나가기', exact: true }).click();

  panel = await openPracticeScope(page);
  await sw().click();
  await expect(sw()).toHaveAttribute('aria-checked', 'true');
  const order = panel.getByRole('switch', { name: /^문제 순서/ });
  await expect(order).toHaveAttribute('aria-checked', 'false');
  await order.click();
  await expect(order).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: info.outputPath('notes-book-switch.png') });
  await startScope(panel);
  await expect(page.locator('.solve-count')).toHaveText(/^1 \/ /);
  await expect(peekBtn).toHaveCount(0);
  if (isMobile) await page.getByRole('button', { name: /개념 보기 \(카드 뒤집기\)/ }).click();
  await expect(page.locator('main.col-2 .read-box').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('notes-book-open-solve.png') });
  if (isMobile) await page.getByRole('button', { name: /문제로 돌아가기/ }).click();
  await page.getByRole('button', { name: '나가기', exact: true }).click();
  await list.locator('.wb-row').first().click();
  await expect(page.locator('.solve-count')).toHaveText('1 / 1');
  await expect(peekBtn).toHaveCount(0);

  // 이 기기에 과목마다 기억
  await page.reload();
  await expect(page.locator('.read-box').first()).toBeVisible();
  panel = await openPracticeScope(page);
  await expect(sw()).toHaveAttribute('aria-checked', 'true');
});

test('빈칸 = 셀로판지 판: 판 아래 핵심어만 안 보이고, 스크롤은 개념만 · 꾹 끌면 판만, 판 밖 펜툴은 그대로, ×로 나간다', async ({ page, isMobile }) => {
  await openSubject(page);
  // 새 기능 소식 안내는 들어오고 2초쯤 뒤에 뜬다 — 판을 끌고 스크롤 자리를 재는 도중에 뜨면 화면을 가리고 제 대상으로 스크롤을 옮기니, 먼저 떠서 닫히게 둔다
  await expect.poll(() => page.getByRole('dialog', { name: '사용법 안내' }).count(), { timeout: 5000 }).toBeGreaterThan(0).catch(() => {});
  const concept = page.locator('main.col-2');
  const beforeOpen = await concept.evaluate((el) => el.scrollTop);
  await page.getByRole('button', { name: '셀로판지', exact: true }).click();
  const panel = page.locator('.cello-panel');
  await expect(panel).toBeVisible();
  expect(await concept.evaluate((el) => el.scrollTop)).toBe(beforeOpen);
  const blue = panel.getByRole('button', { name: /파랑/ });
  await blue.click();
  await expect(blue).toHaveAttribute('aria-pressed', 'true');
  // 범위(보던 1장) 안 핵심어는 판 색 글자, 그중 판 아래로 든 것만 글자가 투명 (판은 처음에 1장 첫 항목들 위)
  await expect(concept.locator('.ui-blank').first()).toBeAttached();
  await expect(concept.locator('.ui-blank[data-under]').first()).toBeAttached();
  expect(await concept.locator('.ui-blank[data-under]').first().evaluate((el) => getComputedStyle(el).color)).toBe('rgba(0, 0, 0, 0)');
  const shown = concept.locator('.ui-blank:not([data-under])').first();
  if (await shown.count()) expect(await shown.evaluate((el) => getComputedStyle(el).color)).not.toBe('rgba(0, 0, 0, 0)');

  const scrollTop = () => concept.evaluate((el) => el.scrollTop);
  const box = (await panel.boundingBox())!;
  const x = box.x + box.width * 0.3, y = box.y + box.height / 2;
  const cdp = isMobile ? await page.context().newCDPSession(page) : null;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: (readonly [number, number])[]) =>
    cdp!.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([px, py]) => ({ x: px, y: py })) });

  // 판 위에서 휠 · 바로 끌기 = 개념만 스크롤, 판은 그 자리
  const top0 = await scrollTop();
  if (!isMobile) {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 300);
  } else {
    await touch('touchStart', [[x, box.y + box.height - 8]]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [[x, box.y + box.height - 8 - i * 16]]);
    await touch('touchEnd', []);
  }
  await expect.poll(scrollTop).toBeGreaterThan(top0);
  expect((await panel.boundingBox())!.y).toBeCloseTo(box.y, 0);
  // 관성 스크롤이 멈출 때까지 (도는 중의 터치는 브라우저가 막지 못하게 한다 — 사람도 멈춘 뒤 판을 잡는다)
  let last = -1;
  await expect.poll(async () => { const now = await scrollTop(); const settled = now === last; last = now; return settled; }, { intervals: [250] }).toBe(true);

  // 판 위에서 꾹 끌기 = 판만 옮김 (PC 누른 채 끌기, 폰 0.18초 멈췄다 끌기). 글자는 골라지지 않고 개념은 그대로
  const still = await scrollTop();
  if (!isMobile) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 150, { steps: 8 });
    await page.mouse.up();
  } else {
    await touch('touchStart', [[x, y]]);
    await page.waitForTimeout(260);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [[x, y + i * 15]]);
    await touch('touchEnd', []);
  }
  await expect.poll(async () => (await panel.boundingBox())!.y).toBeGreaterThan(box.y + 100);
  expect(await scrollTop()).toBe(still);
  expect(await page.evaluate(() => getSelection()?.toString() ?? '')).toBe('');
  // 판 자리는 이 기기에 기억
  expect(await page.evaluate(() => localStorage.getItem('wingwing:cello-spot'))).not.toBeNull();

  // 판 밖에서는 기본 글자 선택과 왼쪽 펜툴을 쓸 수 있다.
  if (!isMobile) {
    const panelTop = (await panel.boundingBox())!.y;
    const target = await concept.evaluate((pane, top) => {
      const r0 = pane.getBoundingClientRect();
      for (const el of pane.querySelectorAll('[data-mark-block]')) {
        const r = el.getBoundingClientRect();
        if (r.top > r0.top + 8 && r.top + 24 < top && r.width > 200) return { x: r.left + 6, y: r.top + 10 };
      }
      return null;
    }, panelTop);
    expect(target).not.toBeNull();
    await page.mouse.move(target!.x, target!.y);
    await page.mouse.down();
    await page.mouse.move(target!.x + 140, target!.y, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByRole('toolbar', { name: '펜툴' })).toBeVisible();
  }

  // × = 나가기: 판 · 판 색 글자가 사라지고 보던 개념 자리 그대로
  const before = await scrollTop();
  await page.getByRole('button', { name: '빈칸 나가기' }).click();
  await expect(panel).toHaveCount(0);
  await expect(concept.locator('.ui-blank')).toHaveCount(0);
  expect(Math.abs((await scrollTop()) - before)).toBeLessThan(3);
});

test('창 크기가 바뀌어도(확대·축소) 보던 글이 같은 높이에 남는다', async ({ page, isMobile }) => {
  test.skip(isMobile, '폰 창 크기 바꾸기는 PC에서만 확인한다');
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

/**
 * 📝 포스트잇은 어떤 화면 상태에서도 반응한다 (C11, 2026-11-27 — 배포 사이트 풀이 반반에서 밑줄 · 아이콘이 먹통이던 일).
 * 아이콘 · 점선 밑줄은 진짜 누르기(PC 마우스 · 폰 손가락)로 펴고 접는다. 아이콘은 문구 첫 글자 바로 왼쪽에 보이고 맨 앞에 있어야 한다.
 */
test.describe('테마 놀이 누르기', () => {
  /** ThemeLive가 놀이로 받은 누르기마다 알린다(ww-theme-tap) — 그 수를 센다 */
  const countPlays = (page: Page) => page.evaluate(() => {
    document.body.dataset.plays = '0';
    window.addEventListener('ww-theme-tap', () => { document.body.dataset.plays = String(Number(document.body.dataset.plays) + 1); });
  });
  const plays = (page: Page) => page.evaluate(() => Number(document.body.dataset.plays ?? '0'));
  /** 놀이가 받는 빈 곳: 버튼 · 입력 · 본문 글자 · 손가락 모양 커서가 아닌 자리 (개념 칸 안을 먼저) */
  const blankSpot = (page: Page) => page.evaluate(() => {
    const no = 'button, a, input, textarea, select, label, summary, [contenteditable], [role="button"], [role="dialog"], [role="menu"], dialog, .pen-bar, .ui-blank, [data-no-theme-play], [data-mark-block], nav';
    const pointy = (el: Element | null) => {
      for (let e = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).cursor === 'pointer') return true;
      return false;
    };
    for (const inConcept of [true, false]) {
      for (let y = innerHeight * 0.25; y < innerHeight * 0.85; y += 17) {
        for (let x = 12; x < innerWidth - 12; x += 23) {
          const el = document.elementFromPoint(x, y);
          if (!el || el.closest(no) || pointy(el)) continue;
          if (inConcept && !el.closest('main.col-2')) continue;
          return { x, y };
        }
      }
    }
    return null;
  });

  test('글자 고르기가 남아 있어도 빈 곳을 짧게 누르면 놀이가 반응한다', async ({ page, isMobile }) => {
    await page.addInitScript(() => localStorage.setItem('ww-theme-motion', '1'));
    await openSubject(page);
    await countPlays(page);
    const spot = await blankSpot(page);
    if (!spot) throw new Error('누를 빈 곳이 없다');
    const tap = () => (isMobile ? page.touchscreen.tap(spot.x, spot.y) : page.mouse.click(spot.x, spot.y));
    // 고르기가 없을 때 — 원래 되던 것
    await tap();
    await expect.poll(() => plays(page)).toBe(1);
    // 누를 때마다 본문 글자를 다시 골라 남은 선택을 재현한다.
    await page.evaluate(() => {
      const b = [...document.querySelectorAll<HTMLElement>('main.col-2 [data-mark-block]')].find((x) => x.checkVisibility() && x.textContent!.trim().length > 8)!;
      const t = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, { acceptNode: (n) => ((n as Text).data.trim().length >= 4 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) }).nextNode() as Text;
      const keep = () => {
        const r = document.createRange();
        r.setStart(t, 0);
        r.setEnd(t, Math.min(t.data.length, 6));
        const sel = getSelection()!;
        sel.removeAllRanges();
        sel.addRange(r);
      };
      keep();
      for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend']) window.addEventListener(type, keep, true);
    });
    await expect(page.getByRole('toolbar', { name: '펜툴' })).toBeVisible();
    expect(await page.evaluate(() => getSelection()!.isCollapsed)).toBe(false);
    await tap();
    await expect.poll(() => plays(page)).toBe(2);
    expect(await page.evaluate(() => getSelection()!.isCollapsed)).toBe(false);
    await tap();
    await expect.poll(() => plays(page)).toBe(3);
  });
});

test.describe('📝 포스트잇 누르기', () => {
  // 풀이를 열고 포스트잇을 쓰고 여러 번 누른다 — 폰 손가락 누르기가 느려 기본 30초로는 모자라다
  test.describe.configure({ timeout: 90_000 });

  /** 과목을 열고, 처음 들어올 때 저절로 뜨는 새 기능 소식이 지나가게 한다 (포스트잇을 쓰는 중에 뜨면 쓰던 칸이 닫힌다) */
  async function openStudy(page: Page) {
    await openSubject(page);
    const news = page.getByRole('dialog', { name: '사용법 안내' });
    await news.waitFor({ timeout: 4000 }).catch(() => undefined);
    // 아무 동작이나 하면 맨 위 ignoreTours 처리기가 소식을 닫는다
    await page.locator('.read h1').first().hover();
    await expect(news).toHaveCount(0);
  }

  /** OX 풀이에서 개념을 보고, 폰은 카드의 개념 면으로 전환한다. */
  async function startSolve(page: Page, openBook: boolean, isMobile: boolean) {
    const n = await startOx(page, { openBook });
    await expect(page.locator('.solve-count')).toHaveText(`1 / ${n}`);
    if (!openBook) await page.getByRole('button', { name: 'O', exact: true }).click(); // 채점 뒤
    if (isMobile) {
      await page.getByRole('button', { name: /개념 보기 \(카드 뒤집기\)/ }).click();
      await expect(page.locator('main.col-2')).toHaveCSS('transform', 'none');
    }
    const item = page.locator('main.col-2 .quiz-peek-item').first();
    await expect(item).toBeVisible();
    return item;
  }

  /** 예전 버전에서 문구에 붙인 포스트잇을 기존 데이터 형식으로 넣는다. */
  async function seedLegacyPostit(page: Page, memo: string) {
    const scope = page.locator('.read-box [data-mark-block]:not([data-pen-off]):visible').first();
    await scope.evaluate(async (el, { text, portPath }) => {
      const { createMockPort } = await import(portPath) as typeof import('../src/data/mock/mockPort');
      const port = createMockPort();
      const subject = (await port.listSubjects())[0]!;
      const snap = await port.getSnapshot(subject.id);
      const block = snap.blocks.find((block) => block.id === el.getAttribute('data-mark-block'))!;
      const quote = el.querySelector('li')!.textContent!.trim();
      await port.addNote({ subjectId: subject.id, nodeId: block.nodeId, markdown: text,
        anchor: { blockId: block.id, quote, occurrence: 0 } });
    }, { text: memo, portPath: '/src/data/mock/mockPort.ts' });
    await page.reload();
    return page.getByRole('button', { name: `포스트잇 1장 펴기 · ${memo}` });
  }

  /** 붙인 문구의 첫 줄 자리 (CSS Highlight에서 — 점선 밑줄 그대로) */
  const quoteRect = (page: Page) => page.evaluate(() => {
    for (const c of ['yellow', 'green', 'blue', 'pink']) {
      const h = CSS.highlights.get(`note-anchor-${c}`);
      for (const r of (h ?? []) as Iterable<Range>) {
        const q = r.getClientRects()[0];
        if (q) return { left: q.left, top: q.top, right: q.right, bottom: q.bottom };
      }
    }
    return null;
  });

  /** 진짜 누르기: PC 마우스 · 폰 손가락 */
  const tapAt = (page: Page, isMobile: boolean, x: number, y: number) => (isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const tapQuote = async (page: Page, isMobile: boolean) => {
    const q = await quoteRect(page);
    if (!q) throw new Error('붙인 문구가 칠해져 있지 않다');
    await tapAt(page, isMobile, (q.left + q.right) / 2, (q.top + q.bottom) / 2);
  };
  async function tapPin(pin: Locator, isMobile: boolean) {
    // 브라우저 자동 스크롤이 읽던 자리 보존에 의해 취소되지 않도록 앱과 같은 방법으로 옮긴다.
    await pin.evaluate(async (el, keeperPath) => {
      const { allowScroll } = await import(keeperPath) as typeof import('../src/features/subject/notes/scrollKeeper');
      allowScroll();
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    }, '/src/features/subject/notes/scrollKeeper.ts');
    const paperCenter = () => pin.evaluate((el) => {
      const paper = el.querySelector('i')!.getBoundingClientRect();
      const x = paper.x + paper.width / 2;
      const y = paper.y + paper.height / 2;
      return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
    });
    await expect.poll(async () => {
      const at = await paperCenter();
      if (!at) return false;
      await tapAt(pin.page(), isMobile, at.x, at.y);
      return true;
    }).toBe(true);
  }
  const card = (page: Page) => page.locator('.note-card[data-note]');

  /** 아이콘: 보이고, 맨 앞(그 자리를 누르면 아이콘이 받는다), 문구 첫 글자 바로 왼쪽 */
  async function expectPinAtQuote(page: Page, pin: Locator) {
    await expect(pin).toBeVisible();
    await pin.scrollIntoViewIfNeeded();
    await expect(pin).toBeInViewport();
    expect(await pin.evaluate((el) => {
      const i = el.querySelector('i')!.getBoundingClientRect();
      const hit = document.elementFromPoint(i.left + i.width / 2, i.top + i.height / 2);
      return !!hit && el.contains(hit);
    })).toBe(true);
    await expect.poll(async () => {
      const q = await quoteRect(page);
      const p = await pin.boundingBox();
      if (!q || !p) return '없음';
      const dx = Math.round(p.x + p.width / 2 - q.left + 6);
      const dy = Math.round(p.y + p.height / 2 - (q.top + q.bottom) / 2);
      return Math.abs(dx) <= 3 && Math.abs(dy) <= 14 ? 'ok' : `dx=${dx} dy=${dy}`;
    }).toBe('ok');
  }

  const fold = (page: Page) => card(page).getByRole('button', { name: '포스트잇 접기' }).click();

  /** 아이콘과 기존 밑줄에서 열고, 종이에서 접는다. */
  async function toggleBoth(page: Page, pin: Locator, isMobile: boolean) {
    await tapPin(pin, isMobile);
    await expect(card(page)).toHaveCount(1);
    await expect(pin).toHaveCount(0);
    await fold(page);
    await expect(card(page)).toHaveCount(0);
    await tapQuote(page, isMobile);
    await expect(card(page)).toHaveCount(1);
    await expect(pin).toHaveCount(0);
    await fold(page);
    await expect(card(page)).toHaveCount(0);
  }

  for (const openBook of [true, false]) {
    test(`풀이 반반(${openBook ? '오픈북' : '클로즈북 채점 뒤'})에서 아이콘 · 밑줄 누르기로 펴고 접는다`, async ({ page, isMobile }, info) => {
      await openStudy(page);
      const pin = await seedLegacyPostit(page, '반반 메모');
      await startSolve(page, openBook, isMobile);
      await expectPinAtQuote(page, pin);
      await page.screenshot({ path: info.outputPath('반반-아이콘.png') });
      await tapQuote(page, isMobile);
      await expect(card(page)).toHaveCount(1);
      await page.screenshot({ path: info.outputPath('반반-펴진-종이.png') });
      await fold(page);
      await expect(card(page)).toHaveCount(0);
      await toggleBoth(page, pin, isMobile);
    });
  }

  test('글자를 일부 고른 채(누를 때도 풀리지 않게)로 밑줄 · 아이콘을 짧게 누르면 펴고 접힌다', async ({ page, isMobile }) => {
    await openStudy(page);
    const pin = await seedLegacyPostit(page, '고르기 메모');
    await startSolve(page, true, isMobile);
    await expectPinAtQuote(page, pin);
    // 다른 블록의 글자 고르기가 누르는 동안에도 남아 있게: 누를 때마다 다시 고른다 (보라빛 고르기 바탕이 남은 화면)
    await page.evaluate(() => {
      const anchor = [...(CSS.highlights.get('note-anchor-yellow') ?? [])][0]!;
      const anchoredBlock = anchor.startContainer.parentElement?.closest('[data-mark-block]');
      const blocks = [...document.querySelectorAll<HTMLElement>('.read [data-mark-block]')].filter((b) => b !== anchoredBlock && b.textContent!.trim().length > 8);
      const t = document.createTreeWalker(blocks[0]!, NodeFilter.SHOW_TEXT).nextNode()!;
      const keep = () => {
        const r = document.createRange();
        r.selectNodeContents(t);
        const sel = getSelection()!;
        sel.removeAllRanges();
        sel.addRange(r);
      };
      keep();
      for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend']) window.addEventListener(type, keep, true);
    });
    expect(await page.evaluate(() => getSelection()!.isCollapsed)).toBe(false);
    await tapQuote(page, isMobile);
    await expect(card(page)).toHaveCount(1);
    expect(await page.evaluate(() => getSelection()!.isCollapsed)).toBe(false);
    await fold(page);
    await expect(card(page)).toHaveCount(0);
    await tapPin(pin, isMobile);
    await expect(card(page)).toHaveCount(1);
    // 고르기가 남아 있어도 펼친 종이는 잠깐 뒤 다시 또렷하다 (계속 비켜 있지 않는다)
    await expect(card(page)).not.toHaveClass(/yielding/, { timeout: 4000 });
  });

  test('반반 ↔ 읽기를 오가도 아이콘이 문구 첫 글자 옆을 따라간다', async ({ page, isMobile }) => {
    await openStudy(page);
    const pin = await seedLegacyPostit(page, '따라가기 메모');
    await startSolve(page, true, isMobile);
    await expectPinAtQuote(page, pin);
    const halfWidth = await page.locator('.read').evaluate((el) => el.getBoundingClientRect().width);
    // 나가기 = 읽기 (PC는 개념 칸이 넓어진다)
    if (isMobile) await page.getByRole('button', { name: /문제로 돌아가기/ }).click();
    await page.getByRole('button', { name: '나가기', exact: true }).click();
    await expect(page.locator('.solve')).toHaveCount(0);
    // 📒에서 푼 것은 나가면 📒 목록 — 개념으로 돌아온다
    await viewToggle(page).click();
    if (!isMobile) await expect.poll(() => page.locator('.read').evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(halfWidth + 40);
    await expectPinAtQuote(page, pin);
    await toggleBoth(page, pin, isMobile);
    // 다시 반반
    await startSolve(page, true, isMobile);
    await expectPinAtQuote(page, pin);
    await toggleBoth(page, pin, isMobile);
  });

  test('📒 오답노트를 다녀온 뒤에도 아이콘 · 밑줄이 반응한다', async ({ page, isMobile }) => {
    await openStudy(page);
    const pin = await seedLegacyPostit(page, '오답 메모');
    await openWorkbook(page);
    await viewToggle(page).click();
    await expect(page.getByRole('region', { name: '오답노트', exact: true })).toHaveCount(0);
    await expectPinAtQuote(page, pin);
    await toggleBoth(page, pin, isMobile);
  });
});

test.describe('개념 펜툴', () => {
  const pen = (page: Page) => page.getByRole('toolbar', { name: '펜툴' });
  const count = (page: Page, name: string) => page.evaluate((key) => CSS.highlights.get(key)?.size ?? 0, name);
  const tapAt = (page: Page, mobile: boolean, x: number, y: number) => mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);

  test('기본 개념 화면에서만 펜툴을 표시하고 작동시킨다', async ({ page, isMobile }) => {
    await openSubject(page);
    const toolbar = pen(page);
    const reading = page.locator('main.col-2 .read');
    if (!isMobile) await expect(rail(page).getByRole('toolbar', { name: '펜툴' })).toBeVisible();
    await toolbar.getByRole('button', { name: '포스트잇', exact: true }).click();
    await expect(reading).toHaveAttribute('data-pen-mode', 'note');

    await openWorkbook(page);
    await expect(toolbar).toHaveCount(0);
    await expect(reading).not.toHaveAttribute('data-pen-mode');
    await viewToggle(page).click();
    await expect(toolbar).toBeVisible();

    await startOx(page, { openBook: true });
    if (isMobile) await page.getByRole('button', { name: /개념 보기 \(카드 뒤집기\)/ }).click();
    await expect(reading.locator('.read-box').first()).toBeVisible();
    await expect(toolbar).toHaveCount(0);
    await expect(reading).not.toHaveAttribute('data-pen-mode');
    await expect(page.locator('.pen-cursor')).toHaveCount(0);

    if (isMobile) await page.getByRole('button', { name: /문제로 돌아가기/ }).click();
    await page.getByRole('button', { name: '나가기', exact: true }).click();
    // 📒에서 푼 것은 나가면 📒 목록으로 — 개념으로 돌아오면 펜툴이 다시 보인다
    await expect(toolbar).toHaveCount(0);
    await viewToggle(page).click();
    await expect(toolbar).toBeVisible();
  });

  test('색을 골라 밑줄과 형광펜을 끌어 칠하고 지운다', async ({ page, isMobile }) => {
    await openSubject(page);
    const toolbar = pen(page);
    await expect(toolbar).toHaveAttribute('aria-orientation', isMobile ? 'horizontal' : 'vertical');
    expect(await toolbar.getByRole('button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label'))))
      .toEqual(['펜 색 고르기 · 노랑', '밑줄', '형광펜', '포스트잇', '지우개']);
    const colorButton = toolbar.getByRole('button', { name: /펜 색 고르기/ });
    await colorButton.click();
    const palette = toolbar.getByRole('group', { name: '펜 색', exact: true });
    expect((await palette.boundingBox())!.x).toBeGreaterThan((await colorButton.boundingBox())!.x);
    await palette.getByRole('button', { name: '파랑 펜' }).click();
    await expect(palette).toHaveCount(0);
    await expect(colorButton).toHaveAccessibleName('펜 색 고르기 · 파랑');
    const underline = toolbar.getByRole('button', { name: '밑줄', exact: true });
    await underline.click();
    await expect(toolbar.locator('.pen-hint')).toHaveCount(0);
    await expect(underline).not.toHaveAttribute('title', /.+/);
    await underline.click();

    const textLine = () => page.locator('.read-box [data-mark-block] li').first().evaluate((el) => {
      const text = [...el.childNodes].find((node): node is Text => node instanceof Text && node.data.trim().length > 10)!;
      const range = document.createRange();
      const i = text.data.search(/\S/);
      range.setStart(text, i + 2);
      range.setEnd(text, i + 11);
      const r = range.getClientRects()[0]!;
      return { start: r.left + 1, end: r.right - 1, y: r.top + r.height / 2 };
    });
    const line = await textLine();
    const touch = isMobile ? await page.context().newCDPSession(page) : null;
    const touchAt = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
      touch!.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: line.y }] });
    const down = async () => {
      if (isMobile) await touchAt('touchStart', line.start);
      else { await page.mouse.move(line.start, line.y); await page.mouse.down(); }
    };
    const move = async () => {
      if (isMobile) {
        for (let i = 1; i <= 5; i++) await touchAt('touchMove', line.start + (line.end - line.start) * i / 5);
      } else await page.mouse.move(line.end, line.y, { steps: 5 });
    };
    const up = () => isMobile ? touchAt('touchEnd') : page.mouse.up();

    if (!isMobile) {
      await down();
      await move();
      await up();
      expect(await page.evaluate(() => getSelection()?.toString().trim())).not.toBe('');
      await expect(toolbar.getByRole('button', { pressed: true })).toHaveCount(0);
      await expect(page.locator('.pen-cursor')).toHaveCount(0);
    }
    for (const [label, style] of [['밑줄', 'underline'], ['형광펜', 'highlight']]) {
      await toolbar.getByRole('button', { name: label, exact: true }).click();
      await tapAt(page, isMobile, line.start, line.y);
      expect(await count(page, `pen-${style}-blue`)).toBe(0);
      await down();
      await move();
      await expect.poll(() => count(page, 'pen-preview')).toBeGreaterThan(0);
      if (style === 'underline') {
        const tint = await page.locator('.read-box [data-mark-block] li').first().evaluate((el) => getComputedStyle(el, '::highlight(pen-preview)').backgroundColor);
        expect(tint).not.toBe('rgba(0, 0, 0, 0)');
      }
      if (!isMobile) await expect(page.locator('.pen-cursor')).toBeVisible();
      await up();
      await expect.poll(() => count(page, `pen-${style}-blue`)).toBeGreaterThan(0);
      expect(await count(page, 'pen-preview')).toBe(0);
      if (!isMobile) {
        await page.locator('.read h1').hover();
        await expect(page.locator('.pen-cursor')).toBeHidden();
      }
    }
    // 화면의 낙관적 표시가 실제 IndexedDB 저장으로 완료된 뒤 새로고침한다.
    await expect.poll(() => page.evaluate(async (portPath) => {
      const { createMockPort } = await import(portPath) as typeof import('../src/data/mock/mockPort');
      const port = createMockPort();
      const subject = (await port.listSubjects())[0]!;
      const marks = await port.listMarks(subject.id);
      return marks.map((mark) => `${mark.style}-${mark.color}`).sort();
    }, '/src/data/mock/mockPort.ts')).toEqual(['highlight-blue', 'underline-blue']);
    await page.reload();
    await expect.poll(() => count(page, 'pen-underline-blue')).toBeGreaterThan(0);
    await expect.poll(() => count(page, 'pen-highlight-blue')).toBeGreaterThan(0);
    await toolbar.getByRole('button', { name: '지우개' }).click();
    const target = await textLine();
    await tapAt(page, isMobile, (target.start + target.end) / 2, target.y);
    await expect.poll(async () => (await count(page, 'pen-underline-blue')) + (await count(page, 'pen-highlight-blue'))).toBe(0);
  });

  test('박스 여백에 붙인 포스트잇을 접고 다시 열어도 위치와 일반 텍스트가 남는다', async ({ page, isMobile }, info) => {
    await openSubject(page);
    await pen(page).getByRole('button', { name: '포스트잇', exact: true }).click();
    await page.locator('.read h1').click();
    await expect(page.locator('.note-card')).toHaveCount(0);
    const article = page.locator('.read-box').first();
    const rect = (await article.boundingBox())!;
    const x = rect.x + rect.width * 0.2;
    const y = rect.y + 9;
    await tapAt(page, isMobile, x, y);

    const note = page.locator('.note-card[data-note]');
    const draft = page.locator('.note-card[data-ui="draft"]');
    const input = page.getByRole('textbox', { name: '포스트잇 내용' });
    await expect(input).toBeFocused();
    expect(await draft.evaluate((el) => el.getBoundingClientRect().top - document.querySelector('.read-box')!.getBoundingClientRect().top)).toBeCloseTo(9, -1);
    await expect(page.locator('.note-pin')).toHaveCount(0);
    const memo = '# 제목 $A$ **그대로**\n\n두 번째 줄';
    await input.fill(memo);
    await input.press('Control+Enter');
    await expect(note).toHaveCount(1);
    await note.getByRole('button', { name: '포스트잇 접기' }).click();
    const pin = page.locator('.note-pin');
    await expect(pin).toBeVisible();
    await expect(article.locator('.read-box-head').getByRole('button', { name: /포스트잇/, includeHidden: true })).toHaveCount(0);
    const offset = () => pin.evaluate((el) => {
      const paper = el.querySelector('i')!.getBoundingClientRect();
      const box = document.querySelector('.read-box')!.getBoundingClientRect();
      return { x: paper.x + paper.width / 2 - box.x, y: paper.y + paper.height / 2 - box.y, width: paper.width };
    });
    const position = await offset();
    expect(position.x).toBeCloseTo(rect.width * 0.2, -1);
    expect(position.y).toBeCloseTo(9, -1);
    expect(position.width).toBeGreaterThan(10);
    await page.reload();
    await expect(pin).toBeVisible();
    expect(await offset()).toEqual(position);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    if (isMobile) await pin.tap(); else await pin.press('Enter');
    await expect(pin).toHaveCount(0);
    await expect(input).toHaveValue(memo);
    await expect(input).toBeFocused();
    await input.press('Control+Enter');
    await expect(note.locator('.nc-text')).toHaveText(memo);
    await expect(note.locator('.katex, strong, h1')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('개념-펜툴-포스트잇.png') });
  });

  test('포스트잇은 빈 곳을 누르거나 오른쪽 위 접기 버튼을 눌러도 저장된다', async ({ page, isMobile }) => {
    await openSubject(page);
    const article = page.locator('.read-box').first();
    const startDraft = async (offset: number) => {
      const tool = pen(page).getByRole('button', { name: '포스트잇', exact: true });
      if (await tool.getAttribute('aria-pressed') !== 'true') await tool.click();
      const box = (await article.boundingBox())!;
      await tapAt(page, isMobile, box.x + box.width * offset, box.y + 14);
      const draft = page.locator('.note-card[data-ui="draft"]');
      await expect(draft.getByRole('textbox')).toBeFocused();
      return draft;
    };
    let draft = await startDraft(0.25);
    await expect(draft.getByRole('textbox')).toHaveAttribute('placeholder', /빈 곳.*Ctrl\+Enter/);
    await draft.getByRole('textbox').fill('빈 곳으로 저장한 메모');
    const pane = (await page.locator('main.col-2').boundingBox())!;
    await tapAt(page, isMobile, pane.x + 5, pane.y + 36);
    const note = page.locator('.note-card[data-note]');
    await expect(note).toHaveCount(1);
    await note.getByRole('button', { name: '포스트잇 접기' }).click();
    draft = await startDraft(0.7);
    await draft.getByRole('textbox').fill('접으며 저장한 메모');
    await draft.getByRole('button', { name: '포스트잇 접기' }).click();
    await expect(draft).toHaveCount(0);
    await page.reload();
    const pin = page.getByRole('button', { name: /접으며 저장한 메모/ });
    await expect(pin).toBeVisible();
    await pin.click();
    await expect.poll(() => note.locator('textarea').evaluateAll((inputs) => inputs.map((input) => input.value))).toContain('접으며 저장한 메모');
  });

  test('본문 위치가 살짝 바뀌는 동안에도 한 번 눌러 포스트잇을 붙인다', async ({ page, isMobile }) => {
    await openSubject(page);
    await pen(page).getByRole('button', { name: '포스트잇', exact: true }).click();
    const article = page.locator('.read-box').first();
    const { x, y, width } = (await article.boundingBox())!;
    const point = { x: x + width * 0.25, y: y + 18 };
    const touch = isMobile ? await page.context().newCDPSession(page) : null;
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    else { await page.mouse.move(point.x, point.y); await page.mouse.down(); }
    // 누르는 사이에 본문이 이동해도 같은 박스를 짧게 누른 동작은 유효하다.
    await page.locator('main.col-2').evaluate((el) => {
      el.scrollTop += 8;
      el.dispatchEvent(new Event('scroll'));
    });
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
    await expect(page.getByRole('textbox', { name: '포스트잇 내용' })).toBeFocused();
  });

  test('박스 오른쪽에서도 누른 점에 포스트잇이 붙고 접었다 다시 펴도 그 자리를 유지한다', async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 860, height: 800 });
    await openSubject(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await pen(page).getByRole('button', { name: '포스트잇', exact: true }).click();
    const article = page.locator('.read-box').first();
    const box = (await article.boundingBox())!;
    const x = Math.floor(box.x + box.width - 12);
    const y = Math.floor(box.y + 9);
    const at = { x: x - box.x, y: y - box.y };
    await tapAt(page, isMobile, x, y);

    const center = (target: Locator) => target.evaluate((el) => {
      const dot = el.getBoundingClientRect();
      const rect = document.querySelector('.read-box')!.getBoundingClientRect();
      return [dot.left + dot.width / 2 - rect.left, dot.top + dot.height / 2 - rect.top];
    });
    const matchesTap = async (target: Locator) => {
      await expect(target).toBeVisible();
      const [actualX, actualY] = await center(target);
      expect(actualX).toBeCloseTo(at.x, 0);
      expect(actualY).toBeCloseTo(at.y, 0);
    };
    const matchesPaperCorner = async (card: Locator) => {
      const corner = await card.evaluate((el) => {
        const paper = el.getBoundingClientRect();
        const box = document.querySelector('.read-box')!.getBoundingClientRect();
        return [paper.left - box.left, paper.top - box.top];
      });
      expect(corner[0]).toBeCloseTo(at.x, 0);
      expect(corner[1]).toBeCloseTo(at.y, 0);
    };
    const input = page.getByRole('textbox', { name: '포스트잇 내용' });
    await expect(input).toBeFocused();
    const draft = page.locator('.note-card[data-ui="draft"]');
    await matchesTap(draft.locator('.note-point'));
    await matchesPaperCorner(draft);
    await input.fill('오른쪽 메모');
    await input.press('Control+Enter');

    const note = page.locator('.note-card[data-note]');
    await matchesTap(note.locator('.note-point'));
    await matchesPaperCorner(note);
    const width = page.viewportSize()!.width;
    const paper = (await note.boundingBox())!;
    expect(paper.x).toBeGreaterThanOrEqual(0);
    expect(paper.x + paper.width).toBeLessThanOrEqual(width);
    await note.getByRole('button', { name: '포스트잇 접기' }).click();
    const pin = page.locator('.note-pin');
    await matchesTap(pin.locator('i'));
    if (isMobile) await pin.tap(); else await pin.click();
    await matchesTap(note.locator('.note-point'));
    await matchesPaperCorner(note);
  });

  test('접힌 포스트잇을 끌면 열리지 않고 새 자리에 저장된다', async ({ page, isMobile }) => {
    test.setTimeout(60_000);
    await openSubject(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await pen(page).getByRole('button', { name: '포스트잇', exact: true }).click();
    const article = page.locator('.read-box').first();
    const box = (await article.boundingBox())!;
    await tapAt(page, isMobile, box.x + box.width * 0.2, box.y + 16);
    const input = page.getByRole('textbox', { name: '포스트잇 내용' });
    await input.fill('접힌 채 옮긴 메모');
    await input.press('Control+Enter');
    const card = page.locator('.note-card[data-note]');
    await card.getByRole('button', { name: '포스트잇 접기' }).click();
    const pin = page.getByRole('button', { name: /접힌 채 옮긴 메모/ });
    const spot = () => pin.evaluate((el) => {
      const icon = el.getBoundingClientRect();
      const article = document.querySelector('.read-box')!.getBoundingClientRect();
      return { x: icon.x + icon.width / 2 - article.x, y: icon.y + icon.height / 2 - article.y };
    });
    await expect(pin).toBeVisible();
    const before = await spot();
    const icon = (await pin.boundingBox())!;
    const from = { x: icon.x + icon.width / 2, y: icon.y + icon.height / 2 };
    const to = { x: from.x + 64, y: from.y + 48 };

    if (isMobile) {
      const touch = await page.context().newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touch.detach();
    } else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 5 });
      await page.mouse.up();
    }

    await expect(card).toHaveCount(0);
    await expect.poll(async () => Math.abs((await spot()).x - before.x - 64)).toBeLessThan(1);
    expect((await spot()).y - before.y).toBeCloseTo(48, 0);
    if (!isMobile) {
      await pin.press('ArrowLeft');
      await expect.poll(async () => Math.abs((await spot()).x - before.x - 52)).toBeLessThan(1);
      await expect(pin).toBeFocused();
    }
    const moved = await spot();
    await page.reload();
    await expect(pin).toBeVisible();
    const restored = await spot();
    expect(restored.x).toBeCloseTo(moved.x, 0);
    expect(restored.y).toBeCloseTo(moved.y, 0);
    if (isMobile) await pin.tap(); else await pin.press('Enter');
    await expect(input).toHaveValue('접힌 채 옮긴 메모');
    const opened = await card.evaluate((el) => {
      const paper = el.getBoundingClientRect();
      const article = document.querySelector('.read-box')!.getBoundingClientRect();
      return { x: paper.left - article.left, y: paper.top - article.top };
    });
    expect(opened.x).toBeCloseTo(moved.x, 0);
    expect(opened.y).toBeCloseTo(moved.y, 0);
  });
});
