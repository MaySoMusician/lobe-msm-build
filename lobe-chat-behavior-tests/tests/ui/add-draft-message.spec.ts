import { expect, type Locator, type Page, test } from '@playwright/test';

import { BrowserChatMock } from '../../support/chatMock.js';
import { readMessageRoles, seedInboxGroup } from '../../support/db.js';
import { findChatInput, gotoInbox } from '../../support/ui.js';

// MSM patch: the composer adds the draft as an AI or a user message without asking the model
// to reply, on desktop and mobile. Agent chats offer it in the "+" menu, group chats in their
// overflow "Add a message" button, and Alt+Enter adds a user message. Upstream removed these
// with the Send button menu and never offered them on mobile.

const unique = (label: string) => `${label} ${Date.now()}`;

const chatInputArea = (page: Page) => page.locator('[data-testid="chat-input"]').first();

const typeDraft = async (page: Page, text: string): Promise<Locator> => {
  const input = await findChatInput(page);
  await input.click();
  await page.keyboard.type(text);
  await expect(input).toContainText(text);
  return input;
};

const openPlusMenu = async (page: Page) => {
  await chatInputArea(page).locator('svg.lucide-plus').first().click();
  await expect(page.getByRole('menuitem').first()).toBeVisible();
};

const menuItem = (page: Page, name: RegExp) => page.getByRole('menuitem', { name });

const AI_ITEM = /^Add an AI message/;
const USER_ITEM = /^Add a user message/;

const expectAdded = async (
  page: Page,
  input: Locator,
  chat: BrowserChatMock,
  text: string,
  role: 'assistant' | 'user',
) => {
  await expect(page.getByText(text, { exact: true }).last()).toBeVisible();
  await expect(input).not.toContainText(text);
  await expect.poll(() => readMessageRoles([text]).then((roles) => roles[text])).toBe(role);
  // Adding never asks the model for a reply.
  expect(chat.requests).toHaveLength(0);
};

test('the + menu adds the draft as an AI or a user message without a reply', async ({ page }) => {
  const chat = new BrowserChatMock();
  await chat.install(page);
  await gotoInbox(page);

  // With an empty composer there is nothing to add.
  await openPlusMenu(page);
  await expect(menuItem(page, AI_ITEM)).toHaveAttribute('aria-disabled', 'true');
  await expect(menuItem(page, USER_ITEM)).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');

  const aiText = unique('MSM added AI message');
  const input = await typeDraft(page, aiText);
  await openPlusMenu(page);
  await menuItem(page, AI_ITEM).click();
  await expectAdded(page, input, chat, aiText, 'assistant');

  const userText = unique('MSM added user message');
  await typeDraft(page, userText);
  await openPlusMenu(page);
  await menuItem(page, USER_ITEM).click();
  await expectAdded(page, input, chat, userText, 'user');
});

test('Alt+Enter adds the draft as a user message without a reply', async ({ page }) => {
  test.skip(test.info().project.name === 'mobile', 'Hotkeys are desktop only.');

  const chat = new BrowserChatMock();
  await chat.install(page);
  await gotoInbox(page);

  const userText = unique('MSM hotkey user message');
  const input = await typeDraft(page, userText);
  await page.keyboard.press('Alt+Enter');
  await expectAdded(page, input, chat, userText, 'user');
});

test('a group chat adds the draft from its Add a message button', async ({ page }) => {
  const chat = new BrowserChatMock();
  await chat.install(page);
  await gotoInbox(page);

  const groupId = 'cg_msm_add_message';
  await seedInboxGroup(groupId, 'MSM add message group');
  await page.goto(`/group/${groupId}`, { waitUntil: 'domcontentloaded' });
  await findChatInput(page);

  const aiText = unique('MSM group AI message');
  const input = await typeDraft(page, aiText);

  // The button sits in the composer's overflow group, which may start folded.
  const addButton = chatInputArea(page)
    .locator('svg.lucide-message-square-plus')
    .filter({ visible: true })
    .first();
  if (!(await addButton.isVisible().catch(() => false))) {
    await chatInputArea(page)
      .locator('svg.lucide-ellipsis, svg.lucide-chevron-right')
      .first()
      .click();
  }
  await addButton.click();
  await menuItem(page, AI_ITEM).click();
  await expectAdded(page, input, chat, aiText, 'assistant');

  const userText = unique('MSM group user message');
  await typeDraft(page, userText);
  await addButton.click();
  await menuItem(page, USER_ITEM).click();
  await expectAdded(page, input, chat, userText, 'user');
});
