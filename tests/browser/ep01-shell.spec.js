const { test, expect, open, escape, PHONE, TABLET, SCREENS } = require('./app');

test('US-001 main: header navigation, active item, search and cart drawer', async ({ page }) => {
  await open(page, SCREENS.menu);
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.locator('a')).toHaveText(['./main.js', './menu.ts', './checkout.yml', './track.log']);
  await expect(nav.locator('[aria-current=page]')).toHaveText(['./menu.ts']);
  await page.getByRole('textbox', { name: 'Search the menu', exact: true }).fill('truffle');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/p\/menu\/truffle/);
  await page.getByRole('link', { name: 'Cart, empty' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: /MANIFEST\.LOCK/ }).first()).toBeVisible();
});

test('US-001 error: checkout is disabled with a hint while the cart is empty', async ({ page }) => {
  await open(page);
  const item = page.getByRole('navigation', { name: 'Main' }).locator('a', { hasText: './checkout.yml' });
  await expect(item).toHaveAttribute('aria-disabled', 'true');
  await expect(item).toHaveAttribute('title', 'Your manifest is empty. Import a module first.');
  const url = page.url();
  await item.click({ force: true });
  await page.waitForTimeout(500);
  expect(page.url()).toBe(url);
});

test('US-002 main: Project Explorer opens categories, Root and New Branch', async ({ page }) => {
  await open(page);
  const side = page.locator('.layout > .sidebar');
  await expect(side).toContainText('src/pizza-mxdev/');
  expect((await side.boundingBox()).width).toBe(256);
  await expect(side.locator('.sub a')).toHaveText(['pizzas.json', 'sides.yml', 'drinks.env', 'desserts.md']);
  await side.getByText('sides.yml').click();
  await expect(page).toHaveURL(/menu\/SIDES/);
  await side.getByText('Root').click();
  await expect(page).toHaveURL(/p\/home/);
  await side.getByText('New Branch').click();
  await expect(page).toHaveURL(/menu\/PIZZAS/);
});

test('US-002 error: no order, log, settings or account entry; hidden below 1200 px', async ({ page }) => {
  await open(page);
  const side = page.locator('.layout > .sidebar');
  await expect(side).not.toContainText(/Active_Deployments|Logs|Settings|Account|Login/i);
  await page.setViewportSize(TABLET);
  await expect(side).toBeHidden();
  await page.getByRole('button', { name: 'Open the navigation menu' }).click();
  await expect(page.locator('.nav-drawer')).toContainText('New Branch');
  await escape(page);
  await expect(page.locator('.nav-drawer')).toHaveCount(0);
});

test('US-003 main: phone tab bar', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, SCREENS.menu);
  const tabs = page.getByRole('navigation', { name: 'Phone tabs' }).locator('a');
  await expect(tabs).toHaveCount(3);
  await expect(page.locator('.main-nav')).toBeHidden();
  for (const box of await tabs.evaluateAll(e => e.map(x => x.getBoundingClientRect().toJSON()))) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await expect(tabs.first()).toHaveAttribute('aria-current', 'page');
  await tabs.nth(1).click();
  await expect(page).toHaveURL(/p\/cart/);
  await open(page, SCREENS.menu); // the cart covers the tab bar, as in the prototype
  await tabs.nth(2).click();
  await expect(page).toHaveURL(/p\/track/);
  await tabs.nth(0).click();
  await expect(page).toHaveURL(/p\/menu\/PIZZAS/);
});

test('US-003 error: an empty cart shows no count bubble', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await expect(page.locator('.bottom-nav .count-bubble')).toHaveCount(0);
});

test('US-004 main: demo banner on every screen, on one line on a phone', async ({ page }) => {
  for (const path of Object.values(SCREENS)) {
    await open(page, path);
    const banner = page.locator('.demo-banner');
    await expect(banner).toContainText('Payments, kitchen and delivery are simulated. No real orders, no real charges.');
    expect((await banner.boundingBox()).height).toBe(32);
    await expect(banner.locator('a, button')).toHaveCount(0);
  }
  await page.setViewportSize(PHONE);
  await expect(page.locator('.demo-banner .only-phone')).toBeVisible();
  expect((await page.locator('.demo-banner').boundingBox()).height).toBe(32);
});

