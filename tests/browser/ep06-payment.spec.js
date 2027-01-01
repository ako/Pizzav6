const { test, expect, open, endSession, BASE } = require('./app');
const { checkout, execute, choose, EXAMPLE_B } = require('./orders');

const sheet = page => page.locator('.modal.sheet');
const done = page => page.locator('.modal.wide');
const option = (page, code) => sheet(page).locator(`[data-pay=${code}]`);
const pay = async (page, options, items = EXAMPLE_B) => { await checkout(page, items, options); await execute(page); await expect(sheet(page)).toBeVisible(); };
const failed = (page, attempt) => expect(sheet(page).getByRole('alert')).toContainText(`Attempt ${attempt} of 3 failed.`, { timeout: 12_000 });
const number = async page => (await sheet(page).locator('.modal-head').innerText()).match(/MX-\d+/)[0];
const retry = async (page, code) => { await option(page, code).click(); await expect(option(page, code)).toHaveAttribute('aria-checked', 'true'); await sheet(page).getByRole('button', { name: /^Retry payment/ }).click(); };
const cartItems = (page, n) => expect(page.locator('.app-header [data-cart]')).toHaveAttribute('aria-label', n ? `Cart, ${n} item${n > 1 ? 's' : ''}` : 'Cart, empty');

test('US-101 main: three simulated methods and five test cards; nowhere a field for card data', async ({ page }) => {
  await checkout(page, EXAMPLE_B);
  await expect(page.locator('[data-method]')).toContainText(['Card', 'Apple Pay', 'Google Pay']);
  await expect(page.getByText('SIMULATED', { exact: true })).toBeVisible();
  await expect(page.locator('[data-card]')).toHaveText([/Visa •••• 4242.*Approves/, /Mastercard •••• 4444.*Approves/, /Visa •••• 0002.*Declined/, /Visa •••• 9995.*Insufficient funds/, /Amex •••• 0005.*Gateway timeout/]);
  await expect(page.locator('.page input')).toHaveCount(9);
  await expect(page.getByLabel(/card number|expir|cvc|cardholder/i)).toHaveCount(0);
});

test('US-101 main: Apple Pay needs no test card and succeeds', async ({ page }) => {
  await checkout(page, EXAMPLE_B, { method: 'APPLE_PAY' });
  await expect(page.locator('[data-card]')).toHaveCount(0);
  await execute(page);
  await expect(done(page)).toContainText('Apple Pay', { timeout: 12_000 });
});

