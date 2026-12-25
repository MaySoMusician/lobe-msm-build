import { expect, type Locator, type Page, test } from '@playwright/test';

import { BrowserChatMock } from '../../support/chatMock.js';
import {
  findChatInput,
  gotoInbox,
  messageWrapperWithText,
  pasteText,
  waitForAssistantText,
} from '../../support/ui.js';

const calloutMessage = (intro: string, word: string) =>
  `${intro}\n\n<div class="callout">\n\nIt’s just *${word}* (肩こり).\n\n</div>`;

const LIGHT_BACKGROUND = 'rgb(215, 230, 255)';
const DARK_BACKGROUND = 'rgb(0, 26, 53)';

/** The callout is a real element, and its tags are no longer shown as text. */
const expectCallout = async (message: Locator, word: string) => {
  // Tags may show until the streaming renderer hands over, about a second after the reply.
  const callout = message.locator('div.callout');
  await expect(callout).toHaveCount(1);
  await expect(callout.locator('em')).toHaveText(word);
  await expect(message).not.toContainText('<div');
  await expect(message).not.toContainText('</div>');
  return callout;
};

const background = (callout: Locator) =>
  callout.evaluate((element) => window.getComputedStyle(element).backgroundColor);

const setTheme = (page: Page, theme: string) =>
  page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme);

test('renders callout divs in user and assistant messages', async ({ page }) => {
  const chat = new BrowserChatMock(calloutMessage('MSM callout reply', 'katakori'));
  await chat.install(page);
  await gotoInbox(page);

  const input = await findChatInput(page);
  await input.click();
  await pasteText(input, calloutMessage('MSM callout question', 'shoulder'));
  await page.keyboard.press('Enter');
  await waitForAssistantText(page, 'MSM callout reply');

  const question = messageWrapperWithText(page, 'MSM callout question');
  const reply = messageWrapperWithText(page, 'MSM callout reply');
  const callouts = [
    await expectCallout(question, 'shoulder'),
    await expectCallout(reply, 'katakori'),
  ];

  for (const callout of callouts) {
    const style = await callout.evaluate((element) => {
      const { borderInlineStartStyle, borderInlineStartWidth, borderRadius, paddingLeft } =
        window.getComputedStyle(element);
      return { borderInlineStartStyle, borderInlineStartWidth, borderRadius, paddingLeft };
    });
    expect(style).toEqual({
      borderInlineStartStyle: 'solid',
      borderInlineStartWidth: '4px',
      borderRadius: '1px',
      paddingLeft: '14px',
    });

    await setTheme(page, 'light');
    expect(await background(callout)).toBe(LIGHT_BACKGROUND);
    await setTheme(page, 'dark');
    expect(await background(callout)).toBe(DARK_BACKGROUND);
  }

  // The stored user message renders the same way.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expectCallout(messageWrapperWithText(page, 'MSM callout question'), 'shoulder');
});
