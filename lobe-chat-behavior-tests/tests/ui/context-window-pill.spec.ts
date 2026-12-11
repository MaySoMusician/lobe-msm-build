import { expect, test } from '@playwright/test';

import { BrowserChatMock } from '../../support/chatMock.js';
import { gotoInbox, sendMessage, waitForAssistantText } from '../../support/ui.js';

// MSM patch: the composer's context-window ring always shows when the model has a known
// context window. Upstream hides it until half the window is used; the retired Advanced
// Tools switch used to keep it visible.

test('shows the context window usage while far below half the window', async ({ page }) => {
  const chat = new BrowserChatMock();
  await chat.install(page);
  await gotoInbox(page);

  await sendMessage(page, 'MSM context pill');
  await waitForAssistantText(page, 'MSM deterministic assistant response');

  // One short exchange uses a tiny share of the window.
  const pill = page.locator('.lobe-chat-token-tag').filter({ visible: true }).first();
  await expect(pill).toBeVisible({ timeout: 30_000 });
  await expect(pill).toHaveAttribute('data-status', 'normal');

  await pill.click();
  await expect(page.getByText('TOKEN', { exact: true }).first()).toBeVisible();
});
