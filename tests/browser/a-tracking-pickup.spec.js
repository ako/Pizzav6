// One pickup order from the payment to the counter, and the states around the payment, next to the prototype.
const { test, expect, SPEED } = require('./app');
const { track, status, checkout, execute } = require('./orders');
const { statePictures } = require('./tracking');

const ITEMS = [{ code: 'PZ-05', size: 'LARGE', extras: ['EX-21'] }, { code: 'DR-01' }];

test('US-132 US-272 main: a pickup order is ready at the counter and is collected; each state looks like the prototype', async ({ page }, info) => {
  test.setTimeout(900_000);
  const path = await track(page, ITEMS, { type: 'PICKUP', line1: null, line2: null, zip: null, notes: null });
  const pictures = statePictures(page, path, info);
  const card = page.locator('section', { hasText: 'PICKUP // MISSION_KITCHEN' }).last();
  await status(page, 'BAKING', 300_000);
  await expect(page.locator('.pipe-step')).toContainText(['QUEUED', 'BAKING', 'QA_CHECK', 'READY_TO_PULL', 'PULLED']);
  await expect(page.locator('.scr-09')).toContainText(/2140 Folsom Street, San Francisco, CA 94110[^]*READY_AT\s*~\d\d:\d\d \(\d\d:\d\d\)/);
  await expect(page.getByRole('region', { name: 'Simulated map' })).toHaveCount(0);
  await status(page, 'READY_TO_PULL', 120_000);
  const ready = Date.now();
  await expect(page.locator('.pipe-step[aria-current=step]')).toContainText('4. READY_TO_PULL');
  await expect(page.getByText('Ready at the counter: 2140 Folsom Street')).toBeVisible();
  await expect(page.getByText(/Show your commit hash #[0-9a-f]{7} at the counter\./)).toBeVisible();
  await expect(page.getByRole('button', { name: /picked|collect/i })).toHaveCount(0); // only the simulated customer collects
  await pictures.take('READY_FOR_PICKUP');
  await status(page, 'PULLED', 90_000);
  expect(Math.abs(Date.now() - ready - 90_000 / SPEED)).toBeLessThan(10_000);
  await expect(page.getByRole('status')).toContainText(/PULLED \/\/ Picked up at \d\d:\d\d\. Enjoy your build!/);
  await expect(page.locator('.pipe-step.done')).toHaveCount(5);
  await pictures.take('PICKED_UP');
  await pictures.compare();
});

test('Pixels SCR-09 while the payment runs, after it failed and after a rollback', async ({ page }, info) => {
  test.setTimeout(300_000);
  const address = { line1: '500 Howard Street', line2: 'Floor 4, Suite 410', zip: '94105' };
  // First the order that is rolled back: an unpaid order would keep its cart.
  const cancelled = statePictures(page, await track(page, ITEMS, address), info);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.locator('.modal.dialog').getByRole('button', { name: 'Cancel order' }).click();
  await status(page, 'ROLLED_BACK');
  await cancelled.take('CANCELLED');
  await checkout(page, ITEMS, { card: 'AMEX_0005', ...address });
  await execute(page);
  const sheet = page.locator('.modal.sheet');
  await expect(sheet).toContainText('Handshake');
  const unpaid = statePictures(page, `/p/track/${(await sheet.textContent()).match(/MX-\d+/)[0]}`, info);
  await unpaid.take('PAYMENT_PENDING');
  await expect(sheet.getByRole('alert')).toBeVisible({ timeout: 15_000 });
  await unpaid.take('PAYMENT_FAILED');
  await unpaid.compare();
  await cancelled.compare();
});
