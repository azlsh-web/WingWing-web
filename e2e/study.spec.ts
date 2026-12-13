import { expect, test, type Locator, type Page } from '@playwright/test';
import { filterPanel, filterStep, pickAllIfAsked, pressOnly, setFilter } from './filter';

/**
 * 사용자 행동 하나를 처음부터 끝까지 따라간다 (재설계 화면, 2026-11-27):
 * 홈 → 과목 → ☰ 목차로 옮겨 가기 → 문제집(맨 위 유형 · 문제집 · 상태, 카드에서 바로 풀기) → 새로고침 뒤에도 기록 유지.
 * 🎧 듣기(개념 오른쪽 아래), 📒 오답노트(범위 판 → 목록 → ▶ 다 풀기), 빈칸도 확인한다.
 * 완료 기준: 화면에 보이는 것(문구·개수·기록)과 저장된 상태(새로고침 후)를 모두 확인한다.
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
    await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
  });
}

/** 포스트잇 여유: 아이콘·종이는 놓는 칸 가장자리에서 늘 이만큼 떨어진다 (noteLayout ROOM) */
const ROOM = 16;
/** 포스트잇을 놓는 칸 (화면 좌표): 단원 상자 + 좁은 옆 여백(양쪽 48, noteLayout SIDE). 개념 칸이 더 좁으면(폰) 개념 칸 안쪽 — 안 보이는 스크롤바 자리는 빼지 않는다 */
const noteEdges = (page: Page) => page.locator('main.col-2').evaluate((el) => {
  const r = el.getBoundingClientRect();
  const b = el.querySelector('.read')!.getBoundingClientRect();
  return {
    left: Math.max(r.left + el.clientLeft, b.left - 48), top: r.top + el.clientTop,
    right: Math.min(r.right - parseFloat(getComputedStyle(el).borderRightWidth), b.right + 48), bottom: r.top + el.clientTop + el.clientHeight,
  };
});

/**
 * 펼친 포스트잇 종이의 왼쪽 위(본문 첫 박스 기준)와, 그 종이가 있어야 할 가로 자리.
 * 종이는 누른 점(atX)에서 펼치되 놓는 칸(단원 상자 + 옆 여백) 오른쪽 여유(16px)를 넘으면 넘치는 만큼만 왼쪽으로 옮긴다.
 */
async function paperSpot(card: Locator, atX: number) {
  return card.evaluate((el, [x, room]) => {
    const paper = el.getBoundingClientRect();
    const box = document.querySelector('.read-box')!.getBoundingClientRect();
    const pane = el.closest<HTMLElement>('.col-2')!;
    const paneRight = pane.getBoundingClientRect().right - parseFloat(getComputedStyle(pane).borderRightWidth);
    const right = Math.min(paneRight, pane.querySelector('.read')!.getBoundingClientRect().right + 48) - room - box.left; // 안 보이는 스크롤바 자리는 빼지 않는다
    return { x: paper.left - box.left, y: paper.top - box.top, expectX: Math.min(x, right - paper.width) };
  }, [atX, ROOM] as const);
}

