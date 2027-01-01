const { test, expect, open, escape, endSession, PHONE, BASE } = require('./app');

const toast = page => page.locator('.toast');
const line = (page, name) => page.locator('.cline', { hasText: name });
const row = (page, label) => page.locator('.drawer-foot .sum-row', { hasText: label });
const total = page => page.locator('.sum-total .t-price-lg');
const plus = l => l.getByRole('button', { name: 'Increase quantity' });
const minus = l => l.getByRole('button', { name: 'Decrease quantity' });

const add = async (page, category, ...names) => {
  await open(page, `/p/menu/${category}`);
  await expect(page.locator('.dbg-body')).toContainText(/installed|empty/);
  for (const name of names) {
    const count = Number((await page.locator('.dbg-body').textContent()).match(/(\d+) dependenc/)?.[1] || 0);
    await page.locator('.pcard', { hasText: name }).getByRole('button', { name: /^Add / }).click();
    await expect(page.locator('.dbg-body')).toContainText(`${count + 1} dependenc`);
  }
};
const build = async (page, code, { size, extras = [], remove = [], quantity = 1 } = {}) => {
  await open(page, `/p/configure/${code}/new`);
  if (size) { await page.locator(`[data-size=${size}]`).click(); await expect(page.locator(`[data-size=${size}]`)).toHaveAttribute('aria-checked', 'true'); }
  for (const extra of extras) { await page.locator(`[data-extra="${extra}"]`).click(); await expect(page.locator(`[data-extra="${extra}"]`)).toBeChecked(); }
  for (const name of remove) { await page.getByRole('button', { name: `Remove ${name}` }).click(); await expect(page.getByRole('button', { name: `Add back ${name}` })).toBeVisible(); }
  for (let n = 1; n < quantity; n++) await page.getByRole('button', { name: 'Increase quantity' }).click();
  await expect(page.locator('.ctabar .val')).toHaveText(String(quantity));
  await page.locator('#deploy').click();
  await expect(page).not.toHaveURL(/configure/);
};
const cart = async page => { await open(page, '/p/cart'); await expect(page.locator('.drawer-foot')).toBeVisible(); };
const coupon = async (page, code) => { await page.getByLabel('Coupon code').fill(code); await page.getByRole('button', { name: 'Apply coupon' }).click(); };
const exampleA = async page => { await build(page, 'PZ-05', { size: 'LARGE' }); await build(page, 'PZ-04', { size: 'LARGE' }); await add(page, 'DRINKS', 'Mate Compiler Tonic', 'Mate Compiler Tonic'); };

test('US-061 main: the cart of example A as a drawer, its page keeps its state', async ({ page }) => {
  await build(page, 'PZ-05', { size: 'LARGE', extras: ['EX-11'], remove: ['Crushed red pepper'] });
  await build(page, 'PZ-04', { size: 'LARGE' });
  await add(page, 'DRINKS', 'Mate Compiler Tonic', 'Mate Compiler Tonic');
  await page.getByRole('link', { name: 'Cart, 4 items' }).click();
  const drawer = page.locator('.drawer');
  await expect(drawer.getByRole('heading', { name: 'MANIFEST.LOCK' })).toBeVisible();
  await expect(drawer).toContainText('4 DEPENDENCIES INSTALLED');
  expect((await drawer.boundingBox()).width).toBe(480);
  const inferno = line(page, 'Inferno Payload');
  for (const text of ['Diavola', 'Large 14", + Cherry tomatoes, − Fresh jalapeños, − Crushed red pepper', '$25.00/unit', 'instances:'])
    await expect(inferno).toContainText(text);
  await expect(line(page, 'Binary BBQ').locator('.price')).toHaveText('$24.00');
  await expect(line(page, 'Mate Compiler Tonic').locator('.price')).toHaveText('$9.00');
  await escape(page);
  await expect(drawer).toHaveCount(0);
  await page.getByRole('link', { name: 'Cart, 4 items' }).click();
  await expect(drawer).toBeVisible();
  await page.locator('.scrim').click({ position: { x: 20, y: 300 } });
  await expect(drawer).toHaveCount(0);
  await expect(page).toHaveURL(/menu\/DRINKS/);
});

