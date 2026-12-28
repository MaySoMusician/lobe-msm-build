import { expect, type Page, test } from '@playwright/test';

import { BrowserChatMock } from '../../support/chatMock.js';
import { readInboxPlugins, writeInboxPlugins } from '../../support/db.js';
import { gotoInbox, sendMessage, waitForAssistantText } from '../../support/ui.js';

// MSM: Agent mode, the only mode upstream keeps, is opt-in. No builtin is always on (no activator,
// no Skills), an untouched tool never loads, and a tool the agent turned on is sent
// directly every turn.

const ASSISTANT_TEXT = 'MSM tools opt-in reply';

const toolNames = (body: Record<string, unknown>) =>
  ((body.tools ?? []) as { function?: { name?: string }; name?: string }[]).map(
    (tool) => tool.function?.name ?? tool.name ?? '',
  );

const offersTool = (names: string[], identifier: string) =>
  names.some((name) => name === identifier || name.startsWith(`${identifier}____`));

/** Open the inbox with the agent config freshly read from the server. */
const openInbox = async (page: Page) => {
  await gotoInbox(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await gotoInbox(page);
};

const sendAndCapture = async (page: Page, text: string) => {
  const chat = new BrowserChatMock(ASSISTANT_TEXT);
  await chat.install(page);
  await openInbox(page);
  await sendMessage(page, text);
  await waitForAssistantText(page, ASSISTANT_TEXT);
  expect(chat.requests.length).toBeGreaterThan(0);
  return toolNames(chat.requests.at(-1)!.body);
};

let originalPlugins: unknown[] | null = null;

test.beforeEach(async ({ page }) => {
  // The inbox agent row exists once the inbox has been opened.
  await gotoInbox(page);
  originalPlugins = await readInboxPlugins();
});

test.afterEach(async () => {
  await writeInboxPlugins(originalPlugins);
});

test('Agent mode offers no tool the agent did not turn on', async ({ page }) => {
  await writeInboxPlugins([]);

  const names = await sendAndCapture(page, 'MSM tools opt-in untouched');

  expect(offersTool(names, 'lobe-activator')).toBe(false);
  // Skills is `builtin-skills` now; `lobe-skills` is only read from old saved configs.
  expect(offersTool(names, 'builtin-skills')).toBe(false);
  expect(offersTool(names, 'lobe-skills')).toBe(false);
  expect(offersTool(names, 'builtin-calculator')).toBe(false);
  // Upstream's agent library: Agent Documents, merged with the knowledge base when both are on.
  expect(offersTool(names, 'lobe-agent-documents')).toBe(false);
  expect(offersTool(names, 'builtin-knowledge-base')).toBe(false);
});

test('a builtin the agent turned on is offered directly, without an activator', async ({
  page,
}) => {
  // What the Tools picker wrote when a builtin was switched on. The calculator is
  // `builtin-calculator` now; an entry saved under the old id has to keep working.
  await writeInboxPlugins([{ builtinOverride: true, identifier: 'lobe-calculator', mode: 'auto' }]);

  const names = await sendAndCapture(page, 'MSM tools opt-in calculator');

  expect(offersTool(names, 'builtin-calculator')).toBe(true);
  expect(offersTool(names, 'lobe-activator')).toBe(false);
  // Skills is `builtin-skills` now; `lobe-skills` is only read from old saved configs.
  expect(offersTool(names, 'builtin-skills')).toBe(false);
  expect(offersTool(names, 'lobe-skills')).toBe(false);
});
