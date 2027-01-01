// EP-10: the kitchen runs by itself. This takes a few minutes, so the file is the first to start.
const { test, expect, open, SPEED } = require('./app');
const { checkout, execute } = require('./orders');

const badge = (page, status) => expect(page.locator('.trk-head .badge')).toContainText(status, { timeout: 300_000 });
const logLine = (page, text) => expect(page.locator('.logbox')).toContainText(text, { timeout: 8_000 });

test('US-194 main: queue, oven and quality check, each recorded', async ({ page }) => {
  test.setTimeout(600_000);
  await checkout(page, [{ code: 'PZ-01', size: 'SMALL' }], { type: 'PICKUP' });
  await execute(page);
  await page.locator('.modal.wide').getByRole('link', { name: 'Track this order' }).click({ timeout: 20_000 });
  await badge(page, 'QUEUED');
  const detail = page.locator('.stage-detail');
  await expect(detail).toHaveText(/^Waiting for a free oven slot · position \d+ in the queue$/);
  const position = async () => Number((await detail.textContent()).match(/position (\d+)/)?.[1] ?? 0);
  const first = await position();
  await badge(page, 'BAKING');
  await expect(detail).toHaveText(/^Baking in OVEN_0[12]::(CORE|CONVECT) · \d+%$/);
  await logLine(page, /\[OVEN\]Entered OVEN_0(1 at 850|2 at 780)°F\. Bake timer 00:45\./); // 90 seconds at speed 2
  const bar = page.getByRole('progressbar', { name: 'Bake progress' });
  const early = Number(await bar.getAttribute('aria-valuenow'));
  await expect.poll(async () => Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(early);
  const started = Date.now();
  await badge(page, 'QA_CHECK');
  expect(Date.now() - started).toBeLessThan(90_000 / SPEED + 10_000);
  await logLine(page, /Pulled from OVEN_0[12] after 00:4\d\./);
  await badge(page, 'READY_TO_PULL');
  await logLine(page, 'Passed: box sealed.');
  expect(first).toBeGreaterThan(0);
});

test('US-194 error: the page tells nothing about the other orders in the kitchen', async ({ page }) => {
  await checkout(page, [{ code: 'SD-01' }], { type: 'PICKUP' });
  await execute(page);
  await page.locator('.modal.wide').getByRole('link', { name: 'Track this order' }).click({ timeout: 20_000 });
  await badge(page, 'QUEUED');
  const numbers = new Set((await page.locator('.app-content, .page').last().textContent()).match(/MX-\d+/g));
  expect(numbers.size).toBe(1);
  await expect(page.locator('.logbox')).not.toContainText(/DEBUG|Slice matrix/);
});