async function openSubject(page: Page) {
  await ignoreTours(page);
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
/** 과목 밖 화면(홈 · 🪄 · 요금제 · 관리자)의 왼쪽 줄 · 폰 아래 막대 */
const shellRail = (page: Page) => page.getByRole('navigation', { name: '화면 이동' });
/** 문제집 켜고 끄는 단추 (2026-12-02부터 개념 · 문제집 따로 — 문제집을 켜면 개념과 양옆, 폰은 하나씩 2026-12-13) */
const viewToggle = (page: Page) => page.locator('button[data-tour="notes"]');
/** 개념 켜고 끄는 단추 — 문제집이 켜져 있을 때만 끌 수 있다 */
const conceptToggle = (page: Page) => rail(page).getByRole('button', { name: '개념', exact: true });
/** 포스트잇 붙이기 버튼 — 개념 오른쪽 아래(셀로판지 · 듣기와 함께), 개념에서만 (2026-12-12) */
const postit = (page: Page) => page.getByRole('group', { name: '개념 도구' }).getByRole('button', { name: '포스트잇', exact: true });
const workbook = (page: Page) => page.getByRole('region', { name: '문제집', exact: true });
/** 문제집을 연다. 처음이라 필터가 저절로 뜨면 모두 골라 목록 전체를 본다 */
async function openWorkbook(page: Page) {
  if (!await workbook(page).isVisible()) await viewToggle(page).click();
  // 폰은 필터가 내용 칸을 덮으니 먼저 고르고 닫는다
  await pickAllIfAsked(page);
  await expect(workbook(page)).toBeVisible();
  return workbook(page);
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

test('어느 화면이든 1열: 홈 · 요금제 · 🪄도 과목 화면과 같은 자리에 🏠 · ⚙ (폰은 아래 막대)', async ({ page, isMobile }) => {
  await ignoreTours(page);
  await page.goto('/');
  const homeBtn = shellRail(page).getByRole('button', { name: '홈으로' });
  const gear = shellRail(page).getByRole('button', { name: '설정', exact: true });
  await expect(homeBtn).toBeVisible();
  const homeBox = (await homeBtn.boundingBox())!;
  const gearBox = (await gear.boundingBox())!;
  const view = page.viewportSize()!;
  if (isMobile) {
    // 폰: 화면 맨 아래 막대에 두 칸
    expect(homeBox.y + homeBox.height).toBeGreaterThan(view.height - 70);
    expect(Math.abs(homeBox.y - gearBox.y)).toBeLessThan(2);
  } else {
    // PC: 왼쪽 줄 맨 위 🏠 · 맨 아래 ⚙
    expect(homeBox.x).toBeLessThan(20);
    expect(gearBox.y).toBeGreaterThan(view.height - 80);
  }
  // ⚙ = 과목 화면과 같은 설정 판(테마 · 펫쌤 · 글씨 크기 · 요금제). 다시 누르면(×) 닫힌다
  await gear.click();
  const settings = page.getByRole('region', { name: '설정', exact: true });
  await expect(settings).toBeVisible();
  await expect(settings.getByRole('radiogroup', { name: '글씨 크기' })).toBeVisible();
  if (!isMobile) expect((await settings.boundingBox())!.x).toBeGreaterThanOrEqual(homeBox.x + homeBox.width);
  await gear.click();
  await expect(settings).toHaveCount(0);
  // 요금제에도 같은 줄 — 🏠로 홈에 돌아온다
  await page.goto('/#/plans');
  await expect(page.getByRole('heading', { name: '요금제', exact: true })).toBeVisible();
  await shellRail(page).getByRole('button', { name: '홈으로' }).click();
  await expect(page.getByRole('button', { name: /학습 시작/ }).first()).toBeVisible();
  // 과목 화면은 자기 줄(학습 도구) — 맨 위 칸은 같은 자리. 시험이 있으면 그 칸에 디데이, 🏠는 바로 아래 칸 (사용자 2026-12-13)
  await page.getByRole('button', { name: /학습 시작/ }).first().click();
  const studyHome = isMobile ? null : rail(page).getByRole('button', { name: '홈으로' });
  if (studyHome) {
    const box = (await studyHome.boundingBox())!;
    const countdown = rail(page).locator('.subject-exam-countdown');
    const top = (await countdown.count()) ? (await countdown.boundingBox())! : box;
    expect(Math.abs(box.x - homeBox.x)).toBeLessThan(1);
    expect(Math.abs(top.y - homeBox.y)).toBeLessThan(1);
    if (top !== box) expect(Math.abs(box.y - (top.y + top.height + 4))).toBeLessThan(1);
  }
  await expect(shellRail(page)).toHaveCount(0);
});

test('홈은 학기 글자와 과목만: ‹ ›로 한 학기씩 넘기고, 고른 학기를 기억한다', async ({ page, isMobile }) => {
  await ignoreTours(page);
  await page.goto('/');
  // 홈도 왼쪽 줄(폰은 아래 막대)에 🏠 · ⚙ — 어느 화면이든 1열 (사용자 2026-12-12). 🏠는 지금 화면 표시
  await expect(page.getByRole('button', { name: /학습 시작/ }).first()).toBeVisible();
  await expect(shellRail(page).getByRole('button', { name: '홈으로' })).toHaveAttribute('aria-current', 'page');
  await expect(shellRail(page).getByRole('button', { name: '설정', exact: true })).toBeVisible();
  const term = page.getByRole('navigation', { name: '학기' });
  const now = (await term.textContent()) ?? '';
  // ＋ 과목 추가는 🔍 공개 과목 담기만 — [새 과목 만들기]는 🪄 마술봉과 함께 발표판(P1)에서 숨김 (app/features.ts, 2026-12-13)
  await page.getByRole('button', { name: '과목 추가' }).first().click();
  const add = page.getByRole('dialog', { name: '과목 추가' });
  await expect(add.getByLabel('공개 과목 찾기')).toBeVisible();
  await expect(add.getByRole('button', { name: '새 과목 만들기' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(add).toBeHidden();
  // 과목 카드 윗띠: 큰 첫 글자 대신 과목 주제 그림 (사용자 2026-12-13 "생 오 생은 왜 뜨는 거야"). 폰은 띠를 그리지 않는다
  await expect(page.locator('.hs-band .hs-initial')).toHaveCount(0);
  if (!isMobile) await expect(page.locator('.hs-band .hs-art svg').first()).toBeVisible();
  // 🪄 만들기 주소를 직접 쳐도 홈으로 (FEATURES.magic 꺼짐 — 주소 · 화면 코드는 그대로)
  await page.goto('/#/make');
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('button', { name: /학습 시작/ }).first()).toBeVisible();
  // 지난 학년도 과목을 하나 둔다: 샘플 과목의 학년도를 ✎ → 과목 정보 고치기에서 한 해 앞으로
  await page.getByRole('button', { name: /오픈소스SW입문 \(샘플\) 고치기/ }).click();
  const panel = page.getByRole('dialog', { name: '오픈소스SW입문 (샘플)' });
  await panel.getByRole('button', { name: '과목 정보 고치기' }).click();
  await page.locator('select[aria-label="학년도"]').selectOption({ index: 0 });
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('select[aria-label="학년도"]')).toHaveCount(0);
  await page.mouse.click(4, 4);
  await expect(panel).toBeHidden();
  await expect(term).toHaveText(now);
  await expect(page.getByRole('button', { name: /오픈소스SW입문/ })).toHaveCount(0);
  await term.getByRole('button', { name: '앞 학기' }).click();
  await expect(page.getByRole('button', { name: /오픈소스SW입문 \(샘플\) 학습 시작/ })).toBeVisible();
  // 새로 고쳐도 고른 학기 그대로 (과목이 있는 학기라서 — 빈 학기를 기억했으면 오늘 학기부터 연다)
  await page.reload();
  await expect(page.getByRole('button', { name: /오픈소스SW입문 \(샘플\) 학습 시작/ })).toBeVisible();
  await term.getByRole('button', { name: '다음 학기' }).click();
  await expect(term).toHaveText(now);
  await expect(page.getByRole('button', { name: /오픈소스SW입문/ })).toHaveCount(0);
});

test('✎는 내 과목에만: 누르면 그 과목 관리 판(정보 · 달력)이 뜨고 바깥을 누르면 닫힌다', async ({ page }) => {
  await ignoreTours(page);
  await page.goto('/');
  await page.getByRole('button', { name: /오픈소스SW입문 \(샘플\) 고치기/ }).click();
  const panel = page.getByRole('dialog', { name: '오픈소스SW입문 (샘플)' });
  // 🪄 마술봉 · 🎙 녹음 할 일은 발표판(P1)에서 숨김 (app/features.ts, 2026-12-13)
  await expect(panel.getByRole('button', { name: '🪄 마술봉' })).toHaveCount(0);
  await expect(panel.getByRole('button', { name: '과목 정보 고치기' })).toBeVisible();
  await expect(panel.getByLabel(/\d+월 달력$/)).toBeVisible();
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
  // 샘플 과목에는 게임이 없다. 탐험 맵이 있는 과목은 탐험 맵 검사에서 확인한다.
  await expect(toolBar.getByRole('button', { name: '탐험 맵' })).toHaveCount(0);
  // PC: 🏠 · ☰ · 개념 · 문제집 … ⚙ (디데이는 🏠 위 글씨, 구분선 없음, 2026-12-13). 폰 아래 막대도 같은 다섯: 🏠 · ☰ · 개념 · 문제집 · ⚙
  await expect(toolBar.getByRole('button')).toHaveCount(5);
  await expect(toolBar.locator('.rail-sep')).toHaveCount(0);
  await expect(toolBar.locator('button[data-tour="notes"]')).toHaveCount(1);
  // 버튼 이름표는 data-tip
  // 문제집 아이콘: 개념 아이콘과 같은 그림 · 같은 남색 테두리 · 빨간 공책은 그대로, ×만 ✓로 (사용자 2026-12-13 "테두리 색 정도는 남겨놨으면")
  await expect(viewToggle(page).locator('img')).toHaveAttribute('src', '/icons/view-workbook-check.png');
  await expect(conceptToggle(page).locator('img')).toHaveAttribute('src', '/icons/view-concept.png');
  await expect(viewToggle(page)).toHaveAttribute('data-tip', '문제집 켜기');
  await expect(viewToggle(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(conceptToggle(page)).toHaveAttribute('aria-pressed', 'true');
  if (isMobile) {
    const floating = page.getByRole('group', { name: '개념 도구' });
    await expect(floating.getByRole('button', { name: '듣기', exact: true })).toBeVisible();
    await expect(floating.getByRole('button', { name: '셀로판지' })).toBeVisible();
    await expect(floating.getByRole('button', { name: '포스트잇', exact: true })).toBeVisible();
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
    // 폰: 🏠 · ⚙는 목차 판 안이 아니라 아래 막대에 늘 있다 (2026-12-13)
    await expect(toolBar.getByRole('button', { name: '홈으로' })).toBeVisible();
    await expect(toolBar.getByRole('button', { name: '설정', exact: true })).toBeVisible();
    await expect(toc.getByRole('button', { name: '홈으로' })).toHaveCount(0);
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
  // 닫힌 목차 아이콘은 직접 그린 점 + 막대 세 줄(lucide 아님) — 닫기(X)만 아니면 된다
  await expect(toggle.locator('svg')).not.toHaveClass(/lucide-x/);
  const picker = page.locator('aside.sheet.pick');
  const settings = toolBar.getByRole('button', { name: '설정', exact: true });
  await settings.click();
  await expect(picker).toHaveCount(0);
  // ⚙ 설정은 ☰ 목차와 같은 자리에 붙어 열린다 (2026-12-12)
  const settingsPanel = page.locator('.set-dock');
  expect((await settingsPanel.boundingBox())!.x).toBeCloseTo((await toolBar.boundingBox())!.width, 0);
  expect(await readPosition()).toEqual(before);
  await settings.click();
  await expect(settingsPanel).toHaveCount(0);
});

test('설정: PC는 오른쪽 아래 단추가 같은 자리에 남고, 폰은 아래 막대 ⚙로 열면 목차 판 맨 위 줄 ×로 닫으며 그 아래를 덮는다', async ({ page, isMobile }) => {
  await openSubject(page);
  const settings = page.getByRole('region', { name: '설정', exact: true });
  const settingsButton = page.getByRole('button', { name: '설정', exact: true });
  const openSettings = async () => {
    if (isMobile && !await settingsButton.isVisible()) await rail(page).getByRole('button', { name: '목차' }).click();
    await settingsButton.click();
    await expect(settings).toBeVisible();
  };
  const cello = page.getByRole('button', { name: '셀로판지', exact: true });
  const before = await cello.boundingBox();
  await openSettings();
  if (isMobile) {
    // 폰 (2026-12-01 · 12-13): 설정은 목차 판 맨 위 줄 아래를 덮는 전체 화면, 닫기(×)는 그 줄 오른쪽. 떠 있는 버튼 · 펜은 안 보인다
    const toc = page.locator('.toc-open');
    await expect(toc.locator('.toc-top')).toBeVisible();
    await expect(toc.getByRole('region', { name: '설정', exact: true })).toBeVisible();
    await expect(settingsButton.locator('svg')).toHaveClass(/lucide-x/);
    expect((await settings.boundingBox())!.y).toBeGreaterThanOrEqual((await toc.locator('.toc-top').boundingBox())!.y + 20);
    await expect(cello).toHaveCount(0);
    await expect(page.getByRole('toolbar', { name: '펜툴' })).toHaveCount(0);
    // 아래 막대까지 덮는다 — 막대는 숨고 설정은 화면 맨 아래까지
    await expect(rail(page)).toBeHidden();
    const cover = (await toc.locator('.toc-cover').boundingBox())!;
    expect(cover.y + cover.height).toBeCloseTo(page.viewportSize()!.height, 0);
    // ×는 설정만 닫고 들어온 길로: 아래 막대에서 열었으면 본문으로 (막대도 다시 보인다)
    await settingsButton.click();
    await expect(settings).toHaveCount(0);
    await expect(settingsButton.locator('svg')).not.toHaveClass(/lucide-x/);
    await expect(page.locator('.toc-open')).toHaveCount(0);
    await expect(rail(page)).toBeVisible();
    // 목차 판을 연 채 ⚙를 눌렀으면 ×는 목차 판으로. Esc는 판을 모두 닫는다
    await rail(page).getByRole('button', { name: '목차' }).click();
    await settingsButton.click();
    await expect(settings).toBeVisible();
    await settingsButton.click();
    await expect(settings).toHaveCount(0);
    await expect(toc.getByRole('tree')).toBeVisible();
    await expect(rail(page)).toBeVisible();
    await settingsButton.click();
    await expect(rail(page)).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('.toc-open')).toHaveCount(0);
    await expect(rail(page)).toBeVisible();
    await expect(cello).toBeVisible();
  } else {
    await expect(cello).toBeVisible();
    await expect(page.getByRole('button', { name: '듣기', exact: true })).toBeVisible();
    expect(await cello.boundingBox()).toEqual(before);
    // 본문 옆에 붙어 있어 허공을 눌러도 닫히지 않는다 — ⚙(×)로 닫는다 (2026-12-12)
    await page.locator('.read h1').first().click();
    await expect(settings).toBeVisible();
    await rail(page).getByRole('button', { name: '설정', exact: true }).click();
    await expect(settings).toHaveCount(0);
  }

  // 문제집: PC · 폰 모두 문제집 칸 오른쪽 아래에 필터 버튼 하나 (2026-12-02)
  await openWorkbook(page);
  const corner = page.locator('.float-corner');
  await expect(corner.getByRole('group', { name: '문제 유형' })).toHaveCount(0);
  await expect(corner.locator('.rail-filter')).toHaveCount(1);
  if (isMobile) await expect(rail(page).getByRole('button')).toHaveCount(5);
});

test('OX 안 푼 문제를 문제집에서 바로 풀면 새로고침 뒤에도 안 푼 문제가 0으로 남는다', async ({ page }) => {
  await openSubject(page);
  // 샘플 데이터에는 안 푼 OX가 1개 있다. 필터에서 OX · 안 푼만 고르면 그 카드 하나
  const list = await openWorkbook(page);
  await setFilter(page, { formats: [/^OX/], results: [/^안 푼/] });
  const cards = list.locator('.wb-question');
  await expect(cards).toHaveCount(1);
  // 카드에서 O를 고르는 순간 채점된다 (방금 푼 카드는 필터를 바꿀 때까지 그 자리에 남는다)
  await cards.first().getByRole('button', { name: 'O', exact: true }).click();
  await expect(cards.first().locator('.solve-choices button.is-hit')).toBeVisible();
  // 기록은 IndexedDB에 비동기로 쓰인다. 느린 CI에서 쓰기 전에 새로고침하면 사라지므로 잠깐 기다린다
  await page.waitForTimeout(1500);

  await page.reload();
  const start = page.getByRole('button', { name: '학습 시작' }).first();
  await expect(start.or(rail(page))).toBeVisible();
  if (await start.isVisible()) await start.click();
  // 필터는 기억하지 않는다(2026-12-12) — 다시 열면 전체로 시작. OX만 다시 고르면 안 푼 OX는 0 (풀이 기록은 남는다)
  await openWorkbook(page);
  await expect(filterPanel(page)).toHaveCount(0);
  await pressOnly(await filterStep(page, 1), [/^OX/]);
  const results = await filterStep(page, 2);
  await expect(results.getByRole('button', { name: /^안 푼 문제/ }).locator('.wbf-cnt')).toHaveText('0');
});

test.describe('🎧 듣기', () => {
  // 펫쌤을 켜 둔다. 소리는 내지 않고 문장이 끝나지 않게 해 읽는 줄이 그대로 머물게 한다 (CI 브라우저엔 목소리가 없을 수 있다)
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('wingwing:show-notes', '1');
      if ('speechSynthesis' in window) window.speechSynthesis.speak = () => {};
    });
  });

  // 쌤 목소리 모델을 받아 두지 않았으면 첫 🎧는 ⚙️를 열어 받기로 안내하고, ⚙️를 닫고 다시 누르면 기기 목소리로 읽는다 (사용자 2026-12-12 설계 — 12-13에 바꿨다가 되돌림)
  async function listen(page: Page) {
    await page.getByRole('button', { name: '듣기', exact: true }).click();
    await expect(page.getByRole('button', { name: '받기' })).toBeFocused();
    await expect(page.getByRole('button', { name: '듣기 중지' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: '받기' })).toHaveCount(0);
    await page.getByRole('button', { name: '듣기', exact: true }).click();
  }

  test('개념 오른쪽 아래 🎧를 누르면 보던 단원부터 읽고(읽는 줄 칠함), ⏹면 다시 🎧', async ({ page, isMobile }) => {
    await openSubject(page);
    await listen(page);
    await expect(page.getByRole('button', { name: '듣기 중지' })).toBeVisible();
    expect(await page.evaluate(() => CSS.highlights.has('tts-now') || !!document.querySelector('.tts-li'))).toBe(true);
    // 폰은 듣는 동안 아래 막대가 통째로 조작이 된다
    if (isMobile) await expect(rail(page).getByRole('button', { name: '목차' })).toBeVisible();
    await page.getByRole('button', { name: '듣기 중지' }).click();
    await expect(page.getByRole('button', { name: '듣기', exact: true })).toBeVisible();
    await expect(rail(page).getByRole('button', { name: '목차' })).toBeVisible();
  });

  test('듣는 중에 문제집을 함께 켜도 이어 읽고, 개념을 끄면 멈춘다 (폰은 하나씩이라 문제집을 켜면 멈춘다)', async ({ page, isMobile }) => {
    await openSubject(page);
    await listen(page);
    await expect(page.getByRole('button', { name: '듣기 중지' })).toBeVisible();
    await openWorkbook(page);
    if (!isMobile) {
      await expect(page.getByRole('button', { name: '듣기 중지' })).toBeVisible();
      await conceptToggle(page).click();
    }
    await expect(page.getByRole('button', { name: '듣기 중지' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '듣기', exact: true })).toBeHidden();
  });
});

test('펫쌤이 꺼져 있으면 듣기를 누를 수 없다', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('wingwing:show-notes', '0'));
  await openSubject(page);
  await expect(page.getByRole('button', { name: '듣기', exact: true })).toBeDisabled();
});

