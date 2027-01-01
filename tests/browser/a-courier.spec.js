// EP-13: a delivery from the kitchen to the door. This takes a few minutes, so the file is one of the first to start.
const { test, expect, SPEED } = require('./app');
const { checkout, execute } = require('./orders');

const status = (page, text, timeout = 400_000) => expect(page.locator('.trk-head .badge')).toHaveText(text, { timeout });

test('US-247 main: a courier is sent, drives, delivers', async ({ page }) => {
  test.setTimeout(900_000);
  await checkout(page, [{ code: 'PZ-01', size: 'LARGE' }]); // 94110, 0.8 mi: a ride of 92 seconds at speed 1
  await execute(page);
  await page.locator('.modal.wide').getByRole('link', { name: 'Track this order' }).click({ timeout: 20_000 });
  const map = page.getByRole('region', { name: 'Simulated map' }), log = page.locator('.logbox');
  await status(page, 'DISPATCH_READY');
  await expect(map.locator('.map-pin.courier')).toHaveCount(0);
  await expect(log).toContainText(/Courier (Marek|Alex|Sofia|Jamal) \/\/ [\w-]+ assigned\. Arriving at the store in 00:15\./, { timeout: 300_000 });
  const courier = (await log.textContent()).match(/Courier (.+?) assigned/)[1];
  await expect(map.locator('.courier', { hasText: courier })).toContainText(/On the way to the store|At the store/);
  await status(page, 'IN_TRANSIT', 60_000);
  const started = Date.now();
  await expect(log).toContainText(`Handed over to ${courier}.`);
  const progress = page.getByRole('progressbar', { name: 'Route progress' });
  const first = Number(await progress.getAttribute('aria-valuenow'));
  await expect.poll(async () => Number(await progress.getAttribute('aria-valuenow'))).toBeGreaterThan(first);
  await status(page, 'DEPLOYED', 60_000);
  expect(Math.abs(Date.now() - started - 92_000 / SPEED)).toBeLessThan(10_000);
  await expect(log).toContainText(/COURIER.*mi to go\. ETA 00:\d\d\./);
  await expect(log).toContainText('Delivered. Enjoy your build!');
});
