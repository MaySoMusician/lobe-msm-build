import { expect, type Page, test } from '@playwright/test';

import {
  closeModelPanel,
  gotoInbox,
  modelPanel,
  openModelPanel,
  selectModel,
  waitForModelConfigSave,
} from '../../support/ui.js';

// MSM patch: mobile has no Advanced Parameters sidebar, so the model panel the composer's
// model chip opens carries a Text Verbosity row in its footer, next to reasoning effort.
// It writes the same agent chat config the desktop slider uses. Runs on desktop and mobile.

const verbosityControl = (page: Page) =>
  modelPanel(page).getByRole('group', { name: 'Text Verbosity', exact: true });

// Reasoning effort uses the same Low / Medium / High labels, so stay inside the row.
const verbosityLevel = (page: Page, level: 'Low' | 'Medium' | 'High') =>
  verbosityControl(page).getByRole('button', { name: level, exact: true });

const chooseVerbosity = async (page: Page, level: 'Low' | 'Medium' | 'High') => {
  const option = verbosityLevel(page, level);
  await expect(option).toBeVisible();
  if ((await option.getAttribute('aria-pressed')) === 'true') {
    return;
  }

  const saved = waitForModelConfigSave(page);
  await option.click();
  await saved;
  await expect(option).toHaveAttribute('aria-pressed', 'true');
};

test('sets text verbosity from the model panel footer', async ({ page }) => {
  await gotoInbox(page);

  // DeepSeek V4 Flash has reasoning effort and not text verbosity. Select it
  // first so a previous run that left a GPT model selected still hits this case.
  await selectModel(page, 'DeepSeek V4 Flash');
  await openModelPanel(page);
  await expect(modelPanel(page).getByText(/^Reasoning effort$/i)).toBeVisible();
  await expect(verbosityControl(page)).toHaveCount(0);
  await closeModelPanel(page);

  await selectModel(page, 'GPT-5.6 Sol');
  await openModelPanel(page);
  await expect(verbosityControl(page)).toBeVisible();
  await expect(verbosityControl(page)).toBeInViewport();

  await chooseVerbosity(page, 'Medium');
  await chooseVerbosity(page, 'High');
  await closeModelPanel(page);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await openModelPanel(page);
  await expect(verbosityLevel(page, 'High')).toHaveAttribute('aria-pressed', 'true');

  await chooseVerbosity(page, 'Low');
  await closeModelPanel(page);
});