test('US-102 main: the sheet shows amount, card and log, and cannot be closed', async ({ page }) => {
  await pay(page, { card: 'AMEX_0005' });
  await expect(sheet(page)).toContainText('Processing payment…');
  await expect(sheet(page)).toContainText('Charging $30.55 to Amex •••• 0005');
  await expect(sheet(page).locator('.log-line')).toContainText([/\[INIT\]Order MX-\d+ staged\. Commit #[0-9a-f]{7} signed\./, '[PAYMENT]Handshake with payment gateway (simulated)…']);
  await expect(sheet(page).locator('.icon-btn')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  await expect(sheet(page)).toContainText('Processing payment…');
  await expect(sheet(page).getByRole('button', { name: 'Cancel order' })).toBeDisabled();
});

test('US-102 error: after a reload the payment goes on and the tracking page follows it', async ({ page }) => {
  await pay(page, { card: 'AMEX_0005' });
  await page.reload();
  await page.locator('.app-header [data-nav=track]').click();
  await expect(page.locator('.notice')).toContainText('Processing payment…');
  await expect(page.locator('.notice').getByRole('button')).toHaveCount(0);
  await expect(page.locator('.notice')).toContainText('Payment gateway timed out', { timeout: 15_000 });
});

test('US-103 main: a paid order goes to the kitchen and the cart is empty', async ({ page }) => {
  await pay(page, { card: 'MASTERCARD_4444' });
  await expect(done(page)).toContainText('DEPLOYMENT SUCCESSFUL // 200 OK', { timeout: 12_000 });
  await expect(sheet(page)).toHaveCount(0);
  await expect(done(page).locator('.log-line')).toContainText([/\[PAYMENT\]Payment confirmed\. TxID txn_sim_[0-9a-f]{12}$/, /\[KITCHEN\]Order queued at position \d+\./]);
  await cartItems(page, 0);
});

test('US-103 error: going back to the checkout after paying cannot order again', async ({ page }) => {
  await pay(page);
  await done(page).getByRole('link', { name: 'Track this order' }).click({ timeout: 12_000 });
  await expect(page).toHaveURL(/p\/track\//);
  await page.goBack();
  await expect(page).toHaveURL(/p\/menu/, { timeout: 12_000 });
  await expect(page.locator('.toast', { hasText: 'MANIFEST.LOCK is empty.' })).toBeVisible();
});

test('US-104 main: a declined card says why and offers another payment', async ({ page }) => {
  await pay(page, { card: 'VISA_0002' });
  await failed(page, 1);
  await expect(sheet(page)).toContainText('ERROR 402 // PAYMENT_FAILED');
  await expect(sheet(page).getByRole('alert')).toContainText('Card declined by issuer. Attempt 1 of 3 failed. Choose a payment method and retry, or cancel the order. Your manifest is unchanged.');
  await expect(sheet(page).locator('.log-line').last()).toContainText('[PAYMENT]ERROR 402: Card declined by issuer. Attempt 1 of 3.');
  await expect(option(page, 'VISA_0002')).toHaveAttribute('aria-checked', 'true');
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/p\/track\//);
  await expect(page.locator('.notice')).toContainText('PAYMENT_FAILED //');
  await cartItems(page, 2);
});

test('US-104 error: insufficient funds', async ({ page }) => {
  await pay(page, { card: 'VISA_9995' });
  await failed(page, 1);
  await expect(sheet(page).getByRole('alert')).toContainText('Insufficient funds. Attempt 1 of 3 failed.');
});

test('US-105 main: a gateway that does not answer takes the longer time, 5 seconds at speed 2', async ({ page }) => {
  await pay(page, { card: 'AMEX_0005' });
  const start = Date.now();
  await failed(page, 1);
  const seconds = (Date.now() - start) / 1000;
  expect(seconds).toBeGreaterThan(3.5);
  expect(seconds).toBeLessThan(9);
  await expect(sheet(page).getByRole('alert')).toContainText('Payment gateway timed out. Attempt 1 of 3 failed.');
});

test('US-106 main: a retry with Apple Pay completes the same order', async ({ page }) => {
  await pay(page, { card: 'VISA_0002' });
  await failed(page, 1);
  const order = await number(page);
  await option(page, 'APPLE_PAY').click();
  await sheet(page).getByRole('button', { name: 'Retry payment $30.55' }).dblclick();
  await expect(sheet(page).locator('.log-line', { hasText: 'Retrying payment' })).toHaveText(/\[PAYMENT\]Retrying payment \(attempt 2 of 3\)…/);
  await expect(done(page)).toContainText(`order ${order}`, { timeout: 12_000 });
  await expect(done(page)).toContainText('PAID // $30.55');
});

test('US-106 error: two tabs cannot pay at the same time', async ({ page, context }) => {
  await pay(page, { card: 'VISA_0002' });
  await failed(page, 1);
  const other = await context.newPage();
  await open(other, '/p/track');
  await other.locator('.app-header [data-nav=track]').click();
  await other.getByRole('button', { name: 'Retry payment' }).click();
  await failed(other, 1);
  // The second tab does not hear of the first attempt until its own request.
  await other.route('**/xas/', async route => { if (route.request().postData().includes('ACT_RetryPayment') || !/PollOrder|PollSession/.test(route.request().postData())) await route.continue(); });
  await retry(page, 'AMEX_0005');
  await expect(sheet(page)).toContainText('Processing payment…');
  await sheet(other).getByRole('button', { name: /^Retry payment/ }).click();
  await expect(other.locator('.toast')).toContainText('A payment attempt is already processing.');
  await other.unrouteAll({ behavior: 'ignoreErrors' });
});

test('US-107 main: the third failure rolls the order back; the next checkout is a new order', async ({ page }) => {
  await pay(page, { card: 'VISA_0002' });
  const first = await number(page);
  await failed(page, 1);
  await retry(page, 'VISA_0002');
  await failed(page, 2);
  await retry(page, 'VISA_9995');
  await expect(sheet(page)).toContainText('ROLLED_BACK // payment failed 3 times', { timeout: 12_000 });
  await expect(sheet(page).locator('.log-line').last()).toContainText('[ROLLBACK]Order rolled back: payment failed 3 times.');
  await expect(sheet(page).getByRole('button', { name: /Retry/ })).toHaveCount(0);
  await expect(sheet(page)).not.toContainText(/refund/i);
  await sheet(page).getByRole('link', { name: 'Back to manifest' }).click();
  await expect(page.locator('.drawer .cline')).toHaveCount(2);
  await page.locator('.drawer').getByRole('link', { name: 'Go to checkout' }).click();
  await expect(page.locator('.drawer')).toHaveCount(0);
  await execute(page);
  await expect(sheet(page)).toBeVisible();
  expect(await number(page)).not.toBe(first);
});

test('US-108 main: cancelling a failed payment goes back to the unchanged cart', async ({ page }) => {
  await pay(page, { card: 'VISA_0002' });
  await failed(page, 1);
  const order = await number(page);
  await sheet(page).getByRole('button', { name: 'Cancel order' }).click();
  const dialog = page.locator('.modal.dialog');
  await expect(dialog).toContainText(`Cancel order ${order}?`);
  await expect(dialog).toContainText('Nothing has been charged. Your manifest stays as it is.');
  await dialog.getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.locator('.toast')).toContainText(`Order ${order} cancelled. Nothing was charged.`);
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator('.drawer .cline')).toHaveCount(2);
});

test('US-110 main: the confirmation has every reference of the order', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await pay(page, { zip: '94105' });
  await expect(done(page)).toBeVisible({ timeout: 12_000 });
  for (const text of [/DEPLOYMENT_HASH:#[0-9a-f]{7}/, /order MX-\d+/, /TxID txn_sim_[0-9a-f]{12}/, 'Visa •••• 4242', 'Oven assigned when baking starts', /2\/2 ovens online · thermal load \d+%/, /Delivered at about \d\d:\d\d/,
    'You can also find it with your order number and email', 'We use your email only to let you look up this order. No emails are sent in this demo.']) await expect(done(page)).toContainText(text);
  // 347 seconds at speed 1, so 174 at speed 2; a full kitchen adds the rest of a bake.
  const [minutes, seconds] = (await done(page).locator('[data-left]').innerText()).split(':').map(Number);
  expect(minutes * 60 + seconds).toBeGreaterThan(165);
  expect(minutes * 60 + seconds).toBeLessThan(225);
  await done(page).getByRole('button', { name: 'Copy commit hash' }).click();
  await expect(page.locator('.toast')).toContainText('Copied to clipboard.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^#[0-9a-f]{7}$/);
  await done(page).getByRole('button', { name: 'Copy tracking link' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(new RegExp(`^${BASE}/p/track/[\\w-]{32}$`));
});

test('US-110 error: the confirmation is shown once', async ({ page }) => {
  await pay(page);
  await expect(done(page)).toBeVisible({ timeout: 12_000 });
  await done(page).getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { name: 'DEPLOYMENT_STATUS' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'DEPLOYMENT_STATUS' })).toBeVisible();
  await expect(done(page)).toHaveCount(0);
});

test('US-111 main: cancelling a paid order gives all the money back', async ({ page }) => {
  await pay(page);
  await done(page).getByRole('link', { name: 'Track this order' }).click({ timeout: 12_000 });
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.locator('.modal.dialog').getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.locator('.notice.error')).toContainText('You cancelled it. Refund of $30.55 issued to Visa •••• 4242 (simulated).');
});

test('US-111 error: no refund for an order that was not paid', async ({ page }) => {
  await pay(page, { card: 'VISA_0002' });
  await failed(page, 1);
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.locator('.modal.dialog').getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.locator('.notice.error')).toContainText('This order was rolled back. You cancelled it.');
  await expect(page.locator('.page')).not.toContainText(/refund/i);
});

