// EP-15 Errors: whatever goes wrong, the visitor gets a page, banner or message of the app and a way on.
const { test, expect, open, endSession, SCREENS } = require('./app');
const { EXAMPLE_B, fillCart, checkout, execute, track, status } = require('./orders');
const { incidents, serverLog, sql } = require('./server');

const SIDES = [{ code: 'DR-01' }, { code: 'SD-01', quantity: 2 }];
const notFound = page => expect(page.getByRole('heading', { name: 'ERROR 404 CRUST_NOT_FOUND — Page not found' })).toBeVisible({ timeout: 15_000 });
const offer = page => page.getByRole('button', { name: 'Cancel order' });
const question = page => page.locator('.modal.dialog').getByRole('button', { name: 'Cancel order' });
/** Texts that only Mendix, Java or the database would write. */
const INTERNAL = /mendix|microflow|nanoflow|Storefront\.|Ordering\.|Simulation\.|Exception|java|SQL state|select .* from ordering|\/home\/|Internal server error|An error occurred/i;

test('US-281 main: addresses that do not exist show the 404 page, which leads home', async ({ page }) => {
  await page.route('**/error-crust-not-found.png', route => route.abort()); // the page also works without its picture
  for (const path of ['/p/no-such-page', '/p/login', '/p/admin/orders', '/login.html', '/p/configure/PZ-99/new']) {
    await page.goto(path);
    await notFound(page);
  }
  await expect(page.locator('.demo-banner')).toContainText('DEMO MODE //');
  await expect(page.getByAltText('Git Pizza MxDev logo')).toBeVisible();
  await expect(page.locator('.app-header, .app-footer, .bottom-nav')).toHaveCount(0);
  await page.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page).toHaveURL(/\/p\/home$/);
  await expect(page.locator('.app-header')).toBeVisible();
});

