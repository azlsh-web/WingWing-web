import { expect, test, type Page } from '@playwright/test';

/**
 * 사용자 행동 하나를 처음부터 끝까지 따라간다 (재설계 화면, 2026-11-27):
 * 홈 → 과목 → ☰ 목차로 옮겨 가기 → OX → 문제 고르기(① 범위 → ② 문제집 → ③ 도전 → 펫쌤 "도전!" 팝업) → 풀이 → 새로고침 뒤에도 기록 유지.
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

async function openSubject(page: Page) {
  await ignoreTours(page);
  await page.goto('/');
  await page.getByRole('button', { name: '학습 시작' }).first().click();
  await expect(page.locator('.read-box').first()).toBeVisible();
}

/** PC는 왼쪽 버튼 줄, 폰은 아래 막대 — 이름은 같다 */
const rail = (page: Page) => page.getByRole('navigation', { name: '학습 도구' });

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

test('☰ 목차에서 단원을 누르면 그 자리로 옮겨 가고 목차가 닫힌다', async ({ page }) => {
  await openSubject(page);
  await rail(page).getByRole('button', { name: '목차' }).click();
  await page.getByRole('button', { name: '2.2.3 원격 저장소: push와 pull', exact: true }).first().click();
  await expect(page.getByText('pull = fetch + merge')).toBeInViewport();
  await expect(page.locator('.toc-open')).toHaveCount(0);
});

/** OX → ① 범위(과목 전체) → ② 공식 → ③ 도전 줄까지. 범위는 지난 값이 기억되니 이미 전체면 그대로 */
async function openOxBuckets(page: Page) {
  await rail(page).getByRole('button', { name: /^OX 문제/ }).click();
  const pick = page.getByRole('region', { name: 'OX 문제 고르기' });
  const all = pick.getByRole('button', { name: '모두 선택' });
  if (await all.isEnabled()) await all.click();
  await pick.getByRole('button', { name: '다음 · 문제 6개' }).click();
  await pick.getByRole('button', { name: /^공식/ }).click();
  return pick;
}
/** 펫쌤 "도전!" 팝업에서 [시작] */
async function startFromPopup(page: Page) {
  await page.getByRole('dialog', { name: '도전!' }).getByRole('button', { name: '시작', exact: true }).click();
}

test('OX 안 푼 문제를 풀면 새로고침 뒤에도 안 푼 문제가 0으로 남는다', async ({ page }) => {
  await openSubject(page);

  // 샘플 데이터에는 안 푼 OX가 1개 있다(목록 맨 끝). ③ 도전에서 [안 푼]을 골라 시작한다
  const pick = await openOxBuckets(page);
  await pick.getByRole('button', { name: /^안 푼\s*1$/ }).click();
  await startFromPopup(page);

  // '안 푼'도 전체 묶음에서 첫 안 푼 문제로 시작한다 — 6개 중 6번째. O를 고르는 순간 채점된다
  await expect(page.locator('.solve-count')).toHaveText('6 / 6');
  await page.getByRole('button', { name: 'O', exact: true }).click();
  // 기록은 IndexedDB에 비동기로 쓰인다. 느린 CI에서 쓰기 전에 새로고침하면 사라지므로 잠깐 기다린다
  await page.waitForTimeout(1500);

  // 새로고침해도 풀이 기록은 브라우저 저장소에 남아 있다 (홈으로 돌아오거나 과목이 그대로 열린다)
  await page.reload();
  const start = page.getByRole('button', { name: '학습 시작' }).first();
  const ox = rail(page).getByRole('button', { name: /^OX 문제/ });
  await expect(start.or(ox)).toBeVisible();
  if (await start.isVisible()) await start.click();
  const again = await openOxBuckets(page);
  await expect(again.getByRole('button', { name: /^안 푼\s*0$/ })).toBeDisabled();
});

