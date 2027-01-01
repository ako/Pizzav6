const { test, expect, open, SPEED } = require('./app');
const { EXAMPLE_A, EXAMPLE_B, EXAMPLE_D, GUEST, fillCart, fillForm, checkout, choose, execute, coupon, amount } = require('./orders');

const ROOT = [{ code: 'PZ-01' }];
const total = page => page.locator('#total');
const sheet = page => page.locator('.modal.sheet');
const openCheckout = async page => { await open(page, '/p/checkout'); await expect(total(page)).toBeVisible(); };

test('US-081 main: pickup drops address, tip and fee; switching back keeps what was entered', async ({ page }) => {
  await fillCart(page, EXAMPLE_B);
  await coupon(page, 'GITHUB_STUDENT');
  await openCheckout(page);
  await expect(page.locator('[data-type=DELIVERY]')).toHaveAttribute('aria-checked', 'true');
  await expect(total(page)).toHaveText('$26.58');
  await fillForm(page);
  await choose(page, 'tip', 'TWENTY');
  await choose(page, 'type', 'PICKUP');
  await expect(page.getByText("'pickup'")).toBeVisible();
  await expect(page.locator('#f-line1')).toHaveCount(0);
  await expect(page.locator('[data-tip]')).toHaveCount(0);
  await expect(total(page)).toHaveText('$19.85');
  await choose(page, 'type', 'DELIVERY');
  await expect(page.locator('#f-line1')).toHaveValue(GUEST.line1);
  await expect(page.locator('#f-zip')).toHaveValue(GUEST.zip);
  await expect(page.locator('[data-tip=TWENTY]')).toHaveAttribute('aria-checked', 'true');
});

test('US-082 main: the address fields with their limits; the state becomes capitals', async ({ page }) => {
  await fillCart(page, ROOT);
  await openCheckout(page);
  for (const [id, label, max] of [['line1', 'ADDRESS_LINE_1', 80], ['line2', 'ADDRESS_LINE_2', 80], ['city', 'CITY', 40], ['state', 'STATE', 2], ['zip', 'ZIP_CODE', 5], ['notes', 'DELIVERY_NOTES', 140]]) {
    await expect(page.locator('label', { hasText: label })).toBeVisible();
    await expect(page.locator(`#f-${id}`)).toHaveAttribute('maxlength', String(max));
  }
  await expect(page.locator('#f-city')).toHaveValue('San Francisco');
  await page.locator('#f-line1').pressSequentially('x'.repeat(85), { delay: 0 });
  await expect(page.locator('#f-line1')).toHaveValue('x'.repeat(80));
  await page.locator('#f-state').fill('ca');
  await page.locator('#f-city').focus();
  await expect(page.locator('#f-state')).toHaveValue('CA');
});

test('US-082 error: an empty line, a short ZIP code and a wrong state are refused', async ({ page }) => {
  await checkout(page, EXAMPLE_B, { line1: '   ', zip: '9410', state: 'C1' });
  await execute(page);
  await expect(page.locator('#e-line1')).toContainText('ADDRESS_LINE_1 is required');
  await expect(page.locator('#e-zip')).toContainText('ZIP_CODE must be 5 digits');
  await expect(page.locator('#e-state')).toContainText('STATE must be a 2-letter state code');
  await expect(sheet(page)).toHaveCount(0);
});

test('US-083 main: a ZIP code in the zone shows its neighborhood and distance', async ({ page }) => {
  await fillCart(page, ROOT);
  await openCheckout(page);
  await page.locator('#f-zip').fill('94105');
  await expect(page.locator('.field-ok')).toContainText('ZONE_OK');
  await expect(page.locator('.field-ok')).toContainText('Rincon Hill / Financial District · 2.8 mi');
  await page.locator('#f-zip').fill('94110');
  await expect(page.locator('.field-ok')).toContainText('Mission · 0.8 mi');
});