test('US-282 main: an unexpected error shows a page with a code that is in the log, and a retry', async ({ page }) => {
  await fillCart(page, [{ code: 'DR-01' }]);
  const key = await page.locator('[data-session]').getAttribute('data-session');
  const line = `ordering$cartline_cart = (select c.id from ordering$cart c join storefront$guestsession s on s.storefront$guestsession_user = c.ordering$cart_user where s.key = :'key')`;
  await page.goto('about:blank');
  // A cart line without a product, which the app cannot make, in the cart of this visitor only.
  const [product] = sql(`select ordering$cartline_product from ordering$cartline where ${line};`, { key });
  sql(`update ordering$cartline set ordering$cartline_product = null where ${line};`, { key });
  await page.goto(SCREENS.cart);
  await expect(page.getByRole('heading', { name: 'ERROR 500 SEG_FAULT — Unexpected error' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.err-page code')).toHaveText(/^ERR-\d{8}-\d{6}-[0-9A-F]{4}$/);
  const code = await page.locator('.err-page code').innerText();
  expect(incidents().filter(line => line.includes(`${code} screen=/p/cart user=guest`))).toHaveLength(1);
  expect(await page.locator('body').innerText()).not.toMatch(INTERNAL);
  sql(`update ordering$cartline set ordering$cartline_product = :product where ${line};`, { key, product });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page).toHaveURL(/\/p\/cart$/);
  await expect(page.locator('.app-header')).toBeVisible({ timeout: 15_000 });
});

test('US-284 main: every mistake is next to its field and in a summary that leads to it', async ({ page }) => {
  await fillCart(page, EXAMPLE_B);
  await open(page, SCREENS.checkout);
  await page.locator('#f-line1').fill('   ');
  await execute(page);
  await expect(page.locator('#e-line1')).toContainText('ADDRESS_LINE_1 is required');
  await expect(page.locator('#f-line1')).toBeFocused();
  for (const id of ['line1', 'zip', 'name', 'email', 'phone']) {
    await expect(page.locator(`#f-${id}`)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(`#f-${id}`)).toHaveAttribute('aria-describedby', new RegExp(`e-${id}`));
  }
  const summary = page.locator('.notice.error');
  await expect(summary).toHaveAttribute('role', 'alert');
  await summary.getByRole('link').filter({ hasText: /EMAIL/ }).click();
  await expect(page.locator('#f-email')).toBeFocused();
  await page.locator('#f-email').fill('taylor.brooks@example.com');
  await expect(page.locator('#e-email')).toHaveCount(0);
  await expect(summary).toContainText('4 env variables');
});

test('US-285 main: a rollback confirmed in two tabs at once happens once', async ({ page, context }) => {
  const path = await track(page, SIDES);
  const number = (await page.locator('.trk-head').textContent()).match(/MX-\d+/)[0];
  const other = await context.newPage();
  await open(other, path);
  for (const tab of [page, other]) { await offer(tab).click(); await expect(question(tab)).toBeVisible(); }
  await Promise.all([question(page).click(), question(other).click()]);
  for (const tab of [page, other]) await status(tab, 'ROLLED_BACK');
  const told = async () => (await Promise.all([page, other].map(tab => tab.locator('.toast').allTextContents()))).flat().filter(text => text.includes('already ROLLED_BACK'));
  await expect.poll(async () => (await told()).length).toBe(1);
  expect(serverLog(`ORDER ${number} `).filter(line => line.includes('-> CANCELLED'))).toHaveLength(1);
  await expect(page.locator('.logbox').getByText('Refund issued.')).toHaveCount(1);
});

test('US-286 main: after the session expired the visitor is told that the cart is gone; the order is still there', async ({ page, context }) => {
  const path = await track(page, SIDES);
  await fillCart(page, [{ code: 'DR-01' }]);
  await expect(page.locator('[data-session]')).toHaveAttribute('data-count', '1');
  await endSession(page); // what the server does ten minutes after the last tab was closed
  await open(page);
  const toast = page.locator('.toast', { hasText: 'Your session expired. Your manifest was cleared.' });
  await expect(toast).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cart, empty' }).first()).toBeVisible();
  await open(page, path);
  await expect(page.locator('.trk-head')).toContainText('MX-');
  await expect(toast).toHaveCount(0);
});

test('US-287 main: a lost connection is announced within about ten seconds, and so is its return', async ({ page, context }) => {
  await track(page, SIDES);
  const banner = page.getByRole('alert').filter({ hasText: 'CONNECTION_LOST // Live updates paused. Reconnecting…' });
  await context.setOffline(true);
  await expect(banner).toBeVisible({ timeout: 11_000 });
  expect((await banner.boundingBox()).y).toBeLessThan((await page.locator('.app-header').boundingBox()).y);
  await expect(page.locator('.trk-head')).toContainText('MX-'); // the last data stays
  await expect(page.locator('.mx-dialog:visible')).toHaveCount(0);
  await context.setOffline(false);
  await expect(banner).toHaveCount(0, { timeout: 6_000 });
  await expect(page.locator('.toast', { hasText: 'Connection restored. Live updates resumed.' })).toBeVisible();
});

test('US-287 error: an action without a connection says so, and is not done later', async ({ page, context }) => {
  await open(page, '/p/menu/DRINKS');
  const add = page.locator('.pcard', { hasText: 'Mate Compiler Tonic' }).getByRole('button', { name: /^Add / });
  await expect(add).toBeVisible();
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await add.click();
  await expect(page.locator('.toast.error')).toContainText('Could not reach the server. Check your connection and try again.');
  await page.waitForTimeout(2000);
  await context.setOffline(false);
  await page.waitForTimeout(6000);
  await expect(page.getByRole('link', { name: 'Cart, empty' }).first()).toBeVisible();
  await add.click();
  await expect(page.getByRole('link', { name: 'Cart, 1 item' }).first()).toBeVisible();
});

test('US-288 main: a slow answer shows that the app is working, and the button cannot be used again', async ({ page }) => {
  await checkout(page, EXAMPLE_B);
  await page.route('**/xas/', async route => { await new Promise(r => setTimeout(r, 2500)); await route.continue().catch(() => {}); });
  await execute(page);
  await expect(page.locator('[data-exec]:visible')).toBeDisabled();
  await expect(page.locator('.net-busy')).toContainText('fetching…');
  await page.unrouteAll({ behavior: 'wait' });
  await expect(page.locator('.modal.sheet, .modal.wide')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.net-busy')).toHaveCount(0);
});

test('US-288 error: a double click on the rollback gives one cancellation and one refund', async ({ page }) => {
  await track(page, SIDES);
  const number = (await page.locator('.trk-head').textContent()).match(/MX-\d+/)[0];
  await offer(page).click();
  await question(page).dblclick();
  await status(page, 'ROLLED_BACK');
  expect(serverLog(`ORDER ${number} `).filter(line => line.includes('-> CANCELLED'))).toHaveLength(1);
  await expect(page.locator('.logbox').getByText('Refund issued.')).toHaveCount(1);
});

test('US-289 main: the trace of the error page is invented, and no message names anything internal', async ({ page }) => {
  await page.goto('/p/no-such-page');
  await notFound(page);
  const lines = ["[FATAL] Uncaught ReferenceError: 'crust' is not defined in scope.", 'at Kitchen.assemble("/p/no-such-page") // kitchen.ts:102:14', "at Oven.bake({ temp: 850, unit: 'F' }) // oven.ts:45:22", 'at Router.resolve("/p/no-such-page") // router.ts:12:3', 'at GitPizza.boot() // main.js:1:1'];
  await expect(page.locator('.trace > div')).toHaveText(lines.map((line, n) => `${n + 1}${line}`));
  expect(await page.locator('body').innerText()).not.toMatch(INTERNAL);
});

test('US-289 error: an answer that the client does not understand opens no dialog of Mendix', async ({ page }) => {
  await open(page, '/p/menu/DRINKS');
  await expect(page.locator('.pcard', { hasText: 'Mate Compiler Tonic' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.route('**/xas/', route => page.url().endsWith('/500') || !route.request().postData().includes('"runtimeOperation"') ? route.continue()
    : route.fulfill({ status: 560, contentType: 'application/json', body: '{"description":"com.mendix.core.CoreException: Storefront.ACT_AddItem"}' }));
  await page.locator('.pcard', { hasText: 'Mate Compiler Tonic' }).getByRole('button', { name: /^Add / }).click();
  await expect(page.getByRole('heading', { name: /ERROR 500/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.mx-dialog:visible')).toHaveCount(0);
  expect(await page.locator('body').innerText()).not.toMatch(INTERNAL);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});
