import { expect, test } from '@playwright/test';

import { BrowserChatMock } from '../../support/chatMock.js';
import { updateGeneralSettings } from '../../support/db.js';
import {
  gotoInbox,
  messageWrapperWithText,
  selectModel,
  sendMessage,
  waitForAssistantText,
} from '../../support/ui.js';

const FULL_TOKEN_COUNT = '111,110';

/**
 * The usage row shows by default (MSM): return the setting, and the retired
 * Advanced Tools switch that used to seed it, to "never chosen".
 */
const resetUsageSetting = () => updateGeneralSettings({}, ['showMessageUsage', 'isDevMode']);

test.afterEach(async () => {
  await resetUsageSetting();
});

test('shows the full token count and opens usage details on hover and click', async ({ page }) => {
  await resetUsageSetting();

  const chat = new BrowserChatMock();
  await chat.install(page);
  await gotoInbox(page);

  await sendMessage(page, 'MSM usage detail');
  await waitForAssistantText(page, 'MSM deterministic assistant response');

  const message = messageWrapperWithText(page, 'MSM deterministic assistant response');
  const usageTrigger = message.locator('svg.lucide-coins').locator('xpath=ancestor::div[1]');
  await expect(usageTrigger).toContainText(FULL_TOKEN_COUNT);
  await expect(usageTrigger).not.toContainText(/k$/i);

  const totalConsumption = page.getByText('Total consumption', { exact: true });

  await usageTrigger.hover();
  await expect(totalConsumption).toBeVisible();

  await page.mouse.move(0, 0);
  await expect(totalConsumption).toBeHidden();

  await usageTrigger.click();
  await expect(totalConsumption).toBeVisible();
  await expect(usageTrigger).toContainText(FULL_TOKEN_COUNT);
  await expect(usageTrigger).not.toContainText(/k$/i);
});

test('hides the usage row once the user turns it off', async ({ page }) => {
  await updateGeneralSettings({ showMessageUsage: false });

  const chat = new BrowserChatMock();
  await chat.install(page);
  await gotoInbox(page);

  await sendMessage(page, 'MSM usage hidden');
  await waitForAssistantText(page, 'MSM deterministic assistant response');
  // The usage arrives after the text. Once the reply is done and saved, a reload shows the
  // message with everything it has.
  await expect(page.getByTestId('chat-input-stop')).toBeHidden();
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForAssistantText(page, 'MSM deterministic assistant response');

  const message = messageWrapperWithText(page, 'MSM deterministic assistant response');
  await expect(message).toBeVisible();
  await expect(message.locator('svg.lucide-coins')).toHaveCount(0);
});

test('shows the USD cost instead of credits', async ({ page }) => {
  await resetUsageSetting();

  const chat = new BrowserChatMock();
  await chat.install(page);
  await gotoInbox(page);
  // The assembled catalog does not list GPT-4o mini. GPT-5.6 Sol is enabled,
  // and this turn is under its 272k tier: $4 / 1M input and $20 / 1M output.
  await selectModel(page, 'GPT-5.6 Sol');

  await sendMessage(page, 'MSM usage cost');
  await waitForAssistantText(page, 'MSM deterministic assistant response');

  const message = messageWrapperWithText(page, 'MSM deterministic assistant response');
  const usageTrigger = message.locator('svg.lucide-coins').locator('xpath=ancestor::div[1]');
  await usageTrigger.click();

  await expect(page.getByRole('tab', { name: 'Credits' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'USD' }).click();

  const costTrigger = message.locator('svg.lucide-badge-cent').locator('xpath=ancestor::div[1]');
  await expect(costTrigger).toContainText('$2.025');
  const row = (label: string) => page.getByText(label, { exact: true }).locator('xpath=../..');
  await expect(row('Uncached input')).toContainText('$0.04938');
  await expect(row('Output')).toContainText('$1.975');

  // The average stays a per-1M USD price under the MSM label, from the unrounded tiered
  // total: $2.02468 / 111,110 tokens = $18.22 / 1M.
  await expect(page.getByText('Average price per 1M tokens', { exact: true })).toHaveCount(0);
  const average = page.getByText('Average unit price', { exact: true }).locator('xpath=..');
  await expect(average).toContainText('$18.22 / 1M');
});