test('US-083 error: outside the zone names the served ZIP codes and offers pickup', async ({ page }) => {
  await checkout(page, EXAMPLE_B, { zip: '94121' });
  const notice = page.locator('.notice.error', { hasText: 'ZIP 94121 is outside our delivery zone.' });
  await expect(notice).toContainText('94102, 94103, 94105, 94107, 94110, 94114, 94117, 94158');
  await execute(page);
  await expect(page.locator('.co-right')).toContainText('Choose an address inside the delivery zone, or switch to pickup.');
  await expect(sheet(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Switch to pickup' }).click();
  await expect(page.locator('[data-type=PICKUP]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.notice.error')).toHaveCount(0);
});

test('US-085 main: the contact details start empty; a phone number gets its usual form', async ({ page }) => {
  await fillCart(page, ROOT);
  await openCheckout(page);
  for (const id of ['name', 'email', 'phone']) { await expect(page.locator(`#f-${id}`)).toHaveValue(''); await expect(page.locator(`#f-${id}`)).toHaveAttribute('aria-required', 'true'); }
  for (const typed of ['415 555 0199', '+1 (415) 555-0199']) {
    await page.locator('#f-phone').fill(typed);
    await page.locator('#f-name').focus();
    await expect(page.locator('#f-phone')).toHaveValue('(415) 555-0199');
  }
  await expect(page.getByText('You can find this order later with the order number and this email.')).toBeVisible();
});

test('US-085 error: a wrong phone number and email are refused', async ({ page }) => {
  await checkout(page, EXAMPLE_B, { phone: '555-01', email: 'taylor@' });
  await execute(page);
  await expect(page.locator('#e-phone')).toContainText('CONTACT_PHONE must be a 10-digit US phone number');
  await expect(page.locator('#e-email')).toContainText('CONTACT_EMAIL is not a valid email address');
  await expect(sheet(page)).toHaveCount(0);
});

test('US-086 main: tips of example A, 15 % is chosen', async ({ page }) => {
  await fillCart(page, EXAMPLE_A);
  await openCheckout(page);
  await expect(page.locator('[data-tip=FIFTEEN]')).toHaveAttribute('aria-checked', 'true');
  for (const [option, tip, sum] of [['NONE', '$0.00', '$60.29'], ['TEN', '$5.55', '$65.84'], ['FIFTEEN', '$8.33', '$68.62'], ['TWENTY', '$11.10', '$71.39']]) {
    await expect(page.locator(`[data-tip=${option}]`)).toContainText(tip);
    await choose(page, 'tip', option);
    await expect(total(page)).toHaveText(sum);
  }
});

test('US-087 main: the summary of example B shows every amount', async ({ page }) => {
  await fillCart(page, EXAMPLE_B);
  await coupon(page, 'GITHUB_STUDENT');
  await openCheckout(page);
  await expect(page.locator('.sum-line')).toHaveText([/1×The Root PizzaMedium 12"\$14\.99/, /1×Garlic Knot Loop.*\$6\.50/]);
  for (const [label, value] of [['SUBTOTAL_PAYLOAD', '$21.49'], ['DISCOUNT (GITHUB_STUDENT)', '−$3.22'], ['PIPELINE_TRANSIT_FEE', '$3.99'], ['SALES_TAX (8.625%)', '$1.58'], ['COURIER_TIP (15%)', '$2.74']]) await expect(amount(page, label)).toHaveText(value);
  await expect(total(page)).toHaveText('$26.58');
});

test('US-087 error: example D for pickup has no discount, fee or tip', async ({ page }) => {
  await fillCart(page, EXAMPLE_D);
  await openCheckout(page);
  await choose(page, 'type', 'PICKUP');
  await expect(amount(page, 'SUBTOTAL_PAYLOAD')).toHaveText('$18.74');
  await expect(amount(page, 'SALES_TAX')).toHaveText('$1.62');
  await expect(page.locator('.co-right .sum-row')).toHaveCount(2);
  await expect(total(page)).toHaveText('$20.36');
});

test('US-088 main: the delivery fee, and why it is free', async ({ page }) => {
  await fillCart(page, EXAMPLE_B);
  await openCheckout(page);
  await expect(amount(page, 'PIPELINE_TRANSIT_FEE')).toHaveText('$3.99');
  await fillCart(page, [{ code: 'PZ-04', size: 'LARGE' }]);
  await openCheckout(page);
  await expect(amount(page, 'PIPELINE_TRANSIT_FEE')).toContainText(/\$0\.00\sFREE_DISPATCH/);
  await expect(page.getByTitle('Delivery is free from $40.00')).toBeVisible();
});

test('US-089 main: pickup has no minimum', async ({ page }) => {
  await fillCart(page, ROOT);
  await openCheckout(page);
  await choose(page, 'type', 'PICKUP');
  await expect(total(page)).toHaveText('$16.28');
  await fillForm(page);
  await execute(page);
  await expect(sheet(page)).toContainText(/MX-\d+/);
});

test('US-089 error: delivery below $15.00 is blocked', async ({ page }) => {
  await checkout(page, ROOT);
  await expect(page.locator('.notice.warn')).toContainText('Delivery requires a subtotal of $15.00. Add $0.01 more or choose pickup.');
  await execute(page);
  await expect(page.locator('.notice.warn')).toBeFocused();
  await expect(sheet(page)).toHaveCount(0);
});

test('US-091 main: example A becomes one order; the cart stays until it is paid', async ({ page }) => {
  await checkout(page, EXAMPLE_A, { zip: '94105' });
  const button = page.locator('[data-exec]:visible');
  await expect(button).toHaveAccessibleName('Place order and pay $68.62');
  await expect(button).toContainText('Execute Order --force');
  await expect(button).toContainText('$68.62');
  await button.click();
  await expect(sheet(page)).toContainText(/MX-\d+/);
  await expect(page.locator('.app-header [data-cart]')).toHaveAttribute('aria-label', 'Cart, 4 items');
});

test('US-091 error: every mistake is shown, the focus is on the first, nothing is ordered', async ({ page }) => {
  await fillCart(page, EXAMPLE_B);
  await openCheckout(page);
  await execute(page);
  await expect(page.locator('.notice.error')).toContainText('Lint failed: 5 env variables need attention.');
  for (const id of ['line1', 'zip', 'name', 'email', 'phone']) await expect(page.locator(`#e-${id}`)).toContainText('is required');
  await expect(page.locator('#f-line1')).toBeFocused();
  await expect(sheet(page)).toHaveCount(0);
});

test('US-091 error: a double click gives one order', async ({ page }) => {
  await checkout(page, EXAMPLE_B);
  const numbers = new Set();
  page.on('response', async r => { if (r.url().endsWith('/xas/')) for (const [, n] of (await r.text().catch(() => '')).matchAll(/"OrderNumber":\{[^}]*"value":"(MX-\d+)"/g)) numbers.add(n); });
  await page.locator('[data-exec]:visible').dblclick();
  await expect(sheet(page)).toHaveCount(1);
  await page.waitForTimeout(1000);
  await expect(sheet(page)).toHaveCount(1);
  expect(numbers.size).toBe(1);
});

test('US-092 main: checkout with an empty cart goes to the menu', async ({ page }) => {
  await open(page, '/p/checkout');
  await expect(page).toHaveURL(/p\/menu\/PIZZAS/);
  await expect(page.locator('.toast')).toContainText('MANIFEST.LOCK is empty. Import a module first.');
});

test('US-093 main: pickup shows the store and when the order is ready', async ({ page }) => {
  await fillCart(page, ROOT);
  await openCheckout(page);
  await choose(page, 'type', 'PICKUP');
  const store = page.locator('.panel', { hasText: 'Pickup location' });
  await expect(store.locator('.code')).toHaveText(/[^}]};$/);
  for (const text of ['Git Pizza MxDev — Mission Kitchen', '2140 Folsom Street, San Francisco, CA 94110', '(415) 555-0142']) await expect(store).toContainText(text);
  const ready = new Date(Date.now() + 140_000 / SPEED).toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit' });
  const before = new Date(Date.now() + 140_000 / SPEED - 60_000).toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit' });
  await expect(store).toContainText(new RegExp(`Ready at ~(${ready}|${before}), about ${SPEED === 2 ? '01:10' : '02:20'} min after payment`));
});

test('US-093 error: pickup still needs the contact details', async ({ page }) => {
  await fillCart(page, ROOT);
  await openCheckout(page);
  await choose(page, 'type', 'PICKUP');
  await execute(page);
  await expect(page.locator('.notice.error')).toContainText('3 env variables');
  await expect(page.locator('#f-name')).toBeFocused();
});

test('US-094 main: FREE_DISPATCH works for delivery and is shown read-only', async ({ page }) => {
  await fillCart(page, EXAMPLE_B);
  await coupon(page, 'FREE_DISPATCH');
  await openCheckout(page);
  const line = page.locator('.co-right [role=status]', { hasText: 'Coupon FREE_DISPATCH:' });
  await expect(line).toBeVisible();
  await expect(amount(page, 'PIPELINE_TRANSIT_FEE')).toContainText(/\$0\.00\sFREE_DISPATCH/);
  await choose(page, 'type', 'PICKUP');
  await expect(line).toContainText('FREE_DISPATCH is valid for delivery orders only');
  await choose(page, 'type', 'DELIVERY');
  await expect(line).not.toContainText('only');
  await expect(amount(page, 'PIPELINE_TRANSIT_FEE')).toContainText('$0.00');
});

test('US-094 error: a coupon that does not apply to pickup does not block the order', async ({ page }) => {
  await fillCart(page, EXAMPLE_B);
  await coupon(page, 'FREE_DISPATCH');
  await openCheckout(page);
  await choose(page, 'type', 'PICKUP');
  await fillForm(page);
  await execute(page);
  await expect(sheet(page)).toContainText(/MX-\d+/);
});

// Products cannot sell out while the app runs (BR-DEMO-03a). The unit test "BR-ORD-03" proves that the server refuses the order
// and names the product; here its answer is put in place of the refusal of an incomplete form, to see what the screen does with it.
test('US-095 main: a product that sold out meanwhile is named, with a link to the cart', async ({ page }) => {
  await checkout(page, EXAMPLE_B, { name: '' });
  await page.route('**/xas/', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/("Message":\{[^}]*"value":)""\}/, '"LinkText":{"value":"Review the cart"},$1"Some modules became unavailable: Lava Exception Cake. Review your manifest."}');
    await route.fulfill({ response, body });
  });
  await execute(page);
  const toast = page.locator('.toast.error');
  await expect(toast).toContainText('Some modules became unavailable: Lava Exception Cake.');
  await expect(sheet(page)).toHaveCount(0);
  await toast.getByRole('link', { name: 'Review the cart' }).click();
  await expect(page.locator('.drawer')).toBeVisible();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('US-097 main: the map shows the destination and its distance', async ({ page }) => {
  await fillCart(page, ROOT);
  await openCheckout(page);
  await expect(page.locator('.map-base')).toHaveAttribute('src', /map-sf-dark\.jpg/);
  await expect(page.locator('.map-pin.store')).toBeVisible();
  await page.locator('#f-zip').fill('94105');
  await expect(page.locator('.map-pin.dest')).toHaveAttribute('title', 'Rincon Hill / Financial District · 2.8 mi');
});

test('US-097 error: no destination outside the zone', async ({ page }) => {
  await fillCart(page, ROOT);
  await openCheckout(page);
  await page.locator('#f-zip').fill('94121');
  await expect(page.locator('.notice.error')).toBeVisible();
  await expect(page.locator('.map-pin.dest')).toHaveCount(0);
});

test('BR-CHK-16 two tabs: a cart changed in one tab is never ordered for the old price in the other', async ({ page, context }) => {
  await checkout(page, EXAMPLE_B);
  const other = await context.newPage();
  await open(other, '/p/cart');
  await other.locator('.cline', { hasText: 'Garlic' }).getByRole('button', { name: 'Increase quantity' }).click();
  await expect(other.locator('.drawer-foot')).toContainText('$27.99');
  await execute(page);
  await expect(page.locator('.toast').or(sheet(page)).first()).toBeVisible();
  if (await sheet(page).count() === 0) await expect(page.locator('.toast')).toContainText('Prices changed since you opened checkout.');
  await expect(amount(page, 'SUBTOTAL_PAYLOAD')).toHaveText('$27.99');
});