test('풀이에서 O를 누르면 바로 채점되어 다음 문제로 넘어가고, 나가기는 묻지 않는다', async ({ page }) => {
  await openSubject(page);
  const pick = await openOxBuckets(page);
  await pick.getByRole('button', { name: /^모두\s*6$/ }).click();
  await startFromPopup(page);
  await expect(page.locator('.solve-count')).toHaveText('1 / 6');
  await page.getByRole('button', { name: 'O', exact: true }).click();
  await page.getByRole('button', { name: '다음 ›' }).click();
  await expect(page.locator('.solve-count')).toHaveText('2 / 6');
  // 나가기 = 팝업 없이 바로 개념으로 (풀던 자리는 ▶ 이어 풀기로 남는다)
  await page.getByRole('button', { name: '나가기', exact: true }).click();
  await expect(page.locator('.solve')).toHaveCount(0);
  await rail(page).getByRole('button', { name: /^OX 문제/ }).click();
  await expect(page.getByRole('button', { name: /^이어 풀기/ })).toBeVisible();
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

test('컨닝 10초 동안 개념은 읽기만 — 펜툴 · 포스트잇 대신 빛 펜(잠깐 빛나다 사라짐), 컨닝이 끝나면 펜툴이 평소대로', async ({ page, isMobile }) => {
  await openSubject(page);
  const pick = await openOxBuckets(page);
  await pick.getByRole('button', { name: /^모두\s*6$/ }).click();
  // 클로즈북으로 시작 (오픈북엔 컨닝이 없다)
  const pop = page.getByRole('dialog', { name: '도전!' });
  const book = pop.getByRole('switch', { name: /^풀이 방식/ });
  if ((await book.getAttribute('aria-checked')) === 'true') await book.click();
  await pop.getByRole('button', { name: '시작', exact: true }).click();
  await expect(page.locator('.solve-count')).toHaveText('1 / 6');

  const concept = page.locator('main.col-2');
  const pet = page.getByRole('button', { name: /: 컨닝 \(남은/ });
  await pet.click();
  // 읽기 전용: 펜툴 · 포스트잇 · ✏️🕘 없이 읽기만, 테마 놀이 대신 빛 펜
  await expect(concept.locator('.read.read-only')).toHaveCount(1);
  await expect(concept.locator('.unit-rail, .unit-note, .note-layer')).toHaveCount(0);
  await expect(concept).toHaveAttribute('data-no-theme-play', '');
  await expect(page.locator('.light-pen canvas')).toHaveCount(1);
  expect(await litPixels(page)).toBe(0);

  const box = (await concept.boundingBox())!;
  const y = box.y + box.height * 0.5;
  const path = Array.from({ length: 16 }, (_, i) => [box.x + box.width * (0.15 + i * 0.04), y + Math.sin(i / 3) * 16] as const);
  const scrollTop = () => concept.evaluate((el) => el.scrollTop);
  if (!isMobile) {
    // PC: 누른 채 끌면 빛 펜 (글자는 골라지지 않는다)
    await page.mouse.move(...path[0]!);
    await page.mouse.down();
    for (const p of path.slice(1)) await page.mouse.move(...p);
    expect(await litPixels(page)).toBeGreaterThan(100);
    await page.mouse.up();
    expect(await page.evaluate(() => getSelection()?.toString() ?? '')).toBe('');
  } else {
    // 폰: 바로 끌면 스크롤(빛 없음), 0.18초 멈췄다 끌면 빛 펜(스크롤 안 됨) — 실제 터치 이벤트로
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: (readonly [number, number])[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, py]) => ({ x, y: py })) });
    const before = await scrollTop();
    await touch('touchStart', [[box.x + box.width / 2, y + 60]]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [[box.x + box.width / 2, y + 60 - i * 14]]);
    await touch('touchEnd', []);
    await expect.poll(scrollTop).not.toBe(before);
    expect(await litPixels(page)).toBe(0);
    const still = await scrollTop();
    await touch('touchStart', [path[0]!]);
    await page.waitForTimeout(260);
    for (const p of path.slice(1)) await touch('touchMove', [p]);
    expect(await litPixels(page)).toBeGreaterThan(100);
    await touch('touchEnd', []);
    expect(await scrollTop()).toBe(still);
  }
  // 저장하지 않고 1~2초 뒤 사라진다
  await expect.poll(() => litPixels(page), { timeout: 4000 }).toBe(0);

  // 컨닝을 끝내면(펫쌤 다시) 읽기 전용이 풀린다 — 10초가 이미 지났으면 저절로 끝나 있다
  if (await page.locator('.solve.is-peeking').count()) await pet.click();
  await expect(page.locator('.light-pen')).toHaveCount(0);
  await expect(concept.locator('.read.read-only')).toHaveCount(0);
  await expect(concept).not.toHaveAttribute('data-no-theme-play');
  // 채점 뒤 다시 보이는 개념에서는 펜툴이 평소대로 (PC: 글자를 끌어 고르면 도구줄)
  await page.getByRole('button', { name: 'O', exact: true }).click();
  await expect(concept.locator('.unit-rail').first()).toBeAttached();
  if (!isMobile) {
    const item = (await concept.locator('.quiz-peek-item').first().boundingBox())!;
    await page.mouse.move(item.x + 8, item.y + 12);
    await page.mouse.down();
    await page.mouse.move(item.x + 140, item.y + 12, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByRole('toolbar', { name: '펜툴' })).toBeVisible();
  }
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
    if (isMobile) await expect(rail(page).getByRole('button', { name: '목차' })).toBeHidden();
    await page.getByRole('button', { name: '듣기 중지' }).click();
    await expect(page.getByRole('button', { name: '듣기', exact: true })).toBeVisible();
    await expect(rail(page).getByRole('button', { name: '목차' })).toBeVisible();
  });

  test('듣는 중에 문제 고르기를 열면 멈추고, 문제 고르기 동안 🎧는 없다', async ({ page, isMobile }) => {
    test.skip(isMobile, '폰은 듣는 동안 막대가 조작이라 OX를 누를 수 없다');
    await openSubject(page);
    await page.getByRole('button', { name: '듣기', exact: true }).click();
    await expect(page.getByRole('button', { name: '듣기 중지' })).toBeVisible();
    await rail(page).getByRole('button', { name: /^OX 문제/ }).click();
    await expect(page.getByRole('button', { name: '듣기 중지' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '듣기', exact: true })).toBeHidden();
  });
});

