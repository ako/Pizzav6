const { test, expect, open, escape, PHONE, TABLET, SCREENS } = require('./app');

const card = (page, name) => page.locator('.pcard', { has: page.getByRole('heading', { name, exact: true }) });
const names = page => page.locator('.cards .pcard h3');
const search = (page, text) => page.getByRole('textbox', { name: 'Search the menu by name, dish or ingredient' }).fill(text);
const toast = page => page.locator('.toast');
const imports = async (page, name) => { await card(page, name).getByRole('button', { name: /^Add / }).click(); await expect(toast(page).last()).toBeVisible(); };

test('US-001 main: the cart count follows an import without a reload, checkout opens', async ({ page }) => {
  await open(page, '/p/menu/DRINKS');
  await imports(page, 'Mate Compiler Tonic');
  await imports(page, 'Mate Compiler Tonic');
  await imports(page, 'Cola Cache');
  await expect(page.locator('.header-tools .count-bubble')).toHaveText('3');
  await expect(page.getByRole('link', { name: 'Cart, 3 items' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main' }).getByText('./checkout.yml').click();
  await expect(page).toHaveURL(/p\/checkout/);
});

test('US-010 main: a success toast names the item, offers the cart, is announced and leaves after 4 s', async ({ page }) => {
  await open(page, SCREENS.menu);
  await imports(page, 'The Root Pizza');
  await expect(toast(page)).toHaveText(/Imported The Root Pizza \(Medium 12"\) into MANIFEST\.LOCK\./);
  await expect(toast(page)).toHaveAttribute('role', 'status');
  await expect(page.locator('.toasts')).toHaveAttribute('aria-live', 'polite');
  await expect(toast(page)).toHaveCount(0, { timeout: 5500 });
  await imports(page, 'The Root Pizza');
  await toast(page).getByText('View manifest').click();
  await expect(page.getByRole('dialog').getByText('MANIFEST.LOCK').first()).toBeVisible();
});

test('US-010 error: at most three toasts, closed with the keyboard', async ({ page }) => {
  await open(page, '/p/menu/DRINKS');
  for (const name of ['Mate Compiler Tonic', 'Cola Cache', 'Lemon Lint Soda', 'Sparkling Stream Water']) await card(page, name).getByRole('button', { name: /^Add / }).click();
  await expect(toast(page).last()).toContainText('Sparkling Stream Water');
  await expect(toast(page)).toHaveCount(3);
  await toast(page).last().getByRole('button', { name: 'Close notification' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.toast', { hasText: 'Sparkling Stream Water' })).toHaveCount(0);
});

test('US-021 main: hero explains the concept and opens the menu on pizzas.json', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Architect Your Perfect Crust');
  await expect(page.locator('.term-body')).toContainText('added 25 modules from 4 registries in 2s');
  await expect(page.locator('.term-body')).toContainText('found 1 sold-out module');
  await expect(page.locator('.term-body')).toContainText('Mission Kitchen is online. Ready for deployment.');
  await page.getByRole('link', { name: 'Open the menu' }).click();
  await expect(page.getByRole('tab', { selected: true })).toContainText('pizzas.json');
});

test('US-021 error: no account link, no invented claims, no animation with reduced motion', async ({ page }) => {
  await open(page);
  await expect(page.locator('.hero a')).toHaveText([/git checkout menu/, /\.\/track\.log/]);
  await expect(page.locator('.hero')).not.toContainText(/login|account|uptime|nodes/i);
  expect(await page.locator('.hero .cursor').evaluate(e => getComputedStyle(e).animationName + getComputedStyle(document.getElementById('typing')).animationName)).toMatch(/none|0\.0/);
});

test('US-022 main: six featured modules in menu order, moved with arrows and keyboard', async ({ page }) => {
  await open(page);
  const carousel = page.getByRole('region', { name: 'Featured modules carousel' });
  await expect(carousel.locator('h3')).toHaveText(['The Root Pizza', 'Boolean Pepperoni', 'SQL Supreme', 'Binary BBQ', 'Inferno Payload', 'Low-Mem Garden']);
  await expect(carousel.locator('.price').first()).toHaveText('$14.99 · 12"');
  await expect(page.getByRole('button', { name: 'Previous modules' })).toBeDisabled();
  await page.getByRole('button', { name: 'Next modules' }).click();
  await expect(page.locator('.car-pos [data-pos]')).toHaveText('02–04 / 06');
  await carousel.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.car-pos [data-pos]')).toHaveText('03–05 / 06');
  await page.waitForTimeout(600);
  await carousel.getByRole('link', { name: 'Configure Inferno Payload' }).click();
  await expect(page).toHaveURL(/configure\/PZ-05/);
});

test('US-023 main: four KPI tiles with the values of the data', async ({ page }) => {
  await open(page);
  await expect(page.locator('.kpi .lbl')).toHaveText(['DEPLOYED_TODAY', 'AVG_PIPELINE_TIME', 'KITCHEN_LOAD', 'COURIERS_ON_DUTY']);
  await expect(page.locator('.kpi .v').nth(0)).toHaveText(/^(\d+|—)$/);
  await expect(page.locator('.kpi .v').nth(1)).toHaveText(/^(\d\d:\d\d|—)$/);
  await expect(page.locator('.kpi .v').nth(2)).toHaveText(/^[0-6]\/6· \d+%$/);
  await expect(page.locator('.kpi .v').nth(3)).toHaveText('4');
});

test('US-023 error: the browser receives the numbers only, no orders or contact data', async ({ page }) => {
  const bodies = [];
  page.on('response', async r => { if (r.url().includes('/xas/')) bodies.push(await r.text().catch(() => '')); });
  await open(page);
  await expect(page.locator('.kpi')).toHaveCount(4);
  await page.waitForTimeout(500);
  expect(bodies.join('')).toContain('Storefront.HomeView');
  // Objects and values; the description of the model, which names every attribute of a form, is no data.
  expect(bodies.join('')).not.toMatch(/"objectType":"Ordering\.|@example\.com|"ContactName":\{[^}]*"value":"/);
});

test('US-025 main: tabs, counts, cards and prices', async ({ page }) => {
  await open(page, SCREENS.menu);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Build Your Instance');
  await expect(page.getByRole('tab')).toHaveText([/pizzas\.json 12/, /sides\.yml 5/, /drinks\.env 5/, /desserts\.md 3/]);
  await expect(names(page)).toHaveCount(12);
  await expect(card(page, 'Calzone Container').locator('.price')).toHaveText('$16.49 · 12"');
  await expect(card(page, 'Low-Mem Garden')).toContainText('<Vegan />');
  await expect(card(page, 'Boolean Pepperoni')).toContainText('<BestSeller />');
  await expect(card(page, 'Inferno Payload').getByTitle('HOTFIX_SPICY: HOT')).toBeVisible();
  await expect(card(page, 'Binary BBQ').locator('img')).toHaveAttribute('src', '/assets/products/pz-04-binary-bbq.jpg');
  await page.getByRole('tab', { name: 'drinks.env' }).click();
  await expect(names(page)).toHaveCount(5);
  await expect(card(page, 'Mate Compiler Tonic')).toContainText('12 fl oz can');
  await expect(card(page, 'Mate Compiler Tonic').locator('.price')).toHaveText('$4.50');
});

test('US-025 error: one column on a phone, two on a tablet', async ({ page }) => {
  await open(page, SCREENS.menu);
  await expect(names(page)).toHaveCount(12);
  const columns = () => page.locator('.cards .pcard').evaluateAll(c => new Set(c.map(x => Math.round(x.getBoundingClientRect().left))).size);
  await page.setViewportSize(TABLET);
  expect(await columns()).toBe(2);
  await page.setViewportSize(PHONE);
  expect(await columns()).toBe(1);
});

test('US-026 main: ingredients as a code block from the data', async ({ page }) => {
  await open(page, SCREENS.menu);
  const code = name => card(page, name).locator('pre');
  await expect(code('The Root Pizza')).toContainText("crust: 'Neapolitan Core'");
  await expect(code('The Root Pizza')).toContainText("sauce: 'San Marzano Tomato'");
  await expect(code('The Root Pizza')).toContainText("toppings: ['Fresh basil', 'Extra-virgin olive oil']");
  await expect(code('Quad-Core Formaggi')).toContainText('sauce: null');
  await expect(code('Inferno Payload')).not.toContainText('Fresh jalapeños');
  expect(await code('The Root Pizza').locator('.s').first().evaluate(e => getComputedStyle(e).color)).not.toBe(await code('The Root Pizza').evaluate(e => getComputedStyle(e).color));
});

test('US-027 main: search over names, dishes and ingredients', async ({ page }) => {
  await open(page, SCREENS.menu);
  await search(page, 'jalap');
  await expect(names(page)).toHaveText(['Inferno Payload', 'Hawaiian Legacy Fix', 'Jalapeño Patch Dip']);
  await expect(page.locator('.menu-main .search-row')).toContainText("3 matches for 'jalap'");
  await search(page, 'MARGHERITA');
  await expect(names(page)).toHaveText(['The Root Pizza']);
  await search(page, 'basil');
  await expect(names(page)).toHaveText(['The Root Pizza', 'Binary BBQ', 'The Clean Code', 'Calzone Container']);
});

test('US-027 error: nothing found, and one character', async ({ page }) => {
  await open(page, '/p/menu/xyz');
  await expect(page.locator('.menu-empty')).toContainText("grep: no modules match 'xyz'");
  await expect(page.locator('.menu-empty')).toContainText('illustrations/no-results.png');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(names(page)).toHaveCount(12);
  await search(page, 't');
  await expect(page.locator('.menu-main .search-row')).toContainText('Type at least 2 characters to search.');
  await expect(names(page)).toHaveCount(12);
});

test('US-028 main: + import adds the default build and merges equal ones', async ({ page }) => {
  await open(page, SCREENS.menu);
  await imports(page, 'The Root Pizza');
  await imports(page, 'The Root Pizza');
  await expect(toast(page).last()).toContainText('The Root Pizza is already in MANIFEST.LOCK — instances: 2.');
  const log = page.locator('.dbg-body');
  await expect(log).toContainText('2× The Root Pizza (Medium 12") $29.98');
  await imports(page, 'Inferno Payload');
  await expect(toast(page).filter({ hasText: 'Fresh jalapeños is unavailable today and was removed from this build.' })).toBeVisible();
  await expect(log).toContainText('1× Inferno Payload (Medium 12") $18.49');
});

test('US-028 error: a line stops at 10', async ({ page }) => {
  await open(page, '/p/menu/DRINKS');
  await card(page, 'Cola Cache').getByRole('button', { name: /^Details/ }).click();
  const plus = page.getByRole('button', { name: 'Increase quantity' });
  for (let n = 2; n <= 10; n++) { await plus.click(); await expect(page.locator('.stepper .val')).toHaveText(String(n)); }
  await expect(plus).toBeDisabled();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.locator('.header-tools .count-bubble')).toHaveText('9+');
  await card(page, 'Cola Cache').getByRole('button', { name: /^Add / }).click();
  await expect(toast(page).last()).toContainText('Max 10 instances per line.');
  await expect(page.locator('.dbg-body')).toContainText('10× Cola Cache $27.50');
});

test('US-029 main: details of a drink, added with a quantity', async ({ page }) => {
  await open(page, '/p/menu/DRINKS');
  await card(page, 'Mate Compiler Tonic').locator('.real').click();
  const info = page.locator('.modal');
  await expect(info).toContainText('150 mg');
  await expect(info).toContainText('<Vegan />');
  await expect(info.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled();
  await info.getByRole('button', { name: 'Increase quantity' }).click();
  await expect(info.locator('.val')).toHaveText('2');
  await info.getByRole('button', { name: 'Add to cart' }).click();
  await expect(info).toHaveCount(0);
  await expect(toast(page)).toContainText('Imported Mate Compiler Tonic into MANIFEST.LOCK.');
  await expect(page.locator('.dbg-body')).toContainText('2× Mate Compiler Tonic $9.00');
});

test('US-029 error: closes with the button, Escape and the backdrop, and gives the focus back', async ({ page }) => {
  await open(page, '/p/menu/SIDES');
  const opener = card(page, 'Hot Wings Webhook').getByRole('button', { name: /^Details/ });
  const info = page.locator('.modal');
  for (const [how, close] of Object.entries({ button: () => info.getByRole('button', { name: 'Close item details' }).click(), escape: () => escape(page), backdrop: () => page.mouse.click(20, 450) })) {
    await opener.focus();
    await opener.click();
    await expect(info).toContainText('8 wings + blue cheese dip + celery');
    await expect(info).toContainText('760 kcal');
    for (const allergen of ['Milk', 'Eggs', 'Celery']) await expect(info.locator('.chip', { hasText: allergen })).toBeVisible();
    await expect(info.locator(':focus')).toHaveCount(1); // the pop-up is ready once it has the focus
    await close();
    await expect(info, how).toHaveCount(0);
    await expect(opener, how).toBeFocused();
  }
});

test('US-030 main: allergens, diet and calories of a pizza', async ({ page }) => {
  await open(page, SCREENS.menu);
  await card(page, 'Binary BBQ').getByRole('button', { name: /^Details/ }).click();
  const info = page.locator('.modal');
  await expect(info.locator('.panel .chip')).toHaveText(['Cereals containing gluten', 'Milk', 'Mustard']);
  await expect(info).toContainText('Not vegetarian');
  await expect(info).toContainText('1,020–1,990 kcal (whole pizza, by size)');
  await expect(info).toContainText('Default build. Changes in the configurator update allergens.');
  await expect(info).toContainText('is not certified gluten-free');
  await info.getByText('Configure this module →').click();
  await expect(page).toHaveURL(/configure\/PZ-04/);
});

test('US-031 main: a sold-out product stays in place and cannot be added', async ({ page }) => {
  await open(page, '/p/menu/DESSERTS');
  await expect(names(page).first()).toHaveText('Tiramisu Stack');
  const stack = card(page, 'Tiramisu Stack');
  await expect(stack).toContainText('404: OUT_OF_STOCK');
  await expect(stack.getByRole('button', { name: 'Tiramisu Stack is sold out today' })).toBeDisabled();
  await stack.getByRole('button', { name: /^Details/ }).click();
  await expect(page.locator('.modal')).toContainText('404: OUT_OF_STOCK. Sold out today.');
  await expect(page.locator('.modal').getByRole('button', { name: 'Add to cart' })).toBeDisabled();
});

test('US-032 main: the Terminal Debugger follows the cart and opens checkout', async ({ page }) => {
  await open(page, SCREENS.menu);
  const panel = page.getByRole('complementary', { name: /Terminal Debugger/ });
  expect((await panel.boundingBox()).width).toBe(320);
  await imports(page, 'The Root Pizza');
  await expect(panel).toContainText('[INFO] 1 dependency installed.');
  await expect(panel.locator('.price')).toHaveText('$14.99');
  await panel.getByRole('link', { name: 'Go to checkout' }).click();
  await expect(page).toHaveURL(/p\/checkout/);
});

test('US-032 error: empty cart disables EXECUTE ORDER; no panel below 1200 px', async ({ page }) => {
  await open(page, SCREENS.menu);
  const panel = page.locator('.debugger');
  await expect(panel).toContainText('// Memory address empty');
  await expect(panel.getByRole('link', { name: 'Go to checkout' })).toHaveAttribute('title', 'Your manifest is empty. Import a module first.');
  await expect(panel.getByRole('link', { name: 'Go to checkout' })).toHaveAttribute('aria-disabled', 'true');
  await page.setViewportSize({ width: 1199, height: 900 });
  await expect(panel).toBeHidden();
});

test('US-033 main: diet filters, also together with the search', async ({ page }) => {
  await open(page, SCREENS.menu);
  await page.getByRole('button', { name: '--vegetarian' }).click();
  await expect(names(page)).toHaveText(['The Root Pizza', 'Truffle Kernel', 'Quad-Core Formaggi', 'The Clean Code', 'Low-Mem Garden']);
  await search(page, 'basil');
  await expect(names(page)).toHaveText(['The Root Pizza', 'The Clean Code']);
  await page.getByRole('button', { name: '--vegan' }).click();
  await page.getByRole('tab', { name: 'drinks.env' }).click();
  await expect(names(page)).toHaveCount(5);
});

test('US-033 error: a filter that leaves nothing offers Show all', async ({ page }) => {
  await open(page, '/p/menu/DESSERTS');
  await page.getByRole('button', { name: '--vegan' }).click();
  await expect(page.locator('.menu-empty')).toContainText('No module in desserts.md matches these filters.');
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(names(page)).toHaveCount(3);
});

test('US-034 main: skeleton cards until the products are there', async ({ page }) => {
  await open(page);
  await page.route('**/xas/**', async route => { await new Promise(r => setTimeout(r, 1500)); await route.continue(); });
  await page.getByRole('link', { name: 'Open the menu' }).click();
  await expect(page.locator('.menu-skeleton .skeleton').first()).toBeVisible();
  await expect(names(page)).toHaveCount(12, { timeout: 20_000 });
  await expect(page.locator('.menu-skeleton')).toBeHidden();
});

test('US-034 error: a menu that cannot be loaded offers a retry', async ({ page }) => {
  await open(page);
  await page.waitForLoadState('networkidle');
  await page.route('**/xas/**', route => route.abort());
  await page.getByRole('link', { name: 'Open the menu' }).click();
  const failure = page.locator('.toast.error', { hasText: 'Could not reach the server. Check your connection and try again.' });
  await expect(failure).toBeVisible();
  await page.unroute('**/xas/**');
  await failure.getByRole('link', { name: 'Retry' }).click();
  await expect(names(page)).toHaveCount(12, { timeout: 20_000 });
});
