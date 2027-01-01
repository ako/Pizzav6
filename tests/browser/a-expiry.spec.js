// First in the alphabet, so that the slowest test does not run alone at the end.
const { test, expect } = require('./app');
const { checkout, execute, EXAMPLE_B } = require('./orders');

test('US-109 main: a failed payment that nobody finishes is rolled back after 600 seconds, 300 at speed 2', async ({ page }) => {
  test.setTimeout(400_000);
  await checkout(page, EXAMPLE_B, { card: 'VISA_0002' });
  await execute(page);
  await page.locator('.modal.sheet').getByRole('button', { name: 'Close' }).click({ timeout: 15_000 });
  await expect(page.locator('.notice')).toContainText('PAYMENT_FAILED');
  const start = Date.now();
  await expect(page.locator('.notice')).toContainText('ROLLED_BACK — This order was rolled back. Payment was not completed.', { timeout: 330_000 });
  expect(Date.now() - start).toBeGreaterThan(280_000);
});