test('펫쌤이 꺼져 있으면 🎧가 없다', async ({ page }) => {
  await openSubject(page);
  await expect(page.getByRole('button', { name: '듣기', exact: true })).toHaveCount(0);
});

test('📒 범위를 골라 시작하면 X 목록, 거르기를 바꿔 ▶ 다 풀기, 나가면 목록', async ({ page }) => {
  await openSubject(page);
  await rail(page).getByRole('button', { name: '오답노트', exact: true }).click();
  const panel = page.getByRole('region', { name: '오답노트 범위 고르기' });
  const all = panel.getByRole('button', { name: '모두 선택' });
  if (await all.isEnabled()) await all.click();
  await panel.getByRole('button', { name: /^시작 · 문제/ }).click();

  // 처음 거르기는 X
  const list = page.getByRole('region', { name: '오답노트', exact: true });
  await expect(list.getByRole('radio', { name: /^X / })).toHaveAttribute('aria-checked', 'true');
  await list.getByRole('radio', { name: /^모두 / }).click();
  await expect(list.getByRole('radio', { name: /^모두 / })).toHaveAttribute('aria-checked', 'true');
  const rows = await list.locator('.wb-row').count();

  // ▶ 다 풀기 = 걸러진 문제 전부를 목록 순서대로
  await list.getByRole('button', { name: /다 풀기/ }).click();
  await expect(page.locator('.solve-count')).toHaveText(`1 / ${rows}`);
  // × = 목록으로 (거르기 그대로)
  await page.getByRole('button', { name: '나가기', exact: true }).click();
  await expect(list.getByRole('radio', { name: /^모두 / })).toHaveAttribute('aria-checked', 'true');

  // 문제 하나를 누르면 그것만
  await list.locator('.wb-row').first().click();
  await expect(page.locator('.solve-count')).toHaveText('1 / 1');
});

test('빈칸 = 셀로판지 판: 판 아래 핵심어만 안 보이고, 스크롤은 개념만 · 꾹 끌면 판만, 판 밖 펜툴은 그대로, ×로 나간다', async ({ page, isMobile }) => {
  await openSubject(page);
  // 새 기능 소식 안내는 들어오고 2초쯤 뒤에 뜬다 — 판을 끌고 스크롤 자리를 재는 도중에 뜨면 화면을 가리고 제 대상으로 스크롤을 옮기니, 먼저 떠서 닫히게 둔다
  await expect.poll(() => page.getByRole('dialog', { name: '사용법 안내' }).count(), { timeout: 5000 }).toBeGreaterThan(0).catch(() => {});
  // 빈칸 → 판(범위 · 판 색) → 시작
  await rail(page).getByRole('button', { name: '빈칸', exact: true }).click();
  const pick = page.getByRole('region', { name: '빈칸 고르기' });
  await pick.getByRole('button', { name: /파랑/ }).click();
  await expect(pick.getByRole('button', { name: /파랑/ })).toHaveAttribute('aria-pressed', 'true');
  await pick.getByRole('button', { name: '시작', exact: true }).click();

  const concept = page.locator('main.col-2');
  const panel = page.locator('.cello-panel');
  await expect(panel).toBeVisible();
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

  // 판 밖은 그대로: PC는 글자를 끌어 고르면 펜툴 도구줄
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
