/** 집중모드 스텝 진행(치탁) — 전용 데이터가 있는 생명과학으로 (vite --mode bio) */
import { expect, test, type Page } from '@playwright/test';

const BIO = `http://127.0.0.1:${Number(process.env.PW_PORT ?? 5173) + 1}/`;

async function openFocus(page: Page) {
  test.slow();
  await page.addInitScript(() => {
    localStorage.setItem('wingwing:home-tour-v1', '1');
    localStorage.setItem('wingwing:tour-v1', '1');
  });
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (tour) => {
    await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
  });
  await page.goto(BIO);
  await page.getByRole('button', { name: '학습 시작' }).first().click({ timeout: 30_000 });
  await page.getByRole('button', { name: '집중모드', exact: true }).click();
  const focus = page.getByRole('region', { name: '집중모드', exact: true });
  await expect(focus).toBeVisible({ timeout: 30_000 });
  return { focus, dock: focus.getByRole('region', { name: '치탁 안내' }), active: focus.locator('.fm-card.is-active'), current: focus.locator('[aria-current="step"]') };
}

test('다음 →을 누르면 ① → ② → ③ → 함정 → 다음 노드 ①, 버튼은 제자리', async ({ page }) => {
  const { dock, active, current, focus } = await openFocus(page);
  const next = dock.getByRole('button', { name: '다음' }), prev = dock.getByRole('button', { name: '이전' });
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute('data-step', '0');
  await expect(prev).toBeDisabled();
  const title = await active.locator('h3').textContent();
  const spot = await next.boundingBox();
  for (const step of ['1', '2', '3']) {
    await next.click();
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute('data-step', step);
    await expect(current).toBeInViewport();
    expect(await next.boundingBox()).toEqual(spot);
  }
  await expect(dock.locator('.fm-dock-bridge')).toBeVisible();
  await next.click();
  await expect(active.locator('h3')).not.toHaveText(title!);
  await expect(current).toHaveAttribute('data-step', '0');
  await expect(current).toBeInViewport();
  await expect(focus.locator('.fm-card.is-active')).toHaveCount(1);
  expect(await next.boundingBox()).toEqual(spot);
  await prev.click();
  await expect(active.locator('h3')).toHaveText(title!);
  await expect(current).toHaveAttribute('data-step', '3');
});

test('방향키 · 스페이스로 오가고, 칸을 누르면 바로 그 스텝. 나머지는 흐리다', async ({ page }) => {
  const { active, current } = await openFocus(page);
  await expect(current).toHaveAttribute('data-step', '0');
  await page.keyboard.press('ArrowRight');
  await expect(current).toHaveAttribute('data-step', '1');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Space');
  await expect(current).toHaveAttribute('data-step', '2');
  await page.keyboard.press('ArrowLeft');
  await expect(current).toHaveAttribute('data-step', '1');
  await active.locator('[data-step="0"]').click();
  await expect(current).toHaveAttribute('data-step', '0');
  await active.locator('[data-step="2"] > button').click();
  await expect(current).toHaveAttribute('data-step', '2');
  await expect(current).toHaveCSS('opacity', '1');
  await expect(active.locator('[data-step="0"]')).toHaveCSS('opacity', '0.45');
});

test('가리기를 켜면 치탁 설명도 가려지고, 문제 드로어가 열려 있으면 글쇠로 넘어가지 않는다', async ({ page }) => {
  const { focus, dock, active, current } = await openFocus(page);
  await focus.getByRole('button', { name: '가리기', exact: true }).click();
  await expect(dock.locator('.fm-answer').first()).toHaveCSS('visibility', 'hidden');
  await active.locator('.fm-quiz').click();
  await expect(page.getByRole('dialog', { name: '문제 풀기' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(current).toHaveAttribute('data-step', '0');
});

test('작은 폰에서도 마인드맵 · 대사 · 버튼이 서로 겹치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const { focus, dock } = await openFocus(page);
  for (let i = 0; i < 8; i++) {
    const [map, box, talk, nav] = await Promise.all([focus.locator('.fm-canvas'), dock, dock.locator('.fm-dock-talk'), dock.locator('.fm-dock-nav')].map((l) => l.boundingBox()));
    expect(map!.y + map!.height).toBeLessThanOrEqual(box!.y + 1);
    expect(talk!.y + talk!.height).toBeLessThanOrEqual(nav!.y + 1);
    expect(map!.height).toBeGreaterThan(160);
    await dock.getByRole('button', { name: '다음' }).click();
  }
});
