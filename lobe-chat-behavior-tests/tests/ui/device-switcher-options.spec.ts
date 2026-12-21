import { expect, test } from '@playwright/test';

import { gotoInbox } from '../../support/ui.js';

// MSM patch: the composer's execution-environment switcher offers neither "Auto-select
// device" (listed only while it is the current target) nor the desktop app download.

test('the environment switcher offers neither Auto-select nor the desktop app', async ({
  page,
}) => {
  await gotoInbox(page);

  // An agent with no execution target runs with no device; the chip under the input says so.
  const chip = page.getByText('No device', { exact: true }).filter({ visible: true }).first();
  await expect(chip).toBeVisible({ timeout: 30_000 });
  await chip.click();

  // The menu is open: its cloud sandbox row is there.
  await expect(page.getByTestId('cloud-sandbox-row').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Auto-select device', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/^Get (the )?desktop app$/i)).toHaveCount(0);
  await expect(page.getByText('Manage', { exact: true }).filter({ visible: true })).toBeVisible();
});
