import { expect, type Page, test } from '@playwright/test';

import { BrowserChatMock, type CapturedChatRequest } from '../../support/chatMock.js';
import {
  readInboxChatConfig,
  readInboxPlugins,
  writeInboxChatConfig,
  writeInboxPlugins,
} from '../../support/db.js';
import { findChatInput, gotoInbox, sendMessage, waitForAssistantText } from '../../support/ui.js';

// MSM: one question gets one answer. Upstream retired Chat mode, so every agent runs in Agent
// mode; with nothing turned on there is no tool to call, so the model is asked exactly once and
// nothing but the user's own text reaches it: no tool prompt, model card or send-time tag. The agent's
// chat config and plugins are written directly.

const REPLY = 'MSM single response reply';

const toolNames = (body: Record<string, unknown>) =>
  ((body.tools ?? []) as { function?: { name?: string }; name?: string }[]).map(
    (tool) => tool.function?.name ?? tool.name ?? '',
  );

const messagesOf = (request: CapturedChatRequest) =>
  (request.body.messages ?? []) as { content?: unknown; role?: string; tool_calls?: unknown }[];

const textOf = (content: unknown) =>
  typeof content === 'string' ? content : JSON.stringify(content ?? '');

/**
 * Requests that answer the question: the last message is the user's question. Topic naming,
 * which wraps the conversation in a `<conversation>` block, is a separate system task.
 */
const answerRequests = (chat: BrowserChatMock, question: string) =>
  chat.requests.filter((request) => {
    const messages = messagesOf(request);
    const last = messages.at(-1);
    const all = JSON.stringify(messages);
    return (
      last?.role === 'user' &&
      textOf(last.content).includes(question) &&
      !all.includes('<conversation>')
    );
  });

const ask = async (page: Page, chat: BrowserChatMock, question: string) => {
  await chat.install(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await findChatInput(page);

  await sendMessage(page, question);
  await waitForAssistantText(page, REPLY);
  // Let any follow-up step a tool loop would take reach the mock.
  await page.waitForTimeout(2000);
};

test.describe('Agent mode answers one question with one model call', () => {
  let originalChatConfig: Record<string, unknown> | null = null;
  let originalPlugins: unknown[] | null = null;

  test.beforeEach(async ({ page }) => {
    // The inbox agent row exists once the inbox has been opened.
    await gotoInbox(page);
    originalChatConfig = await readInboxChatConfig();
    originalPlugins = await readInboxPlugins();
  });

  test.afterEach(async () => {
    await writeInboxChatConfig(originalChatConfig);
    await writeInboxPlugins(originalPlugins);
  });

  test('with nothing turned on, sends no tool and asks the model once', async ({ page }) => {
    const memory = (originalChatConfig?.memory ?? {}) as Record<string, unknown>;
    await writeInboxPlugins([]);
    await writeInboxChatConfig({
      ...originalChatConfig,
      memory: { ...memory, enabled: false },
      searchMode: 'off',
    });

    const chat = new BrowserChatMock(REPLY);
    const question = 'MSM single response check';
    await ask(page, chat, question);

    const answers = answerRequests(chat, question);
    expect(answers).toHaveLength(1);

    const { body } = answers[0];
    expect(toolNames(body)).toEqual([]);

    const context = messagesOf(answers[0])
      .map(({ content }) => textOf(content))
      .join('\n');
    expect(context).toContain(question);
    expect(context).not.toContain('<tools description=');
    expect(context).not.toContain('<available_tools');
    expect(context).not.toContain('<sent_at');
    // Upstream's model card. The media line is always part of it, the others depend on the model.
    expect(context).not.toContain('Native media input capabilities:');
    expect(context).not.toContain('Current model:');
    expect(context).not.toContain('Model knowledge cutoff:');

    // No request continues a tool loop.
    for (const request of chat.requests) {
      for (const message of messagesOf(request)) {
        expect(message.role).not.toBe('tool');
        expect(message.tool_calls).toBeFalsy();
      }
    }
  });

  test('with Smart search and memory off, offers at most the web search tool', async ({ page }) => {
    const memory = (originalChatConfig?.memory ?? {}) as Record<string, unknown>;
    await writeInboxPlugins([]);
    await writeInboxChatConfig({
      ...originalChatConfig,
      memory: { ...memory, enabled: false },
      searchMode: 'auto',
    });

    const chat = new BrowserChatMock(REPLY);
    const question = 'MSM smart search tool check';
    await ask(page, chat, question);

    const answers = answerRequests(chat, question);
    expect(answers).toHaveLength(1);
    for (const name of toolNames(answers[0].body)) {
      expect(name.startsWith('lobe-web-browsing')).toBe(true);
    }
  });
});
