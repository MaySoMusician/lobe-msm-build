import { expect, test } from '@playwright/test';

import { BrowserChatMock } from '../../support/chatMock.js';
import { gotoInbox, sendMessage, waitForAssistantText } from '../../support/ui.js';

// MSM: Ctrl/Cmd+click on a sidebar topic opens it in a new tab and leaves this one where it is.
// Unpatched, the click also switches this tab to the topic.

test('Ctrl+click opens a topic in a new tab without switching this one', async ({
  context,
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop topic sidebar behavior');

  const chat = new BrowserChatMock();
  await chat.install(page);
  await gotoInbox(page);

  await sendMessage(page, 'MSM modifier-click topic');
  await waitForAssistantText(page, 'MSM deterministic assistant response');

  // Leave the topic, so the click below is on one that is not open. `/agent/inbox` then
  // redirects to the agent's own id; wait for that before watching the URL.
  await gotoInbox(page);
  await expect(page).toHaveURL(/\/agent\/agt_[^/?]+$/);
  const topic = page.locator('a[href*="/agent/"][href*="/tpc_"]').first();
  await expect(topic).toBeVisible();

  const opened = context.waitForEvent('page');
  await topic.click({ modifiers: ['ControlOrMeta'] });
  const tab = await opened;
  await expect(tab).toHaveURL(/\/tpc_/);

  await page.waitForTimeout(1000);
  expect(page.url()).not.toContain('/tpc_');
  await tab.close();
});
