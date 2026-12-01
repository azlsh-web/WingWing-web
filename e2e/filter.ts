/** 📒 문제집 필터 패널(PC 왼쪽 줄 · 폰 오른쪽 아래 필터 버튼 → 문제집 → 유형 → 상태) 손놀림 — 여러 spec이 같이 쓴다 */
import { expect, type Locator, type Page } from '@playwright/test';

export const filterPanel = (page: Page) => page.getByRole('region', { name: '문제집 필터', exact: true });
const STEPS = ['문제집', '문제 유형', '풀이 상태'] as const;

/** 버튼 줄에서 want에 맞는 것만 켠다 ([모두]는 빼고) */
export async function pressOnly(group: Locator, want: RegExp[]) {
  const buttons = group.locator('button[aria-pressed]:not(.wbf-all)');
  const names = (await buttons.allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim());
  for (let i = 0; i < names.length; i++) {
    const on = await buttons.nth(i).getAttribute('aria-pressed') === 'true';
    if (want.some((w) => w.test(names[i]!)) !== on) await buttons.nth(i).click();
  }
}

export async function openFilter(page: Page) {
  if (!await filterPanel(page).isVisible()) await page.locator('.rail-filter').click();
  await expect(filterPanel(page)).toBeVisible();
  return filterPanel(page);
}

/** 그 단계를 펼쳐 버튼 줄을 돌려준다 */
export async function filterStep(page: Page, step: 0 | 1 | 2) {
  const panel = await openFilter(page);
  const group = panel.getByRole('group', { name: STEPS[step], exact: true });
  if (!await group.isVisible()) await panel.locator('.wbf-head').nth(step).click();
  await expect(group).toBeVisible();
  return group;
}

/** 세 단계를 고르고 [N문제 풀기]로 닫는다. 안 준 단계는 [모두] */
export async function setFilter(page: Page, pick: { books?: RegExp[]; formats?: RegExp[]; results?: RegExp[] } = {}) {
  const wants = [pick.books, pick.formats, pick.results];
  for (const step of [0, 1, 2] as const) {
    const group = await filterStep(page, step);
    const want = wants[step];
    if (want) await pressOnly(group, want);
    else {
      const all = group.locator('.wbf-all');
      if (await all.getAttribute('aria-pressed') !== 'true') await all.click();
    }
  }
  const go = filterPanel(page).getByRole('button', { name: /문제 풀기$/ });
  if (await go.isEnabled()) await go.click();
  else await page.keyboard.press('Escape');
  await expect(filterPanel(page)).toHaveCount(0);
}

/** 처음 문제집을 열어 필터가 저절로 떴으면 모두 골라 닫는다 (목록 전체가 보이게) */
export async function pickAllIfAsked(page: Page) {
  if (await filterPanel(page).waitFor({ timeout: 1500 }).then(() => true, () => false)) await setFilter(page);
}
