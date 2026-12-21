import { expect, test } from '@playwright/test';

import {
  deleteTopics,
  readInboxChatConfig,
  seedInboxTopic,
  writeInboxChatConfig,
} from '../../support/db.js';
import { gotoInbox } from '../../support/ui.js';

// MSM patch: until the user picks other sources, the agent sidebar lists topics started
// through the API next to chats and bot conversations. Webhook topics stay out by default.

const stamp = Date.now();
const TOPICS = {
  api: { id: `tpc_msm_api_${stamp}`, title: `MSM API topic ${stamp}` },
  bot: { id: `tpc_msm_bot_${stamp}`, title: `MSM bot topic ${stamp}` },
  webhook: { id: `tpc_msm_webhook_${stamp}`, title: `MSM webhook topic ${stamp}` },
};

test.describe('default sidebar topic sources', () => {
  let originalChatConfig: Record<string, unknown> | null = null;

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop topic sidebar behavior');

    // The inbox agent row exists once the inbox has been opened.
    await gotoInbox(page);
    originalChatConfig = await readInboxChatConfig();
    // No saved source choice: the sidebar uses the default.
    const withoutSources = { ...originalChatConfig };
    delete withoutSources.topicSources;
    await writeInboxChatConfig(withoutSources);

    for (const [trigger, topic] of Object.entries(TOPICS)) {
      await seedInboxTopic(topic.id, topic.title, trigger);
    }
  });

  test.afterEach(async () => {
    if (test.info().project.name !== 'desktop') {
      return;
    }
    await deleteTopics(Object.values(TOPICS).map((topic) => topic.id));
    await writeInboxChatConfig(originalChatConfig);
  });

  test('lists API and bot topics but not webhook topics', async ({ page }) => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await gotoInbox(page);

    await expect(page.getByText(TOPICS.api.title, { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(TOPICS.bot.title, { exact: true }).first()).toBeVisible();
    await expect(page.getByText(TOPICS.webhook.title, { exact: true })).toHaveCount(0);
  });
});