test('US-061 error: a drink has no edit; on a phone the cart is a page', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, '/p/menu/DRINKS');
  await page.locator('.pcard', { hasText: 'Cola Cache' }).getByRole('button', { name: /^Add / }).click();
  await page.locator('.bottom-nav a', { hasText: 'Deploy' }).click();
  await expect(page).toHaveURL(/p\/cart/);
  await expect(line(page, 'Cola Cache').getByRole('button', { name: 'Remove Cola Cache from cart' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Edit/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Close cart' }).click();
  await expect(page).toHaveURL(/menu\/DRINKS/);
});

test('US-062 main: an empty cart leads to the menu and shows no totals', async ({ page }) => {
  await cart(page);
  await expect(page.getByRole('heading', { name: 'MANIFEST.LOCK is empty' })).toBeVisible();
  await expect(page.locator('.drawer img')).toHaveAttribute('src', /empty-cart\.png/);
  await expect(page.getByLabel('Coupon code')).toHaveCount(0);
  await expect(page.locator('.sum-row, .sum-total')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Go to checkout' })).toHaveCount(0);
  await page.getByRole('link', { name: 'git checkout menu' }).click();
  await expect(page).toHaveURL(/menu\/PIZZAS/);
});

test('US-063 main: one more updates line and subtotal; the coupon follows', async ({ page }) => {
  await exampleA(page);
  await cart(page);
  await plus(line(page, 'Mate Compiler Tonic')).click();
  await expect(line(page, 'Mate Compiler Tonic').locator('.price')).toHaveText('$13.50');
  await expect(row(page, 'Dependencies Subtotal')).toContainText('$60.00');
  await expect(minus(line(page, 'Binary BBQ'))).toBeDisabled();
});

test('US-063 error: at most 10 per line and 30 items, also for quick clicks', async ({ page }) => {
  await build(page, 'PZ-01', { quantity: 9 });
  await cart(page);
  await plus(line(page, 'The Root Pizza')).dblclick();
  await expect(line(page, 'The Root Pizza').locator('.val')).toHaveText('10');
  await expect(plus(line(page, 'The Root Pizza'))).toBeDisabled();
  await expect(line(page, 'The Root Pizza')).toContainText('Max 10 per line');
  await build(page, 'PZ-02', { quantity: 10 });
  await build(page, 'PZ-03', { quantity: 8 });
  await cart(page);
  await plus(line(page, 'SQL Supreme')).dblclick();
  await expect(page.locator('.drawer-head')).toContainText('30 DEPENDENCIES');
  await build(page, 'PZ-08', {}).catch(() => {});
  await expect(toast(page).last()).toContainText('Max 30 items per order. Nothing was added.');
});

test('US-064 main: rm removes a line, Undo brings it back', async ({ page }) => {
  await exampleA(page);
  await page.getByRole('link', { name: 'Cart, 4 items' }).click();
  await page.getByRole('button', { name: 'Remove Binary BBQ from cart' }).click();
  await expect(line(page, 'Binary BBQ')).toHaveCount(0);
  await expect(row(page, 'Dependencies Subtotal')).toContainText('$31.50');
  await expect(toast(page).last()).toContainText('Removed Binary BBQ from MANIFEST.LOCK.');
  await toast(page).last().getByRole('link', { name: 'Undo' }).click();
  await expect(line(page, 'Binary BBQ')).toContainText('Large 14"');
  await expect(row(page, 'Dependencies Subtotal')).toContainText('$55.50');
});

test('US-064 error: removing the last line removes the coupon too', async ({ page }) => {
  await build(page, 'PZ-04');
  await cart(page);
  await coupon(page, 'FREE_DISPATCH');
  await expect(page.locator('.coupon')).toContainText('VALIDATED (FREE_DISPATCH)');
  await page.getByRole('button', { name: 'Remove Binary BBQ from cart' }).click();
  await expect(page.getByRole('heading', { name: 'MANIFEST.LOCK is empty' })).toBeVisible();
  await add(page, 'SIDES', 'Garlic Knot Loop');
  await cart(page);
  await expect(page.locator('.coupon')).not.toContainText('FREE_DISPATCH');
});

test('US-065 main: CLEAR asks first, then empties the cart', async ({ page }) => {
  await exampleA(page);
  await page.getByRole('link', { name: 'Cart, 4 items' }).click();
  await page.getByRole('button', { name: 'Empty the cart' }).click();
  await expect(page.locator('.modal')).toContainText('This removes all 4 items and the coupon from your cart.');
  await page.locator('.modal').getByRole('button', { name: 'Empty the cart' }).click();
  await expect(page.getByRole('heading', { name: 'MANIFEST.LOCK is empty' })).toBeVisible();
  await expect(toast(page).last()).toContainText('MANIFEST.LOCK cleared.');
});

test('US-065 error: Cancel keeps the cart', async ({ page }) => {
  await add(page, 'SIDES', 'Garlic Knot Loop');
  await cart(page);
  await page.getByRole('button', { name: 'Empty the cart' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  await expect(line(page, 'Garlic Knot Loop')).toBeVisible();
});

test('US-066 main: a coupon in lower case gives 15 percent', async ({ page }) => {
  await build(page, 'PZ-01');
  await add(page, 'SIDES', 'Garlic Knot Loop');
  await cart(page);
  await coupon(page, ' github_student ');
  await expect(page.locator('.coupon')).toContainText('GITHUB_STUDENT');
  await expect(page.locator('.coupon')).toContainText('VALIDATED (−$3.22)');
  await expect(page.locator('.coupon')).toContainText('Student discount: 15% off, up to $10.');
  await expect(row(page, 'Coupon Subsidy (GITHUB_STUDENT)')).toContainText('−$3.22');
});

test('US-066 error: the discount is at most $10', async ({ page }) => {
  await build(page, 'PZ-04', { size: 'LARGE', quantity: 4 });
  await cart(page);
  await coupon(page, 'GITHUB_STUDENT');
  await expect(row(page, 'Coupon Subsidy')).toContainText('−$10.00');
});

test('US-067 main: a coupon below its minimum stays attached and applies once it is met', async ({ page }) => {
  await build(page, 'PZ-01');
  await cart(page);
  await coupon(page, 'GITHUB_STUDENT');
  await expect(page.locator('.coupon')).toContainText('NOT_APPLIED');
  await expect(page.locator('.coupon')).toContainText('Add $5.01 more to use GITHUB_STUDENT');
  await expect(page.getByRole('link', { name: 'Go to checkout' })).toHaveAttribute('href', '/p/checkout');
  await plus(line(page, 'The Root Pizza')).click();
  await expect(page.locator('.coupon')).toContainText('VALIDATED (−$4.50)');
});

test('US-067 error: unknown, expired and empty codes each get their reason', async ({ page }) => {
  await build(page, 'PZ-01');
  await cart(page);
  for (const [code, message] of [['pizza50', 'Coupon not found: PIZZA50'], ['HOTFIX10', 'Coupon HOTFIX10 has expired'], ['', 'Enter a coupon code.']]) {
    await coupon(page, code);
    await expect(page.locator('#cp-err')).toContainText(message);
    await expect(page.locator('.coupon .badge')).toHaveCount(0);
  }
});

test('US-068 main: remove a coupon or replace it', async ({ page }) => {
  await build(page, 'PZ-01', { quantity: 2 });
  await cart(page);
  await coupon(page, 'GITHUB_STUDENT');
  await expect(row(page, 'Coupon Subsidy')).toBeVisible();
  await coupon(page, 'FREE_DISPATCH');
  await expect(page.locator('.coupon')).toContainText('VALIDATED (FREE_DISPATCH)');
  await expect(toast(page).last()).toContainText('Coupon GITHUB_STUDENT replaced by FREE_DISPATCH.');
  await expect(row(page, 'Coupon Subsidy')).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove coupon FREE_DISPATCH' }).click();
  await expect(toast(page).last()).toContainText('Coupon FREE_DISPATCH removed.');
  await expect(page.locator('.coupon .badge')).toHaveCount(0);
});

test('US-068 error: an invalid code never removes a valid coupon', async ({ page }) => {
  await build(page, 'PZ-01');
  await add(page, 'SIDES', 'Garlic Knot Loop');
  await cart(page);
  await coupon(page, 'FREE_DISPATCH');
  await expect(page.locator('.coupon')).toContainText('VALIDATED (FREE_DISPATCH)');
  await coupon(page, 'PIZZA50');
  await expect(page.locator('#cp-err')).toContainText('Coupon not found: PIZZA50');
  await expect(page.locator('.coupon')).toContainText('VALIDATED (FREE_DISPATCH)');
});

test('US-069 main: totals of example B, fee and tax follow at checkout', async ({ page }) => {
  await build(page, 'PZ-01');
  await add(page, 'SIDES', 'Garlic Knot Loop');
  await cart(page);
  await expect(total(page)).toHaveText('$21.49');
  await coupon(page, 'GITHUB_STUDENT');
  await expect(total(page)).toHaveText('$18.27');
  await expect(row(page, 'Dependencies Subtotal')).toContainText('$21.49');
  for (const label of ['Pipeline Transit Fee', 'SALES_TAX']) await expect(row(page, label)).toContainText('calculated at checkout');
  await expect(page.locator('.sum-total')).toContainText('before delivery fee, tax and tip');
});

test('US-069 error: no stale totals in a second tab', async ({ page, context }) => {
  await build(page, 'PZ-01');
  await cart(page);
  const other = await context.newPage();
  await cart(other);
  await plus(line(page, 'The Root Pizza')).click();
  await expect(total(page)).toHaveText('$29.98');
  await expect(total(other)).toHaveText('$29.98');
});

test('US-070 main: what is missing for free delivery', async ({ page }) => {
  await build(page, 'PZ-01');
  await add(page, 'SIDES', 'Garlic Knot Loop');
  await cart(page);
  await expect(page.locator('.drawer .notice')).toHaveText(/Add \$18\.51 more for FREE_DISPATCH \(free delivery from \$40\.00\)\./);
  await plus(line(page, 'The Root Pizza')).click();
  await plus(line(page, 'The Root Pizza')).click();
  await expect(page.locator('.drawer .notice')).toHaveText(/FREE_DISPATCH unlocked: delivery is free for this order\./);
});

test('US-070 error: below the delivery minimum checkout stays possible', async ({ page }) => {
  await build(page, 'PZ-01');
  await cart(page);
  await expect(page.locator('.drawer .notice')).toContainText('Delivery minimum is $15.00. Add $0.01 more, or choose pickup at checkout.');
  await page.getByRole('link', { name: 'Go to checkout' }).click();
  await expect(page).toHaveURL(/p\/checkout/);
});

// Products cannot sell out while the app runs (BR-DEMO-03a). The rule itself has unit tests; here the answer of the server says so.
test('US-071 main: an unavailable line says why and blocks checkout', async ({ page }) => {
  await build(page, 'PZ-07');
  await expect(toast(page).first()).toBeVisible();
  const fake = { Unavailable: 'Buffalo Mozzarella is no longer available. Edit or remove this line.', Problem: 'Remove unavailable items from your manifest first.' };
  await page.route('**/xas/', async route => {
    // Mendix signs its data, so the server gets its own values back.
    let request = route.request().postData(), body;
    for (const text of Object.values(fake)) request = request.replaceAll(`"${text}"`, '""');
    const response = await route.fetch({ postData: request });
    body = await response.text();
    for (const [name, text] of Object.entries(fake)) body = body.replace(new RegExp(`("${name}":\\{[^}]*"value":)""`, 'g'), `$1"${text}"`);
    await route.fulfill({ response, body });
  });
  await cart(page);
  const truffle = line(page, 'Truffle Kernel');
  await expect(truffle).toContainText('404: OUT_OF_STOCK');
  await expect(truffle).toContainText('Buffalo Mozzarella is no longer available.');
  await expect(truffle.getByRole('link', { name: 'Edit Truffle Kernel' })).toBeVisible();
  await expect(truffle.getByRole('button', { name: 'Remove Truffle Kernel from cart' })).toBeVisible();
  await expect(page.locator('.drawer-body')).toContainText('Remove unavailable items from your manifest first.');
  await expect(page.getByRole('link', { name: 'Go to checkout' })).toHaveAttribute('aria-disabled', 'true');
  await page.unroute('**/xas/');
});

test('US-072 main: the cart survives a reload and navigation', async ({ page }) => {
  await add(page, 'SIDES', 'Garlic Knot Loop', 'Garlic Knot Loop');
  await page.reload();
  await expect(page.getByRole('link', { name: 'Cart, 2 items' })).toBeVisible();
  await open(page, '/p/track');
  await expect(page.getByRole('link', { name: 'Cart, 2 items' })).toBeVisible();
});

test('US-072 error: another browser has its own, empty cart', async ({ page, browser }) => {
  await add(page, 'SIDES', 'Garlic Knot Loop');
  const other = await (await browser.newContext({ baseURL: BASE })).newPage();
  await open(other, '/p/cart');
  await expect(other.getByRole('heading', { name: 'MANIFEST.LOCK is empty' })).toBeVisible();
  await endSession(other);
});

test('US-073 main: to checkout from the drawer', async ({ page }) => {
  await build(page, 'PZ-01');
  await page.getByRole('link', { name: 'Cart, 1 item' }).click();
  await page.locator('.drawer').getByRole('link', { name: 'Go to checkout' }).click();
  await expect(page).toHaveURL(/p\/checkout/);
  await expect(page.locator('.drawer')).toHaveCount(0);
});

test('US-073 error: only drinks cannot be ordered', async ({ page }) => {
  await add(page, 'DRINKS', 'Mate Compiler Tonic');
  await cart(page);
  for (let n = 2; n <= 4; n++) { await plus(line(page, 'Mate Compiler Tonic')).click(); await expect(page.locator('.cline .val')).toHaveText(String(n)); }
  await expect(page.locator('.drawer-body')).toContainText("Add at least one pizza, side or dessert. Drinks-only orders can't be deployed.");
  await expect(page.getByRole('link', { name: 'Go to checkout' })).toHaveAttribute('aria-disabled', 'true');
});