test('US-006 main: official logo, favicon and page titles', async ({ page }) => {
  const titles = { home: 'Git Pizza MxDev — Architect Your Perfect Crust', menu: 'Menu — Git Pizza MxDev', cart: 'Cart — Git Pizza MxDev', track: 'Track an order — Git Pizza MxDev' };
  for (const [screen, title] of Object.entries(titles)) {
    await open(page, SCREENS[screen]);
    await expect(page).toHaveTitle(title);
  }
  await expect(page.locator('.brand .logo-h')).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('link[rel~=icon]').href)).toContain('favicon.svg');
  const logos = await page.locator('.brand img').evaluateAll(i => i.map(x => x.getAttribute('src')));
  expect(logos).toEqual(['/assets/brand/logo-horizontal.svg', '/assets/brand/logo-mark.svg']);
  await page.setViewportSize(PHONE);
  await expect(page.locator('.brand .logo-m')).toBeVisible();
  await expect(page.locator('.brand .logo-h')).toBeHidden();
});

test('US-006 error: none of the forbidden names appears', async ({ page }) => {
  for (const path of Object.values(SCREENS)) {
    await open(page, path);
    expect(await page.content()).not.toMatch(/PIZZA_OS|Pizza MxDev Logo|99\.9%|12k\+/);
  }
});

test('US-007 main: footer with store line, version and allergen dialog', async ({ page }) => {
  await open(page);
  const footer = page.locator('.app-footer');
  await expect(footer).toContainText(`© ${new Date().getFullYear()} Git Pizza MxDev — Mission Kitchen · 2140 Folsom Street, San Francisco, CA 94110 · (415) 555-0142`);
  await expect(footer).toContainText('./git-pizza-mxdev --version 1.0.0');
  await expect(footer.locator('nav a')).toHaveText(['menu.ts', 'track.log', 'allergens.md']);
  await footer.getByText('allergens.md').click();
  await expect(page.locator('.modal')).toContainText('The Gluten-Free Fork crust is made without gluten ingredients but is not certified gluten-free.');
  await escape(page);
  await expect(page.locator('.modal')).toHaveCount(0);
});

test('US-011 main: the layout follows the width without a reload', async ({ page }) => {
  await open(page, SCREENS.menu);
  await page.evaluate(() => { window.stillHere = true; });
  await expect(page.locator('.layout > .sidebar')).toBeVisible();
  await page.setViewportSize(TABLET);
  await expect(page.locator('.layout > .sidebar')).toBeHidden();
  await expect(page.locator('.bottom-nav')).toBeHidden();
  await page.setViewportSize(PHONE);
  await expect(page.locator('.bottom-nav')).toBeVisible();
  expect(await page.evaluate(() => window.stillHere)).toBe(true);
});

test('US-011 error: no horizontal scrolling from 320 px, also with text at 200 %', async ({ page }) => {
  for (const path of Object.values(SCREENS)) {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, path);
    for (const width of [320, 390, 768, 1024, 1200]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
  // Browser zoom of 200 % on a 1280 px screen gives a 640 px viewport.
  await page.setViewportSize({ width: 640, height: 400 });
  await expect(page.locator('.bottom-nav a').first()).toBeVisible();
});

test('US-012 main: dev labels carry their plain meaning', async ({ page }) => {
  await open(page);
  for (const [label, plain] of [['./main.js', 'Home'], ['./menu.ts', 'Menu'], ['./track.log', 'Track order']])
    await expect(page.locator('.main-nav a', { hasText: label })).toHaveAttribute('title', plain);
  await expect(page.locator('.sidebar a', { hasText: 'New Branch' })).toHaveAttribute('title', 'Start a new order');
  await expect(page.locator('.app-footer a', { hasText: 'allergens.md' })).toHaveAttribute('title', 'Allergen information');
});