test('문제집을 처음 열면 전체 문제가 바로 보이고, 필터에서 문제집 → 유형 → 상태로 고른 마지막 숫자만큼 푼다', async ({ page }) => {
  await openSubject(page);
  await viewToggle(page).click();
  const list = workbook(page);
  const cards = list.locator('.wb-question');
  const panel = filterPanel(page);
  // 필터는 기억하지 않는다(2026-12-12) — 처음엔 문제집 · 유형 · 상태 모두 골라져 있어 필터 없이 문제가 바로 보인다
  await expect(panel).toHaveCount(0);
  await expect(cards.first()).toBeVisible();
  await expect(page.locator('.float-corner').getByRole('group', { name: '문제 유형' })).toHaveCount(0);

  // ① 문제집: 하나라도 골라야 [다음]. 맨 뒤 ＋는 내 문제 만들기
  const books = await filterStep(page, 0);
  await expect(books.getByRole('button').last()).toHaveAccessibleName('내 문제 만들기');
  await books.locator('.wbf-all').click();
  await expect(panel.getByRole('button', { name: '다음' })).toBeDisabled();
  await books.locator('.wbf-all').click();
  await panel.getByRole('button', { name: '다음' }).click();

  // ② 유형: OX · 3지 · 5지만 (단답은 없다)
  const formats = panel.getByRole('group', { name: '문제 유형', exact: true });
  await expect(formats.locator('button[aria-pressed]:not(.wbf-all)')).toHaveText([/^OX/, /^3지/, /^5지/]);
  await pressOnly(formats, [/^OX/]);
  await panel.getByRole('button', { name: '다음' }).click();

  // ③ 상태: 숫자는 고른 문제집 · 유형 안에서 센다 — 안 푼 · O · △ · X를 더하면 유형까지 남은 수
  const results = panel.getByRole('group', { name: '풀이 상태', exact: true });
  const num = async (b: Locator) => Number((await b.locator('.wbf-cnt').textContent()) ?? 'NaN');
  const parts = results.locator('button[aria-pressed]:not(.wbf-all)');
  await expect(parts).toHaveText([/^안 푼/, /^O/, /^△/, /^X/, /^★/]);
  let sum = 0;
  for (let i = 0; i < 4; i++) sum += await num(parts.nth(i));
  const oxLeft = Number(await panel.locator('.wbf-step').nth(1).locator('.wbf-left').textContent());
  expect(sum).toBe(oxLeft);
  await pressOnly(results, [/^안 푼/, /^O/, /^△/, /^X/]);
  const go = panel.getByRole('button', { name: /문제 풀기$/ });
  await expect(go).toHaveText(`${oxLeft}문제 풀기`);
  await go.click();
  await expect(panel).toHaveCount(0);
  await expect(cards).toHaveCount(oxLeft);
  // 왼쪽 줄 필터 아래 숫자도 같다
  await expect(page.locator('.rail-filter .rail-count')).toHaveText(String(oxLeft));

  // ★만 남기면 ★ 숫자만큼
  const again = await filterStep(page, 2);
  const starN = await num(again.getByRole('button', { name: /^별표한 문제/ }));
  await pressOnly(again, [/^★/]);
  await expect(cards).toHaveCount(starN);

  // ＋는 내 문제 만들기를 연다
  const bookRow = await filterStep(page, 0);
  await bookRow.getByRole('button', { name: '내 문제 만들기' }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('aside.make')).toBeVisible();
  await page.locator('aside.make').getByRole('button', { name: '문제집으로 돌아가기' }).click();
  await expect(page.locator('aside.make')).toHaveCount(0);
  await expect(list).toBeVisible();
});

