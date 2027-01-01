// EP-07 Tracking: finding an order, what its page shows, and who may see it. The long journeys are in a-tracking-delivery and a-tracking-pickup.
const { test, expect, open, endSession, BASE, PHONE, SCREENS } = require('./app');
const { track, status, lookup, checkout, execute, coupon, fillCart, fillForm } = require('./orders');

const DRINK_AND_SIDE = [{ code: 'DR-01' }, { code: 'SD-01', quantity: 2 }];
const find = async (page, number, email) => { await open(page, SCREENS.track); await lookup(page, number, email); await expect(page.locator('.trk-head')).toContainText(number); };
const log = page => page.locator('.logbox');
const notFound = page => page.getByRole('heading', { name: /404/ });

test('US-121 main: the tracking link shows the order in another browser', async ({ page, browser }) => {
  const path = await track(page, DRINK_AND_SIDE);
  const head = page.locator('.trk-head');
  await expect(head.getByRole('heading', { level: 1 })).toHaveText('DEPLOYMENT_STATUS');
  await expect(head).toContainText(/ORDER: MX-\d{4} \| COMMIT: #[0-9a-f]{7} \| PLACED: \d{4}-\d\d-\d\d \d\d:\d\d \| DELIVERY/);
  await expect(head).toContainText(/QUEUED\s*Order received|BAKING\s*In the oven/);
  const number = (await head.textContent()).match(/MX-\d+/)[0];
  const other = await (await browser.newContext({ baseURL: BASE })).newPage();
  await open(other, path);
  await expect(other.locator('.trk-head')).toContainText(number);
  await expect(other.locator('.scr-09')).not.toContainText('taylor.brooks@example.com');
  await endSession(other);
});

test('US-121 error: nobody opens the order of someone else with its number', async ({ page, browser }) => {
  await track(page, DRINK_AND_SIDE);
  const number = (await page.locator('.trk-head').textContent()).match(/MX-\d+/)[0];
  const other = await (await browser.newContext({ baseURL: BASE })).newPage();
  const answers = [];
  other.on('response', async r => { if (r.url().includes('/xas/')) answers.push(await r.text().catch(() => '')); });
  for (const path of [number, number.slice(3), 'MX-1040']) {
    await open(other, `/p/track/${path}`);
    await expect(notFound(other)).toBeVisible();
    await expect(other.locator('.trk-head')).toHaveCount(0);
  }
  expect(answers.join('')).not.toMatch(/2290 Mission Street|Langton|Taylor|@example\.com|txn_sim_/);
  await endSession(other);
  await open(page, `/p/track/${number}`); // the guest who placed it may use the number
  await expect(page.locator('.trk-head')).toContainText(number);
});

test('US-122 error: no stage is reached while the payment failed', async ({ page }) => {
  await checkout(page, DRINK_AND_SIDE, { card: 'VISA_0002' });
  await execute(page);
  await expect(page.locator('.modal.sheet').getByRole('alert')).toBeVisible({ timeout: 15_000 });
  await page.locator('.modal.sheet').getByRole('button', { name: 'Close' }).click();
  await status(page, 'PAYMENT_FAILED');
  await expect(page.locator('.pipe-step')).toHaveCount(5);
  await expect(page.locator('.pipe-step.done, .pipe-step.current')).toHaveCount(0);
  await expect(page.locator('.page').getByRole('alert')).toContainText(/PAYMENT_FAILED \/\/.*This order will be rolled back automatically at \d\d:\d\d if not paid\./);
});

test('US-123 main: the log is written like a build log and follows its newest line', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await track(page, [{ code: 'PZ-01', size: 'LARGE' }]);
  await expect(log(page).locator('.log-line')).toContainText([/^\[\d\d:\d\d:\d\d\]\[INIT\]Order MX-\d+ staged\. Commit #/, /\[PAYMENT\]Handshake/, /\[PAYMENT\]Payment confirmed/, /\[KITCHEN\]Order queued at position \d+\./]);
  await expect(page.getByText('bash — track.log')).toBeVisible();
  // A short pane, so that there is something to scroll.
  await page.addStyleTag({ content: '.logbox { max-height: 70px !important; overflow-y: auto !important; }' });
  const atEnd = () => log(page).evaluate(box => box.scrollTop + box.clientHeight >= box.scrollHeight - 8);
  await log(page).evaluate(box => { box.scrollTop = box.scrollHeight; });
  await log(page).evaluate(box => { box.firstElementChild.insertAdjacentHTML('beforeend', '<div class="log-line">a new line</div>'); });
  await expect.poll(atEnd).toBe(true);
  await log(page).evaluate(box => { box.scrollTop = 0; });
  await page.waitForTimeout(400);
  await log(page).evaluate(box => { box.firstElementChild.insertAdjacentHTML('beforeend', '<div class="log-line">another line</div>'); });
  const more = page.getByRole('button', { name: 'new lines' });
  await expect(more).toBeVisible();
  expect(await atEnd()).toBe(false);
  await more.click();
  await expect.poll(atEnd).toBe(true);
  await expect(more).toBeHidden();
});

test('US-123 error, US-131 main: an order that the store cancelled says so, without internal lines', async ({ page }) => {
  await find(page, 'MX-1025', 'kevin.nguyen@example.net');
  await expect(log(page)).toContainText('[ROLLBACK]Order cancelled by the store. Refund issued.');
  await expect(log(page)).toContainText('[OVEN]Entered OVEN_01 at 850°F. Bake timer 01:30.');
  await expect(log(page)).not.toContainText('OPS');
  await expect(log(page)).not.toContainText('demo.manager');
  await expect(page.getByRole('status')).toContainText('ROLLED_BACK — This order was rolled back. The store cancelled it. Reason: Customer called the store: wrong delivery address, will order again');
  await expect(page.getByRole('status')).toContainText('$58.08');
  await expect(page.locator('.pipe-step.current.failed')).toContainText('2. BAKING');
  await expect(page.getByRole('button', { name: 'Cancel order' })).toHaveCount(0);
});

test('US-125 main: the time left counts down every second', async ({ page }) => {
  await track(page, DRINK_AND_SIDE);
  const eta = page.locator('.eta-row .t-price-lg'), values = new Set();
  await expect(page.locator('.eta-row')).toContainText(/ESTIMATED_ETA\s*\d\d:\d\d\s*~\d\d:\d\d · demo time/);
  for (let n = 0; n < 12; n++) { values.add(await eta.innerText()); await page.waitForTimeout(350); }
  expect(values.size).toBeGreaterThanOrEqual(4);
});

test('US-128 main: the summary has lines, amounts, payment and address', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1100 }); // the whole summary next to the form
  await fillCart(page, [{ code: 'PZ-05', size: 'LARGE', extras: ['EX-21'] }, { code: 'PZ-04', size: 'LARGE' }, { code: 'DR-01', quantity: 2 }]);
  await coupon(page, 'GITHUB_STUDENT');
  await open(page, SCREENS.checkout);
  await expect(page.locator('#total')).toBeVisible();
  await fillForm(page);
  await expect(page.locator('.field-ok')).toBeVisible();
  const total = await page.locator('#total').innerText();
  await execute(page);
  await page.locator('.modal.wide').getByRole('link', { name: 'Track this order' }).click({ timeout: 20_000 });
  const summary = page.getByRole('region', { name: 'Order configuration' });
  await expect(summary.locator('.ord-line')).toHaveCount(3);
  await expect(summary.locator('.ord-line').first()).toContainText(/1×.*Large 14".*\+ .*\$\d+\.\d\d/);
  for (const label of ['SUBTOTAL_PAYLOAD', 'DISCOUNT (GITHUB_STUDENT)', 'PIPELINE_TRANSIT_FEE', 'SALES_TAX', 'COURIER_TIP']) await expect(summary).toContainText(label);
  await expect(summary.locator('.sum-total')).toContainText(total);
  await expect(summary).toContainText('Visa •••• 4242 · PAID');
  await expect(summary).toContainText('2290 Mission Street, Apt 5');
  await expect(summary.getByRole('button', { name: 'View receipt' })).toBeVisible();
});

