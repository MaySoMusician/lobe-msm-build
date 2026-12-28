import { expect, type Page, test } from '@playwright/test';

import { readInboxAgencyConfig, writeInboxAgencyConfig } from '../../support/db.js';
import { gotoInbox } from '../../support/ui.js';

// MSM: an agent with no execution target runs with no execution environment. Its Environment
// page has to show that as "Chat only", offer it, and be able to undo back to it.

let originalAgencyConfig: Record<string, unknown> | null = null;

test.beforeEach(async ({ page }) => {
  // The inbox agent row exists once the inbox has been opened.
  await gotoInbox(page);
  originalAgencyConfig = await readInboxAgencyConfig();
});

test.afterEach(async () => {
  await writeInboxAgencyConfig(originalAgencyConfig);
});

const picker = (page: Page) => page.getByRole('combobox').filter({ visible: true }).first();

const pick = async (page: Page, name: string) => {
  await picker(page).click();
  await page.getByRole('option', { name }).filter({ visible: true }).first().click();
};

test('the Environment page shows, saves and restores "Chat only"', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'the agent profile is a desktop layout');
  await writeInboxAgencyConfig(null);
  await expect(page).toHaveURL(/\/agent\/agt_[^/?]+$/);
  await page.goto(`${page.url()}/environment`, { waitUntil: 'domcontentloaded' });

  await expect(picker(page)).toContainText('Chat only', { timeout: 30_000 });

  await pick(page, 'Cloud sandbox');
  await expect(page.getByText('New topics will run on Cloud sandbox')).toBeVisible();
  await expect.poll(readInboxAgencyConfig).toMatchObject({ executionTarget: 'sandbox' });

  // Undo restores the choice without another message.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(picker(page)).toContainText('Chat only');
  await expect.poll(readInboxAgencyConfig).toMatchObject({ executionTarget: 'none' });

  await pick(page, 'Auto-select');
  await expect.poll(readInboxAgencyConfig).toMatchObject({ executionTarget: 'auto' });
  await pick(page, 'Chat only');
  await expect(page.getByText('New topics will be chat only')).toBeVisible();
  await expect.poll(readInboxAgencyConfig).toMatchObject({ executionTarget: 'none' });
});