test('신고 내용 입력칸에서 Ctrl+Enter로 신고를 보낼 수 있다', async ({ page }) => {
  await openSubject(page);
  const list = await openWorkbook(page);
  await list.getByRole('button', { name: '문제 신고' }).first().click();
  const report = page.getByRole('textbox', { name: '신고 내용' });
  await report.press('Control+Enter');
  await expect(report).toBeVisible();
  await report.fill('선지 설명을 검토해 주세요.');
  await report.press('Control+Enter');
  await expect(page.getByText('신고를 보냈어요.', { exact: false })).toBeVisible();
  await expect(report).toHaveCount(0);
});

test('빈칸 = 셀로판지 판: 판 아래 핵심어만 안 보이고(누르면 그 낱말만 보임), 스크롤은 개념만 · 꾹 끌면 판만, 판 밖 펜툴은 그대로, ×로 끈다', async ({ page, isMobile }) => {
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
  // 판 아래 숨은 핵심어를 짧게 누르면 그 낱말만 보이고, 다시 누르면 숨는다 (자리 · 크기는 그대로, 색만)
  const hidden = concept.locator('.ui-blank[data-under]').first();
  const wordBox = await hidden.boundingBox();
  await hidden.click();
  await expect(hidden).toHaveAttribute('data-peek', '');
  expect(await hidden.evaluate((el) => getComputedStyle(el).color)).not.toBe('rgba(0, 0, 0, 0)');
  expect(await hidden.boundingBox()).toEqual(wordBox);
  await hidden.click();
  await expect(hidden).not.toHaveAttribute('data-peek');
  expect(await hidden.evaluate((el) => getComputedStyle(el).color)).toBe('rgba(0, 0, 0, 0)');
  // 도구줄은 판 위쪽 바깥 — 판 안 첫 줄을 가리지 않는다
  const tab = (await panel.locator('.cello-tab').boundingBox())!;
  expect(tab.y + tab.height).toBeLessThanOrEqual((await panel.boundingBox())!.y + 1);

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

  // − = 셀로판지 끄기: 판 · 판 색 글자가 사라지고 보던 개념 자리 그대로
  const before = await scrollTop();
  await page.getByRole('button', { name: '셀로판지 끄기' }).click();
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
    let spot = await blankSpot(page);
    if (!spot) throw new Error('누를 빈 곳이 없다');
    const tap = () => (isMobile ? page.touchscreen.tap(spot!.x, spot!.y) : page.mouse.click(spot!.x, spot!.y));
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
    expect(await page.evaluate(() => getSelection()!.isCollapsed)).toBe(false);
    await tap();
    await expect.poll(() => plays(page)).toBe(2);
    // 폰은 고르기가 멈추면 펜툴이 글자 아래에 뜬다 — 펜툴을 피해 빈 곳을 다시 찾는다
    if (isMobile) {
      await expect(page.getByRole('toolbar', { name: '펜툴' })).toBeVisible();
      spot = await blankSpot(page);
    }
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

  test('📒 오답노트를 다녀온 뒤에도 아이콘 · 밑줄이 반응한다', async ({ page, isMobile }) => {
    await openStudy(page);
    const pin = await seedLegacyPostit(page, '오답 메모');
    await openWorkbook(page);
    await viewToggle(page).click();
    await expect(workbook(page)).toHaveCount(0);
    await expectPinAtQuote(page, pin);
    await toggleBoth(page, pin, isMobile);
  });
});