test('US-129 main: a queued order is rolled back after a question', async ({ page }) => {
  await track(page, DRINK_AND_SIDE);
  const rollback = page.getByRole('button', { name: 'Cancel order' }), dialog = page.locator('.modal.dialog');
  await rollback.click();
  await expect(dialog).toContainText(/Rollback order MX-\d+\?/);
  await expect(dialog).toContainText(/\$\d+\.\d\d will be refunded to Visa •••• 4242 \(simulated\)\./);
  await dialog.getByRole('button', { name: 'Keep order' }).click();
  await expect(dialog).toHaveCount(0);
  await status(page, /QUEUED|BAKING/);
  await rollback.click();
  await dialog.getByRole('button', { name: 'Cancel order' }).click();
  await status(page, 'ROLLED_BACK');
  await expect(page.locator('.page').getByRole('status')).toContainText('You cancelled it.');
  await expect(log(page)).toContainText('[ROLLBACK]Order rolled back by customer. Refund issued.');
});

test('US-129 error: baking starts while the question is open', async ({ page }) => {
  test.setTimeout(330_000);
  await track(page, [{ code: 'PZ-01', size: 'LARGE' }]);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  const dialog = page.locator('.modal.dialog');
  await expect(dialog).toBeVisible();
  await expect(page.locator('.trk-head .badge')).toContainText('BAKING', { timeout: 300_000 });
  await dialog.getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.locator('.toast')).toContainText('ROLLBACK REJECTED — your order is already in the oven.');
  await status(page, 'BAKING');
});

