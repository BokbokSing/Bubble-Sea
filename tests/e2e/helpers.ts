import type { Locator, Page } from '@playwright/test';

/** A moving target never satisfies Playwright's stationary-element check. */
export async function clickFloatingBubble(page: Page, target: Locator = page.getByTestId('bubble').first()) {
  await target.waitFor({ state: 'visible' });
  const box = await target.boundingBox();
  if (!box) throw new Error('Floating bubble has no visible bounds');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