test('US-112 main: the same card always gives the same answer', async ({ page }) => {
  await pay(page, { card: 'VISA_0002' });
  await failed(page, 1);
  await retry(page, 'VISA_0002');
  await failed(page, 2);
  await expect(sheet(page).getByRole('alert')).toContainText('Card declined by issuer.');
  await retry(page, 'GOOGLE_PAY');
  await expect(done(page)).toContainText('Google Pay', { timeout: 12_000 });
});

test('US-113 main: retry and cancel from the tracking page', async ({ page }) => {
  await pay(page, { card: 'VISA_0002' });
  await failed(page, 1);
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  const banner = page.locator('.page .notice.error');
  await expect(banner).toContainText('PAYMENT_FAILED // Card declined by issuer. Retry the payment or cancel the order.');
  await banner.getByRole('button', { name: 'Retry payment' }).click();
  await failed(page, 1);
  await retry(page, 'VISA_9995');
  await failed(page, 2);
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await expect(banner).toContainText('Insufficient funds');
  await expect(sheet(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.locator('.modal.dialog').getByRole('button', { name: 'Cancel order' }).click();
  await expect(banner).toContainText('ROLLED_BACK — This order was rolled back.');
  await expect(page).toHaveURL(/p\/track\//);
});

test('US-113 error: while a payment is processing the tracking page offers no action', async ({ page, context }) => {
  await pay(page, { card: 'AMEX_0005' }); // takes 5 seconds at speed 2
  const other = await context.newPage();
  await open(other, `/p/track/${await number(page)}`);
  await expect(other.locator('.page .notice')).toContainText('Processing payment…');
  await expect(other.locator('.page').getByRole('button', { name: /Retry payment|Cancel order/ })).toHaveCount(0);
});

// Without an answer of the server nothing is charged and nothing is lost.
test('Lost connection while executing: a message, and the next try works', async ({ page, context }) => {
  await checkout(page, EXAMPLE_B);
  await context.setOffline(true);
  await execute(page);
  await expect(page.locator('.toast.error')).toContainText('Could not execute the order. Nothing was charged. Please try again.');
  await context.setOffline(false);
  await execute(page);
  await expect(done(page)).toBeVisible({ timeout: 15_000 });
});