test('US-133 main: an order is found by number and email, however they are typed', async ({ page }) => {
  for (const [number, email] of [['MX-1001', 'jordan.lee@example.com'], [' mx-1001 ', ' Jordan.Lee@Example.com '], ['1001', 'JORDAN.LEE@EXAMPLE.COM']]) {
    await open(page, SCREENS.track);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('git log --grep');
    await lookup(page, number, email);
    await expect(page.locator('.trk-head')).toContainText('MX-1001');
  }
});

test('US-133 error: the same answer for a wrong number and a wrong email; empty fields are not looked up', async ({ page }) => {
  await open(page, SCREENS.track);
  await lookup(page, '', '');
  await expect(page.locator('.field-error')).toHaveText(['ORDER_NUMBER is required', 'CONTACT_EMAIL is required']);
  await expect(page.getByLabel('ORDER_NUMBER')).toBeFocused();
  await lookup(page, 'MX-1001', 'someone.else@example.com');
  await expect(page.locator('.page').getByRole('alert')).toContainText('No order matches MX-1001 and this email. Check both values and try again.');
  await lookup(page, 'MX-9999', 'jordan.lee@example.com');
  await expect(page.locator('.page').getByRole('alert')).toContainText('No order matches MX-9999 and this email. Check both values and try again.');
});

test('US-134 main: an altered link shows no order and two ways on', async ({ page }) => {
  const path = await track(page, DRINK_AND_SIDE);
  const altered = path.slice(0, -1) + (path.endsWith('a') ? 'b' : 'a');
  await open(page, altered);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ERROR 404 // DEPLOYMENT_NOT_FOUND');
  await expect(page.locator('.scr-09')).toContainText('This tracking link is invalid, or the order no longer exists (the demo may have been reset).');
  await expect(page.locator('.scr-09')).not.toContainText(/MX-\d/);
  await page.getByRole('link', { name: 'RETURN_TO_MAIN' }).click();
  await expect(page).toHaveURL(/p\/home/);
  await open(page, altered);
  await page.getByRole('link', { name: 'Find my order' }).click();
  await expect(page.getByLabel('ORDER_NUMBER')).toBeVisible();
});

