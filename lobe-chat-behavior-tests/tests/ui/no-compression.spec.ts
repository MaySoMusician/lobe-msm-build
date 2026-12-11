import { expect, test } from '@playwright/test';

import { BrowserChatMock } from '../../support/chatMock.js';
import { findChatInput, gotoInbox, waitForAssistantText } from '../../support/ui.js';

// MSM patch: no chat is ever compressed or summarized. There is no Auto-compress switch, no
// compression model to pick, and no /compact command.

test('Advanced parameters offer no auto-compress switch', async ({ page }) => {
  test.skip(
    test.info().project.name === 'mobile',
    'Advanced parameters live in the desktop working sidebar.',
  );
  await gotoInbox(page);

  await page.locator('[data-testid="chat-input"] svg.lucide-plus').first().click();
  await page.getByRole('menuitem', { name: /Advanced parameters/i }).click();

  // The panel is open: its neighboring history switch is there.
  await expect(page.getByText(/^Limit history messages$/i).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(/Auto-compress context/i)).toHaveCount(0);
});

test('Service model settings offer no context compression model', async ({ page }) => {
  await page.goto('/settings/service-model', { waitUntil: 'domcontentloaded' });

  // Per-task rows sit under each tier's Advanced section; expand every tier.
  const expand = page.getByRole('button', { name: 'Expand' });
  await expect(expand.first()).toBeVisible({ timeout: 30_000 });
  while ((await expand.count()) > 0) {
    await expand.first().click();
  }

  // The page lists its tasks: topic naming is still offered, context compression is not.
  await expect(page.getByText(/^Topic auto-naming$/i).first()).toBeVisible();
  await expect(page.getByText(/^Context compression$/i)).toHaveCount(0);
});

test('/compact is not a command: it is sent as an ordinary message', async ({ page }) => {
  const chat = new BrowserChatMock();
  await chat.install(page);
  await gotoInbox(page);

  const input = await findChatInput(page);
  await input.click();
  await page.keyboard.type('/compact');
  await expect(page.getByText(/^Compact context$/i)).toHaveCount(0);
  // Close any slash menu still open, then send the text as typed.
  await page.keyboard.press('Escape');
  await input.click();
  await page.keyboard.press('Enter');

  await waitForAssistantText(page, 'MSM deterministic assistant response');
  expect(chat.requests).toHaveLength(1);
  expect(JSON.stringify(chat.requests[0]?.body.messages)).toContain('/compact');
});
