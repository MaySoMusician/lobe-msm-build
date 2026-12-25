import { expect, type Locator, type Page } from '@playwright/test';

export const gotoInbox = async (page: Page) => {
  await page.goto('/agent/inbox', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toBeVisible();

  if (!(await findChatInput(page, 5000).catch(() => null))) {
    const newTopicLinks = page.getByText(/^Start new topic$/i);
    let clicked = false;
    for (let index = 0; index < (await newTopicLinks.count()); index += 1) {
      const link = newTopicLinks.nth(index);
      if (await link.isVisible().catch(() => false)) {
        await link.click();
        clicked = true;
        break;
      }
    }
    if (!clicked) {
      throw new Error(`Could not navigate from Agent Profile to chat at ${page.url()}`);
    }
  }

  await findChatInput(page);
};

export const findChatInput = async (page: Page, timeout = 30_000): Promise<Locator> => {
  const deadline = Date.now() + timeout;

  while (Date.now() < deadline) {
    const candidates = [
      page.locator('[data-testid="chat-input"] textarea'),
      page.locator('[data-testid="chat-input"] [contenteditable="true"]'),
      page.locator('textarea[placeholder*="Ask"], textarea[placeholder*="Press"]'),
    ];

    for (const candidate of candidates) {
      const count = await candidate.count();
      for (let index = 0; index < count; index += 1) {
        const item = candidate.nth(index);
        if (await item.isVisible().catch(() => false)) {
          return item;
        }
      }
    }

    await page.waitForTimeout(250);
  }

  throw new Error(`Could not find a visible chat input at ${page.url()}`);
};

export const sendMessage = async (page: Page, content: string) => {
  const input = await findChatInput(page);
  await input.click();
  await page.keyboard.type(content);
  await page.keyboard.press('Enter');
  await expect(page.getByText(content, { exact: true }).last()).toBeVisible();
};

/** Paste plain text the way a clipboard paste reaches the editor. */
export const pasteText = (target: Locator, text: string) =>
  target.evaluate((element, value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    element.dispatchEvent(
      new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }),
    );
  }, text);

export const waitForAssistantText = async (page: Page, content: string) => {
  await expect(page.getByText(content, { exact: false }).last()).toBeVisible({ timeout: 20_000 });
};

export const messageWrapperWithText = (page: Page, content: string) =>
  page.locator('.message-wrapper').filter({ hasText: content }).last();

export const visibleButtonByIcon = async (scope: Locator, iconNames: string[]) => {
  for (const iconName of iconNames) {
    const buttons = scope.locator(
      `button:has(svg.${iconName}), [role="button"]:has(svg.${iconName})`,
    );
    for (let index = 0; index < (await buttons.count()); index += 1) {
      const button = buttons.nth(index);
      if (await button.isVisible().catch(() => false)) {
        return button;
      }
    }
  }

  return null;
};

export const openMessageActions = async (page: Page, message: Locator) => {
  await message.hover();
  const button = await visibleButtonByIcon(message, [
    'lucide-ellipsis',
    'lucide-more-horizontal',
    'lucide-menu',
  ]);

  if (!button) {
    throw new Error('Could not find the message action menu');
  }
  await button.click();
  await expect(page.locator('[role="menuitem"]').first()).toBeVisible();
};

/** Resolves on the next successful tRPC POST (settings and agent-config saves). */
export const waitForTrpcSave = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' && response.ok() && response.url().includes('/trpc/'),
  );

/** The composer's model chip: the model name (and effort) with a chevron. */
export const modelChip = (page: Page) =>
  page
    .locator('[data-testid="chat-input"] [aria-label]')
    .filter({ has: page.locator('svg.lucide-chevron-down') })
    .first();

/** The chip's model name. */
export const modelChipName = (page: Page) => modelChip(page).locator('span').first();

/** The model panel the chip opens: the model list, with the selected model's settings as its footer. */
export const modelPanel = (page: Page) =>
  page.getByRole('menu').filter({ has: page.getByPlaceholder('Search models...') });

/** Resolves on the next agent-config or topic-model save. */
export const waitForModelConfigSave = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.ok() &&
      /updateAgentConfig|updateTopicModel/.test(response.url()),
  );

/** The panel's model search box: visible exactly while the panel is open. */
const modelSearch = (page: Page) => page.getByPlaceholder('Search models...');

export const openModelPanel = async (page: Page) => {
  const chip = modelChip(page);
  await expect(chip).toBeVisible({ timeout: 30_000 });
  if (!(await modelSearch(page).isVisible())) {
    await chip.click();
  }
  await expect(modelSearch(page)).toBeVisible();
};

/**
 * Closes the panel with a tap on empty conversation space above it. The panel stops Escape,
 * and tapping the chip again races on touch screens (the tap closes the panel and the click
 * reopens it), so retry the outside tap until the panel stays closed.
 */
export const closeModelPanel = async (page: Page) => {
  await expect(async () => {
    if (await modelSearch(page).isVisible()) {
      const viewport = page.viewportSize();
      await page.mouse.click((viewport?.width ?? 400) / 2, 150);
    }
    await expect(modelSearch(page)).toBeHidden({ timeout: 2000 });
  }).toPass({ timeout: 15_000 });
};

/** Picks a model from the chip's panel and waits for the selection to save. */
export const selectModel = async (page: Page, name: string) => {
  await expect(modelChip(page)).toBeVisible({ timeout: 30_000 });
  if ((await modelChipName(page).textContent())?.trim() === name) {
    return;
  }

  await openModelPanel(page);
  await modelSearch(page).fill(name);

  // Click the display name itself: the row's favorite star sits on top of the row on touch
  // screens, and a longer name such as "… Flash Vision Exp" is a different string.
  const option = modelPanel(page).getByRole('menuitem').getByText(name, { exact: true }).first();
  await expect(option).toBeVisible();
  const saved = waitForModelConfigSave(page);
  await option.click();
  await saved;
  await expect(modelChipName(page)).toHaveText(name);
  await closeModelPanel(page);
};