test('US-135 US-003 main: ./track.log and the Trace tab open the order that was opened last, in any status', async ({ page }) => {
  await find(page, 'MX-1001');
  await find(page, 'MX-1009');
  await open(page, SCREENS.menu);
  await page.getByRole('link', { name: './track.log' }).first().click();
  await expect(page.locator('.trk-head')).toContainText('MX-1009');
  await find(page, 'MX-1001');
  await page.setViewportSize(PHONE);
  await open(page, SCREENS.menu);
  await page.locator('.bottom-nav').getByText('Trace').click();
  await expect(page.locator('.trk-head')).toContainText('MX-1001');
});

test('US-135 error: without an order ./track.log opens the lookup', async ({ page }) => {
  await open(page, SCREENS.menu);
  await page.getByRole('link', { name: './track.log' }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('git log --grep');
});

test('US-136 main: the sixth wrong lookup is refused, also with the right email', async ({ page }) => {
  await open(page, SCREENS.track);
  for (let n = 1; n <= 5; n++) {
    await lookup(page, `MX-900${n}`);
    await expect(page.locator('.page').getByRole('alert')).toContainText(`No order matches MX-900${n}`);
  }
  await lookup(page, 'MX-1001');
  await expect(page.locator('.page').getByRole('alert')).toContainText('Too many attempts. Try again in 10 minutes.');
  await expect(page).toHaveURL(/p\/track$/);
});

test('US-137 main: a completed order offers the receipt and nothing that changes it', async ({ page }) => {
  await find(page, 'MX-1001');
  await status(page, 'DEPLOYED');
  await expect(page.locator('.pipe-step.done')).toHaveCount(5);
  await expect(page.getByRole('status')).toContainText('DEPLOYED // Delivered at 20:19. Enjoy your build!');
  await expect(log(page).locator('.log-line').last()).toContainText('[DEPLOY]Delivered. Enjoy your build!');
  await expect(page.locator('.trk').getByRole('button')).toHaveText([/View receipt/]);
  await expect(page.locator('.eta-row')).toHaveCount(0);
});

test('US-024 US-002 main: the home page and the sidebar show the order in progress', async ({ page }) => {
  await track(page, DRINK_AND_SIDE);
  const number = (await page.locator('.trk-head').textContent()).match(/MX-\d+/)[0];
  await open(page);
  const panel = page.locator('#active-order');
  await expect(panel).toContainText(`Live Build Status: Order ${number}`);
  await expect(panel.locator('[aria-current=step]')).toContainText(/QUEUED|BAKING/);
  await expect(panel).toContainText(/Est\. completion: ~\d\d:\d\d/);
  await expect(panel.locator('.log-line')).toHaveCount(3);
  const sidebar = page.getByRole('complementary', { name: 'Project Explorer' });
  await sidebar.getByRole('button', { name: 'Active_Deployments' }).click();
  await expect(sidebar.getByRole('link', { name: new RegExp(number) })).toContainText(/QUEUED|BAKING/);
  await panel.getByRole('link', { name: 'Track this order' }).click();
  await expect(page.locator('.trk-head')).toContainText(number);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.locator('.modal.dialog').getByRole('button', { name: 'Cancel order' }).click();
  await status(page, 'ROLLED_BACK');
  await open(page);
  await expect(page.locator('.kpi')).toHaveCount(4);
  await expect(panel.locator('a')).toHaveCount(0);
});

test('US-024 error: an order that was only looked up is not on the home page', async ({ page }) => {
  await find(page, 'MX-1040');
  await open(page);
  await expect(page.locator('.kpi')).toHaveCount(4);
  await expect(page.locator('#active-order a')).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: 'Project Explorer' })).not.toContainText('Active_Deployments');
});