test.describe('개념 펜툴', () => {
  const pen = (page: Page) => page.getByRole('toolbar', { name: '펜툴' });
  const count = (page: Page, name: string) => page.evaluate((key) => CSS.highlights.get(key)?.size ?? 0, name);
  const tapAt = (page: Page, mobile: boolean, x: number, y: number) => mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);

  // 포스트잇은 셀로판지처럼 개념에서만 — 개념 오른쪽 아래 버튼 (2026-12-12). 펜툴은 글자를 고르면 뜬다
  test('포스트잇 버튼은 개념에만 있고, 문제집만 보면 버튼도 붙이기도 꺼진다', async ({ page, isMobile }) => {
    await openSubject(page);
    const reading = page.locator('main.col-2 .read');
    // 좁게 쌓일 때 위부터: 포스트잇 · 셀로판지 · 듣기 (가로로 놓일 때도 같은 순서)
    expect(await page.getByRole('group', { name: '개념 도구' }).locator(':scope > button, :scope > span > button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label'))))
      .toEqual(['포스트잇', '셀로판지', '듣기']);
    await postit(page).click();
    await expect(postit(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(reading).toHaveAttribute('data-pen-mode', 'note');

    // 양옆이면 개념이 보이니 그대로 쓴다. 폰은 하나씩이라 문제집을 켜면 개념 칸이 감춰져 붙이기도 꺼진다 (2026-12-13)
    await openWorkbook(page);
    if (isMobile) {
      await expect(page.locator('.subject-grid.dual')).toHaveCount(0);
      await expect(postit(page)).toHaveCount(0);
      await expect(reading).not.toHaveAttribute('data-pen-mode');
      // 개념을 누르면 문제집을 닫고 개념만 — 붙이기는 꺼진 채
      await conceptToggle(page).click();
      await expect(workbook(page)).toHaveCount(0);
      await expect(postit(page)).toHaveAttribute('aria-pressed', 'false');
      return;
    }
    await expect(postit(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(reading).toHaveAttribute('data-pen-mode', 'note');
    // PC 반반: 개념 도구가 세로로 쌓인다 — 위부터 포스트잇 · 셀로판지 · 듣기
    const ys = await Promise.all(['포스트잇', '셀로판지', '듣기'].map(async (name) =>
      (await page.getByRole('group', { name: '개념 도구' }).getByRole('button', { name, exact: true }).boundingBox())!.y));
    expect(ys[0]).toBeLessThan(ys[1]!);
    expect(ys[1]).toBeLessThan(ys[2]!);
    // 개념을 끄면(문제집만) 버튼이 없고 붙이기도 꺼진다
    await conceptToggle(page).click();
    await expect(postit(page)).toHaveCount(0);
    await expect(reading).not.toHaveAttribute('data-pen-mode');
    await expect(page.locator('.pen-cursor')).toHaveCount(0);
    // 셀로판지처럼 개념을 끄면 붙이기도 꺼진 채로 돌아온다
    await conceptToggle(page).click();
    await expect(postit(page)).toHaveAttribute('aria-pressed', 'false');
    // 다시 켜고, Esc로 끈다
    await postit(page).click();
    await expect(reading).toHaveAttribute('data-pen-mode', 'note');
    await page.keyboard.press('Escape');
    await expect(postit(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(reading).not.toHaveAttribute('data-pen-mode');
  });

  test('글자를 고르면 펜툴이 떠서 색을 골라 밑줄 · 형광펜을 칠하고, 표시를 눌러 바꾸고, 다시 골라 지운다', async ({ page, isMobile }) => {
    await openSubject(page);
    const textLine = () => page.locator('.read-box [data-mark-block] li').first().evaluate((el) => {
      const text = [...el.childNodes].find((node): node is Text => node instanceof Text && node.data.trim().length > 10)!;
      const range = document.createRange();
      const i = text.data.search(/\S/);
      range.setStart(text, i + 2);
      range.setEnd(text, i + 11);
      const r = range.getClientRects()[0]!;
      return { start: r.left + 1, end: r.right - 1, y: r.top + r.height / 2, top: r.top, bottom: r.bottom };
    });
    // PC는 마우스로 끌어 고른다. 폰은 길게 눌러 고르기를 흉내 낸다(고르기가 멈추면 펜툴이 뜬다)
    const select = async () => {
      if (!isMobile) {
        const line = await textLine();
        await page.mouse.move(line.start, line.y);
        await page.mouse.down();
        await page.mouse.move(line.end, line.y, { steps: 5 });
        await page.mouse.up();
      } else {
        await page.locator('.read-box [data-mark-block] li').first().evaluate((el) => {
          const text = [...el.childNodes].find((node): node is Text => node instanceof Text && node.data.trim().length > 10)!;
          const i = text.data.search(/\S/);
          const range = document.createRange();
          range.setStart(text, i + 2);
          range.setEnd(text, i + 11);
          getSelection()!.removeAllRanges();
          getSelection()!.addRange(range);
        });
      }
      await expect(pen(page)).toBeVisible();
    };
    await select();
    const toolbar = pen(page);
    expect(await toolbar.getByRole('button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label'))))
      .toEqual(['복사', '지우개', '노랑 펜', '초록 펜', '파랑 펜', '분홍 펜', '형광펜', '밑줄']);
    // PC는 고른 글자 위, 폰은 아래(휴대폰 자체 메뉴와 겹치지 않게)
    const line = await textLine();
    const bar = (await toolbar.boundingBox())!;
    if (isMobile) expect(bar.y).toBeGreaterThanOrEqual(line.bottom);
    else expect(bar.y + bar.height).toBeLessThanOrEqual(line.top);
    // 네 색은 늘 펼쳐져 있고, 하나를 누르면 그 색이 골라진 채 펜툴은 그대로
    const palette = toolbar.getByRole('group', { name: '펜 색', exact: true });
    await palette.getByRole('button', { name: '파랑 펜' }).click();
    await expect(palette.getByRole('button', { name: '파랑 펜' })).toHaveAttribute('aria-pressed', 'true');
    await expect(palette.getByRole('button', { name: '노랑 펜' })).toHaveAttribute('aria-pressed', 'false');
    // 폰에서도 펜툴이 화면 안에 들어간다
    expect((await toolbar.boundingBox())!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    for (const [label, style] of [['밑줄', 'underline'], ['형광펜', 'highlight']]) {
      if (!await toolbar.isVisible()) await select();
      await toolbar.getByRole('button', { name: label, exact: true }).click();
      await expect.poll(() => count(page, `pen-${style}-blue`)).toBeGreaterThan(0);
      await expect(toolbar).toHaveCount(0);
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
    // 표시를 짧게 누르면 그 자리에 작은 펜툴 — 겹치면 나중에 칠한 형광펜부터
    const pop = page.getByRole('toolbar', { name: '펜 표시 바꾸기' });
    const again = await textLine();
    await tapAt(page, isMobile, (again.start + again.end) / 2, again.y);
    await pop.getByRole('button', { name: '분홍 펜' }).click();
    await expect.poll(() => count(page, 'pen-highlight-pink')).toBe(1);
    const popBox = (await pop.boundingBox())!;
    expect(popBox.x).toBeGreaterThanOrEqual(0);
    expect(popBox.x + popBox.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(popBox.y + popBox.height <= again.y || popBox.y >= again.y).toBe(true);
    await page.screenshot({ path: test.info().outputPath('pop.png') });
    await pop.getByRole('button', { name: '지우개' }).click();
    await expect(pop).toHaveCount(0);
    await expect.poll(() => count(page, 'pen-highlight-pink')).toBe(0);
    expect(await count(page, 'pen-underline-blue')).toBe(1);
    // 같은 곳을 다시 골라 [지우개]
    await select();
    await pen(page).getByRole('button', { name: '지우개' }).click();
    await expect.poll(async () => (await count(page, 'pen-underline-blue')) + (await count(page, 'pen-highlight-blue'))).toBe(0);
  });

  test('박스 여백에 붙인 포스트잇을 접고 다시 열어도 위치와 글 모양(제목·굵게)이 남는다', async ({ page, isMobile }, info) => {
    await openSubject(page);
    await postit(page).click();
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
    // 노션식 입력칸(2026-12-01): '# '은 제목, **…**는 굵게 — 치는 순간 모양이 되고 저장 뒤에도 같은 모양
    await input.pressSequentially('# 제목');
    await input.press('Enter');
    await input.pressSequentially('**굵게** 두 번째 줄');
    await input.press('Control+Enter');
    await expect(note).toHaveCount(1);
    await note.getByRole('button', { name: '포스트잇 접기' }).click();
    const pin = page.locator('.note-pin');
    await expect(pin).toBeVisible();
    await expect(article.locator('.read-box-head').getByRole('button', { name: /포스트잇/, includeHidden: true })).toHaveCount(0);
    const offset = () => pin.evaluate((el) => {
      const paper = el.querySelector('i')!.getBoundingClientRect();
      const box = document.querySelector('.read-box')!.getBoundingClientRect();
      // 아이콘의 왼쪽 위 = 누른 점 (펼친 종이의 왼쪽 위와 같은 자리)
      return { x: paper.x - box.x, y: paper.y - box.y, width: paper.width };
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
    await expect(input.locator('h1')).toHaveText('제목');
    await expect(input).toBeFocused();
    await input.press('Control+Enter');
    await expect(note.locator('.nc-text h1')).toHaveText('제목');
    await expect(note.locator('.nc-text strong')).toHaveText('굵게');
    await page.screenshot({ path: info.outputPath('개념-펜툴-포스트잇.png') });
  });

  test('포스트잇은 빈 곳을 누르거나 오른쪽 위 접기 버튼을 눌러도 저장된다', async ({ page, isMobile }) => {
    await openSubject(page);
    const article = page.locator('.read-box').first();
    const startDraft = async (offset: number) => {
      const tool = postit(page);
      if (await tool.getAttribute('aria-pressed') !== 'true') await tool.click();
      const box = (await article.boundingBox())!;
      await tapAt(page, isMobile, box.x + box.width * offset, box.y + 14);
      const draft = page.locator('.note-card[data-ui="draft"]');
      await expect(draft.getByRole('textbox')).toBeFocused();
      return draft;
    };
    let draft = await startDraft(0.25);
    await expect(draft.getByRole('textbox')).toHaveAttribute('aria-placeholder', /바깥을 누르면 저장/);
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
    await expect.poll(() => note.getByRole('textbox').evaluateAll((inputs) => inputs.map((input) => input.textContent))).toContain('접으며 저장한 메모');
  });

  test('본문 위치가 살짝 바뀌는 동안에도 한 번 눌러 포스트잇을 붙인다', async ({ page, isMobile }) => {
    await openSubject(page);
    await postit(page).click();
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
    await postit(page).click();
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
    // 종이는 누른 점에서 펼치고, 본문 칸 오른쪽을 넘치면 넘치는 만큼만 왼쪽으로 옮긴다(누른 점 표시는 그대로)
    const matchesPaperCorner = async (card: Locator) => {
      const corner = await paperSpot(card, at.x);
      expect(corner.x).toBeCloseTo(corner.expectX, 0);
      expect(corner.y).toBeCloseTo(at.y, 0);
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
    if (!isMobile) await page.mouse.move(0, 0); // 마우스가 남아 있으면 아이콘이 커져(scale) 자리가 달라 보인다
    // 아이콘은 왼쪽 위가 누른 점 (오른쪽 여유를 넘으면 그만큼만 안쪽)
    const corner = await pin.locator('i').evaluate((el, room) => {
      const r = el.getBoundingClientRect();
      const box = document.querySelector('.read-box')!.getBoundingClientRect();
      const pane = el.closest<HTMLElement>('.col-2')!;
      const paneRight = pane.getBoundingClientRect().right - parseFloat(getComputedStyle(pane).borderRightWidth);
      const right = Math.min(paneRight, pane.querySelector('.read')!.getBoundingClientRect().right + 48) - room - box.left; // 안 보이는 스크롤바 자리는 빼지 않는다
      return { x: r.left - box.left, y: r.top - box.top, expectX: right - r.width };
    }, ROOM);
    expect(corner.x).toBeCloseTo(Math.min(at.x, corner.expectX), 0);
    expect(corner.y).toBeCloseTo(at.y, 0);
    if (isMobile) await pin.tap(); else await pin.click();
    await matchesTap(note.locator('.note-point'));
    await matchesPaperCorner(note);
  });

  test('접힌 포스트잇을 끌면 열리지 않고 새 자리에 저장된다', async ({ page, isMobile }) => {
    test.setTimeout(60_000);
    await openSubject(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await postit(page).click();
    const article = page.locator('.read-box').first();
    const box = (await article.boundingBox())!;
    await tapAt(page, isMobile, box.x + box.width * 0.2, box.y + 16);
    const input = page.getByRole('textbox', { name: '포스트잇 내용' });
    await input.fill('접힌 채 옮긴 메모');
    await input.press('Control+Enter');
    const card = page.locator('.note-card[data-note]');
    await card.getByRole('button', { name: '포스트잇 접기' }).click();
    const pin = page.getByRole('button', { name: /접힌 채 옮긴 메모/ });
    // 아이콘(보이는 종이)의 왼쪽 위 = 펼칠 때 종이의 왼쪽 위
    const spot = () => pin.evaluate((el) => {
      const icon = el.querySelector('i')!.getBoundingClientRect();
      const article = document.querySelector('.read-box')!.getBoundingClientRect();
      return { x: icon.x - article.x, y: icon.y - article.y };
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
    expect(Math.abs((await spot()).y - before.y - 48)).toBeLessThan(1.5); // 마우스 좌표는 정수라 1px 안쪽 차이
    if (!isMobile) {
      await pin.press('ArrowLeft');
      await expect.poll(async () => Math.abs((await spot()).x - before.x - 52)).toBeLessThan(1);
      await expect(pin).toBeFocused();
    }
    // 마우스를 올리거나 키보드 초점이 있으면 아이콘이 커져(scale) 자리가 달라 보인다
    if (!isMobile) { await page.mouse.move(0, 0); await pin.blur(); }
    const moved = await spot();
    await page.reload();
    await expect(pin).toBeVisible();
    const restored = await spot();
    expect(restored.x).toBeCloseTo(moved.x, 0);
    expect(restored.y).toBeCloseTo(moved.y, 0);
    if (isMobile) await pin.tap(); else await pin.press('Enter');
    await expect(input).toHaveText('접힌 채 옮긴 메모');
    // 폰처럼 좁으면 종이가 넘치는 만큼만 왼쪽으로 옮겨 펼쳐진다
    const opened = await paperSpot(card, moved.x);
    expect(opened.x).toBeCloseTo(opened.expectX, 0);
    expect(opened.y).toBeCloseTo(moved.y, 0);
  });

  test('펼친 포스트잇을 왼쪽 여백으로 옮기고 접으면 그 자리에 접히고, 옆 여백 밖으로는 나가지 않는다', async ({ page, isMobile }) => {
    test.skip(isMobile, '폰은 본문 칸에 여백이 없다');
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1400, height: 800 });
    await openSubject(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await postit(page).click();
    const article = page.locator('.read-box').first();
    const box = (await article.boundingBox())!;
    await tapAt(page, isMobile, box.x + box.width * 0.3, box.y + 16);
    const input = page.getByRole('textbox', { name: '포스트잇 내용' });
    await input.fill('여백으로 옮긴 메모');
    await input.press('Control+Enter');
    const card = page.locator('.note-card[data-note]');
    await expect(card).toHaveCount(1);
    // 본문 박스 기준 좌표 — 스크롤해도 같아야 한다
    const rel = (target: Locator, center: boolean) => target.evaluate((el, c) => {
      const r = el.getBoundingClientRect();
      const b = document.querySelector('.read-box')!.getBoundingClientRect();
      return c ? { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top } : { x: r.left - b.left, y: r.top - b.top };
    }, center);
    const drag = async (from: { x: number; y: number }, dx: number, dy: number) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
      await page.mouse.up();
    };

    // 1) 박스 왼쪽 바깥 좁은 여백으로 끌어 놓는다
    const strip = (await card.locator('.nc-strip').boundingBox())!;
    const target = box.x - 20; // 박스 왼쪽 바깥
    // 윗띠 가운데(색 점·접기 버튼이 없는 곳)를 잡는다
    const grab = { x: strip.x + strip.width / 2, y: strip.y + strip.height / 2 };
    await drag(grab, target - strip.x, 120);
    await expect.poll(async () => Math.round((await rel(card, false)).x)).toBe(-20); // 놓은 자리가 그려질 때까지
    const placed = await rel(card, false);

    // 2) 접으면 옮긴 종이의 왼쪽 위에 아이콘이 남는다
    await card.getByRole('button', { name: '포스트잇 접기' }).click();
    await expect(card).toHaveCount(0);
    const pin = page.getByRole('button', { name: /여백으로 옮긴 메모/ });
    await expect(pin).toBeVisible();
    const folded = await rel(pin.locator('i').first(), false);
    expect(Math.abs(folded.x - placed.x)).toBeLessThan(2);
    expect(Math.abs(folded.y - placed.y)).toBeLessThan(2);

    // 3) 새로고침해도, 다시 펴도 같은 자리
    await page.reload();
    await expect(pin).toBeVisible();
    const again = await rel(pin.locator('i').first(), false);
    expect(Math.abs(again.x - folded.x)).toBeLessThan(2);
    expect(Math.abs(again.y - folded.y)).toBeLessThan(2);
    await pin.click();
    await expect(card).toHaveCount(1);
    const reopened = await rel(card, false);
    expect(Math.abs(reopened.x - placed.x)).toBeLessThan(2);
    expect(Math.abs(reopened.y - placed.y)).toBeLessThan(2);

    // 4) 화면 오른쪽 끝 너머로 끌어도 좁은 옆 여백 안에 멈춘다 (넓은 여백까지 가지 않는다)
    const strip2 = (await card.locator('.nc-strip').boundingBox())!;
    await drag({ x: strip2.x + strip2.width / 2, y: strip2.y + strip2.height / 2 }, 2000, 0);
    const edge = (await card.boundingBox())!;
    const inner = (await noteEdges(page)).right;
    expect(Math.abs(edge.x + edge.width - (inner - ROOM))).toBeLessThan(1.5);
  });

  /**
   * 사용자 규칙(2026-11-30) 그대로: 포스트잇 버튼을 켜고 개념 칸 어디든 누르면 그 자리에서 바로 펼쳐 쓴다.
   * 아이콘·종이는 칸 가장자리에서 늘 16px 떨어지고, 펼친 종이를 끌어 놓은 왼쪽 위에 접힌다. 여러 장을 같이 펼치고, 스크롤하면 글과 같이 움직인다.
   */
  for (const scale of [0.9, 1.3]) {
    // 글자 크기(설정)는 본문에 CSS zoom으로 걸린다 — 배율이 달라도 누른 점 · 양쪽 끝 16px · 접은 자리가 그대로여야 한다 (사용자 2026-11-30: 끝까지 못 감)
    test(`글자 크기 ${scale}에서도 누른 점에 붙고, 양쪽 끝까지 끌면 16px에서 멈추고, 접으면 그 자리`, async ({ page, isMobile }) => {
      test.setTimeout(60_000);
      await page.addInitScript((v) => localStorage.setItem('wingwing:text-scale', String(v)), scale);
      await openSubject(page);
        await page.emulateMedia({ reducedMotion: 'reduce' });
      await postit(page).click();
      const edges = () => noteEdges(page);
      const firstUnit = page.locator('.read-box').first();
      const box = (await firstUnit.boundingBox())!;
      const at = { x: Math.round(box.x + box.width * 0.3), y: Math.round(box.y + 40) };
      await tapAt(page, isMobile, at.x, at.y);
      const input = page.locator('.note-card[data-ui="draft"]').getByRole('textbox');
      await expect(input).toBeFocused();
      const draft = (await page.locator('.note-card[data-ui="draft"]').boundingBox())!;
      // 왼쪽 위 = 누른 점. 종이가 오른쪽 끝을 넘치면(폰 · 큰 글자) 넘치는 만큼만 왼쪽으로
      const room = await edges();
      expect(Math.abs(draft.x - Math.min(at.x, room.right - ROOM - draft.width))).toBeLessThan(1.5);
      // 종이를 다 보여 주려고 개념 칸이 스크롤되어도 본문과의 위치는 같다.
      const after = (await firstUnit.boundingBox())!;
      expect(Math.abs((draft.y - after.y) - (at.y - box.y))).toBeLessThan(1.5);
      await input.fill(`배율 ${scale}`);
      await input.press('Control+Enter');
      const card = page.locator('.note-card[data-note]');
      await expect(card).toHaveCount(1);

      const dragTo = async (tx: number) => {
        // 윗띠의 빈 곳: 마지막 색 점과 − 접기 버튼 사이 (폰·큰 글자는 버튼이 커서 고정 거리로 잡으면 버튼을 누른다).
        // 폰은 아래 도구 자리만큼 본문 칸이 짧아(2026-12-13) 저장 뒤 종이를 보여 주려고 칸이 스크롤될 수 있다 — 화면에 들어오고, 그 점에 윗띠가 맨 위로 잡힐 때 잡는다
        const strip = card.locator('.nc-strip');
        await strip.scrollIntoViewIfNeeded();
        const spot = () => strip.evaluate((el) => {
          const dots = el.querySelector('.nc-colors')!.getBoundingClientRect();
          const fold = el.querySelector('.nc-fold')!.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          const p = { x: (dots.right + fold.left) / 2, y: r.top + r.height / 2 };
          const hit = document.elementFromPoint(p.x, p.y);
          return { ...p, on: hit && el.contains(hit) && !hit.closest('button') ? 'strip' : hit ? `${hit.tagName.toLowerCase()}.${String(hit.className)}` : 'none' };
        });
        let grab = await spot();
        await expect.poll(async () => (grab = await spot()).on, { message: '포스트잇 윗띠를 손으로 잡을 수 있어야 한다' }).toBe('strip');
        if (isMobile) {
          const touch = await page.context().newCDPSession(page);
          await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: grab.x, y: grab.y }] });
          for (let i = 1; i <= 8; i++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: grab.x + (tx - grab.x) * i / 8, y: grab.y }] });
          await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await touch.detach();
        } else {
          await page.mouse.move(grab.x, grab.y);
          await page.mouse.down();
          await page.mouse.move(tx, grab.y, { steps: 8 });
          await page.mouse.up();
        }
      };
      const e = await edges();
      await dragTo(e.left - 300);
      await expect.poll(async () => Math.round((await card.boundingBox())!.x - e.left)).toBe(ROOM);
      await dragTo(e.right + 300);
      await expect.poll(async () => { const c = (await card.boundingBox())!; return Math.round(e.right - (c.x + c.width)); }).toBe(ROOM);
      const placed = (await card.boundingBox())!;
      await card.getByRole('button', { name: '포스트잇 접기' }).click();
      const icon = page.getByRole('button', { name: new RegExp(`배율 ${scale}`) }).locator('i').first();
      await expect(icon).toBeVisible();
      if (!isMobile) await page.mouse.move(0, 0);
      const folded = (await icon.boundingBox())!;
      expect(Math.abs(folded.x - placed.x)).toBeLessThan(1.5);
      expect(Math.abs(folded.y - placed.y)).toBeLessThan(1.5);
    });
  }

  test('포스트잇 여유 규칙: 어디든 붙이고, 끌어 놓은 자리에 접히고, 가장자리에서 늘 16px · 스크롤하면 같이 움직인다', async ({ page, isMobile }) => {
    test.setTimeout(90_000);
    await openSubject(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const tool = postit(page);
    await tool.click();
    const pane = page.locator('main.col-2');
    // 새로 쓰는 칸 (저장된 포스트잇도 펼치면 입력칸이라 새 칸만 고른다)
    const input = page.locator('.note-card[data-ui="draft"]').getByRole('textbox', { name: '포스트잇 내용' });
    const notes = page.locator('.note-card[data-note]');
    const view = () => noteEdges(page);
    const scrollTo = (top: number) => pane.evaluate(async (el, to) => {
      const { allowScroll } = await import('/src/features/subject/notes/scrollKeeper.ts');
      allowScroll();
      el.scrollTop = to;
    }, top);
    const write = async (x: number, y: number, memo: string) => {
      await tapAt(page, isMobile, x, y);
      await expect(input).toBeFocused();
      await input.fill(memo);
      await input.press('Control+Enter');
      const card = notes.filter({ hasText: memo });
      await expect(card).toHaveCount(1);
      return card;
    };
    /**
     * 그 점에 버튼(단원 도구 줄 ✏️ 등)이 있으면 포스트잇이 안 붙는 게 맞다 — 빈 자리가 나올 때까지 조금씩 위로 올린다.
     * 고정 좌표만 쓰면 글꼴 · 줄 높이가 바뀔 때 버튼이 그 자리에 와서 깨진다 (2026-12-11 Pretendard로 바꾸며 실제로 깨졌다)
     */
    const freeY = (x: number, y: number) => page.evaluate(({ x, y }) => {
      const busy = (at: number) => !!document.elementFromPoint(x, at)?.closest('button, a, input, textarea, .unit-rail, .note-layer > *, .float-corner > *');
      let at = y;
      for (let i = 0; i < 20 && busy(at); i++) at -= 12;
      return at;
    }, { x, y });
    /** 좌우 여유 16px 이상 */
    const roomy = async (target: Locator) => {
      const v = await view();
      const r = (await target.boundingBox())!;
      expect(r.x - v.left).toBeGreaterThanOrEqual(ROOM - 1);
      expect(v.right - (r.x + r.width)).toBeGreaterThanOrEqual(ROOM - 1);
      return r;
    };

    // 1) 단원 상자 밖(칸 왼쪽 여백)에도 붙는다. 바로 입력창이 펼쳐지고, 왼쪽 위 = 누른 점
    let v = await view();
    const box = (await page.locator('.read-box').first().boundingBox())!;
    const marginX = isMobile ? v.left + 20 : v.left + 22;
    const first = await write(marginX, box.y + 30, '여백 메모');
    const r1 = await roomy(first);
    if (!isMobile) {
      expect(marginX).toBeLessThan(box.x);
      expect(r1.x).toBeCloseTo(Math.max(marginX, v.left + ROOM), 0);
      expect(r1.y).toBeCloseTo(box.y + 30, 0);
    }

    // 2) 오른쪽 아래 구석을 누르면: 종이는 오른쪽 여유 안으로 밀리고, 화면 아래로 잘리지 않게 개념 칸을 내려 보여 준다
    v = await view();
    const cornerX = v.right - 24;
    const cornerY = isMobile ? await page.locator('.subject-grid').evaluate((grid, { x, bottom }) => {
      const tools = Array.from(grid.querySelectorAll('.float-corner > *'), (el) => el.getBoundingClientRect());
      const lowestOpenPoint = tools.filter((rect) => rect.width && rect.height && rect.left < x && x < rect.right)
        .reduce((y, rect) => Math.min(y, rect.top), bottom);
      return lowestOpenPoint - 12;
    }, { x: cornerX, bottom: v.bottom }) : await freeY(cornerX, v.bottom - 90);
    const second = await write(cornerX, cornerY, '구석 메모');
    // 오른쪽도 왼쪽과 똑같이 딱 16px (안 보이는 스크롤바 자리만큼 더 띄우지 않는다)
    const r2 = await roomy(second);
    expect(v.right - (r2.x + r2.width)).toBeCloseTo(ROOM, 0);
    // 떠 있는 버튼(🎧·📒 · 폰 펜툴 막대)에도 깔리지 않는다
    const under = await second.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [...document.querySelectorAll('.float-corner > *')].filter((f) => {
        const q = f.getBoundingClientRect();
        return q.height > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom + 8 && q.bottom > r.top;
      }).map((f) => `${f.className} ${JSON.stringify(f.getBoundingClientRect())} card ${JSON.stringify(r)}`);
    });
    expect(under).toEqual([]);
    // 두 장을 같이 펼쳐 둘 수 있다
    await expect(notes).toHaveCount(2);

    // 3) 펼친 종이를 왼쪽 위 구석 너머로 끌면 여유 16px에서 멈추고, 접으면 아이콘이 그 왼쪽 위에
    await scrollTo(0);
    const strip = (await first.locator('.nc-strip').boundingBox())!;
    // 윗띠의 빈 곳(색 점과 − 접기 버튼 사이)을 잡는다 — 폰은 색 점이 커서 가운데가 버튼이다
    const grab = { x: strip.x + strip.width - 56, y: strip.y + strip.height / 2 };
    if (isMobile) {
      const touch = await page.context().newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [grab] });
      for (let i = 1; i <= 6; i++) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: grab.x + (1 - grab.x) * i / 6, y: grab.y + (1 - grab.y) * i / 6 }] });
      }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touch.detach();
    } else {
      await page.mouse.move(grab.x, grab.y);
      await page.mouse.down();
      await page.mouse.move(1, 1, { steps: 6 });
      await page.mouse.up();
    }
    v = await view();
    await expect.poll(async () => Math.round((await first.boundingBox())!.x - v.left)).toBe(ROOM);
    const dropped = (await first.boundingBox())!;
    expect(dropped.y - v.top).toBeCloseTo(ROOM, 0);
    await first.getByRole('button', { name: '포스트잇 접기' }).click();
    const icon = page.getByRole('button', { name: /여백 메모/ }).locator('i').first();
    await expect(icon).toBeVisible();
    const folded = (await icon.boundingBox())!;
    expect(folded.x).toBeCloseTo(dropped.x, 0);
    expect(folded.y).toBeCloseTo(dropped.y, 0);
    // 새로고침해도 그 자리 (서버에 둔 자리)
    await page.reload();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(icon).toBeVisible();
    await scrollTo(0);
    const kept = (await icon.boundingBox())!;
    expect(kept.x).toBeCloseTo(folded.x, 0);
    expect(kept.y).toBeCloseTo(folded.y, 0);

    // 4) 스크롤하면 글과 같이 움직인다 (화면에 붙어 있지 않다)
    await scrollTo(0);
    await scrollTo(120);
    await expect.poll(async () => Math.round(kept.y - (await icon.boundingBox())!.y)).toBe(120);

    // 5) 아무것도 안 쓰고 버튼을 끄면 빈 포스트잇은 남지 않는다
    v = await view();
    await tool.click();
    const midX = v.left + (v.right - v.left) / 2;
    await tapAt(page, isMobile, midX, await freeY(midX, v.top + 200));
    await expect(input).toBeFocused();
    // 폰은 쓰는 동안(키보드) 막대와 펜 말풍선이 숨는다 (2026-12-01) — 키보드를 내린 뒤 버튼을 끈다
    if (isMobile) {
      await input.blur();
      await expect(tool).toBeVisible();
    }
    await tool.click();
    await expect(page.locator('.note-card[data-ui="draft"]')).toHaveCount(0);
    await expect(page.locator('.note-card[data-note], .note-pin')).toHaveCount(2);
  });


  // 양옆 보기에서도 접힌 것 · 펼친 것 다 옮겨지고, 놓은 자리는 한 화면과 같다 (사용자 2026-12-03 — 예전엔 양옆에서 끌기를 막아 고장처럼 보였다)
  test('개념 · 문제집을 함께 켜도 포스트잇이 옮겨지고, 끄면 같은 문단 옆에 있다', async ({ page, isMobile }) => {
    test.skip(isMobile, 'PC 양옆 보기');
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openSubject(page);
    await postit(page).click();
    const box = (await page.locator('.read-box').first().boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.3, box.y + 16);
    const input = page.locator('.note-card[data-ui="draft"]').getByRole('textbox');
    await input.fill('양옆 메모');
    await input.press('Control+Enter');
    const card = page.locator('.note-card[data-note]');
    await expect(card).toHaveCount(1);
    await postit(page).click(); // 포스트잇 붙이기 끄기
    await openWorkbook(page);
    await expect(page.locator('.subject-grid.dual')).toBeVisible();
    const drag = async (from: { x: number; y: number }, dx: number, dy: number) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
      await page.mouse.up();
      await page.mouse.move(0, 0);
    };
    const still = async (target: Locator) => { let last = (await target.boundingBox())!; await expect.poll(async () => { const now = (await target.boundingBox())!; const same = now.x === last.x && now.y === last.y; last = now; return same; }, { intervals: [400] }).toBe(true); return last; };
    // 펼친 종이: 색 버튼을 잡고 끌어도 옮겨지고, 색은 안 바뀐다
    const before = await still(card);
    const dot = (await card.getByRole('button', { name: '파랑 포스트잇' }).boundingBox())!;
    const color = await card.getAttribute('class');
    await drag({ x: dot.x + dot.width / 2, y: dot.y + dot.height / 2 }, -30, 40);
    await expect.poll(async () => Math.round((await card.boundingBox())!.x - before.x)).toBe(-30);
    expect(Math.round((await card.boundingBox())!.y - before.y)).toBe(40);
    expect(await card.getAttribute('class')).toBe(color);
    // 짧게 누르면 그대로 색이 바뀐다
    await card.getByRole('button', { name: '파랑 포스트잇' }).click();
    await expect(card).toHaveClass(/paper-blue/);
    // 접힌 아이콘도
    await card.getByRole('button', { name: '포스트잇 접기' }).click();
    const icon = page.getByRole('button', { name: /양옆 메모/ }).locator('i').first();
    const a = (await icon.boundingBox())!;
    await drag({ x: a.x + 8, y: a.y + 8 }, 24, 30);
    await expect.poll(async () => Math.round((await icon.boundingBox())!.x - a.x)).toBe(24);
    const rel = () => icon.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const b = document.querySelector('.read-box')!.getBoundingClientRect();
      return (r.left - b.left) / b.width;
    });
    const dual = await rel();
    // 문제집을 끄면(한 화면) 같은 비율 자리
    await viewToggle(page).click();
    await expect(page.locator('.subject-grid.dual')).toHaveCount(0);
    await expect.poll(async () => Math.abs((await rel()) - dual)).toBeLessThan(0.01);
  });

  // 폰은 윗띠 절반 넘게가 버튼 — 버튼을 잡고 끌어도 옮겨지고, 그 버튼은 눌리지 않는다 (사용자 2026-12-03)
  test('폰: 윗띠의 색 · 접기 버튼을 잡고 끌면 눌리지 않고 포스트잇이 옮겨진다', async ({ page, isMobile }) => {
    test.skip(!isMobile, '폰 손가락');
    test.setTimeout(60_000);
    await openSubject(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await postit(page).click();
    const box = (await page.locator('.read-box').first().boundingBox())!;
    await page.touchscreen.tap(box.x + 60, box.y + 20);
    const input = page.locator('.note-card[data-ui="draft"]').getByRole('textbox');
    await input.fill('폰 메모');
    await input.press('Control+Enter');
    const card = page.locator('.note-card[data-note]');
    await expect(card).toHaveCount(1);
    await page.waitForTimeout(800); // 다 쓴 뒤 막대가 올라오며 한 번 스크롤한다
    const color = await card.getAttribute('class');
    for (const name of ['파랑 포스트잇', '포스트잇 접기']) {
      const before = (await card.boundingBox())!;
      const b = (await card.getByRole('button', { name }).boundingBox())!;
      const at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      const touch = await page.context().newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
      for (let i = 1; i <= 6; i++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y + i * 10 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touch.detach();
      await expect.poll(async () => Math.round((await card.boundingBox())!.y - before.y)).toBe(60);
      expect(await card.getAttribute('class')).toBe(color);
    }
  });
});
