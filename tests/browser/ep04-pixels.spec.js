const { test, expect, open } = require('./app');
const { compareScreen, PROTOTYPE, WIDTHS } = require('./pixels');

// Hidden: what the stories ask and the prototype does not show: the real-world name of a line (US-061), the reason why a stepper
// stops (US-063) and the coupon field while a coupon is attached, to replace it (US-068).
const HIDE = ['.story-only'];
// Replaced: the prototype always names the crust; US-061 wants it only when it differs from the default.
const TEXTS = [[', Neapolitan Core', '']];

const add = async (page, name, category = 'PIZZAS') => {
  await open(page, `/p/menu/${category}`);
  await page.locator('.pcard', { hasText: name }).getByRole('button', { name: /^Add / }).click();
  await expect(page.locator('.toast').first()).toBeVisible();
};
const configure = async (page, code, size, extras = []) => {
  await open(page, `/p/configure/${code}/new`);
  await page.locator(`[data-size=${size}]`).click();
  await expect(page.locator(`[data-size=${size}]`)).toHaveAttribute('aria-checked', 'true');
  for (const extra of extras) { await page.locator(`[data-extra="${extra}"]`).click(); await expect(page.locator(`[data-extra="${extra}"]`)).toBeChecked(); }
  await page.locator('#deploy').click();
  await expect(page).not.toHaveURL(/configure/);
};
const cart = async (page, lines) => { await open(page, '/p/cart'); await expect(page.locator('.cline')).toHaveCount(lines); };
const coupon = async (page, code) => { await page.getByLabel('Coupon code').fill(code); await page.getByLabel('Coupon code').press('Enter'); };

for (const width of WIDTHS) {
  const screen = (name, state, app) => test(`Pixels ${name} at ${width}`, async ({ page }, info) => compareScreen({ page }, info, {
    name, width, hide: HIDE, texts: TEXTS, fullPage: false,
    proto: p => p.goto(`${PROTOTYPE}SCR-05-cart.html?state=${state}`).then(() => p.waitForSelector('.drawer-foot')), app,
  }));

  screen('SCR-05 empty cart', 'empty', async p => { await open(p, '/p/cart'); await expect(p.locator('.drawer-foot')).toBeVisible(); });
  screen('SCR-05 cart with a coupon', 'coupon-valid', async p => {
    await add(p, 'The Root Pizza'); await add(p, 'Garlic Knot Loop', 'SIDES'); await cart(p, 2);
    await coupon(p, 'GITHUB_STUDENT'); await expect(p.locator('.st-deployed')).toBeVisible();
  });
  for (const [name, state, code] of [['unknown', 'coupon-notfound', 'PIZZA50'], ['expired', 'coupon-expired', 'HOTFIX10']])
    screen(`SCR-05 cart with an ${name} coupon`, state, async p => {
      await configure(p, 'PZ-05', 'LARGE', ['EX-21']); await add(p, 'Mate Compiler Tonic', 'DRINKS'); await cart(p, 2);
      await coupon(p, code); await expect(p.locator('#cp-err .field-error')).toBeVisible();
    });
  screen('SCR-05 cart below the coupon minimum', 'coupon-min', async p => {
    await configure(p, 'PZ-01', 'SMALL'); await cart(p, 1);
    await coupon(p, 'GITHUB_STUDENT'); await expect(p.locator('.st-staged')).toBeVisible();
  });
  screen('SCR-05 cart below the delivery minimum', 'below-min', async p => { await add(p, 'Garlic Knot Loop', 'SIDES'); await add(p, 'Cola Cache', 'DRINKS'); await cart(p, 2); });

  // The screens of earlier groups that look different with a filled cart.
  const filled = async p => { await p.goto(PROTOTYPE + 'SCR-05-cart.html?state=coupon-valid'); await p.waitForSelector('.cline'); };
  const fill = async p => { await add(p, 'The Root Pizza'); await add(p, 'Garlic Knot Loop', 'SIDES'); await cart(p, 2); await coupon(p, 'GITHUB_STUDENT'); await expect(p.locator('.st-deployed')).toBeVisible(); };
  test(`Pixels SCR-02 menu with a filled cart at ${width}`, async ({ page }, info) => compareScreen({ page }, info, {
    name: 'SCR-02 menu with a filled cart', width, hide: ['.filters'], // US-033, not in the prototype
    proto: async p => { await filled(p); await p.goto(PROTOTYPE + 'SCR-02-menu.html?cat=SIDES'); },
    app: async p => { await fill(p); await open(p, '/p/menu/SIDES'); await expect(p.locator('.cards .pcard')).toHaveCount(5); await expect(p.locator('.phone-cartbar')).toContainText('$'); },
  }));
  test(`Pixels SCR-03 configurator editing a cart line at ${width}`, async ({ page }, info) => compareScreen({ page }, info, {
    name: 'SCR-03 configurator editing a cart line', width, hide: ['.story-only'], texts: [['unavailable today', 'SOLD_OUT']],
    proto: async p => { await filled(p); await p.goto(PROTOTYPE + 'SCR-03-pizza-configurator.html?p=PZ-01&line=0'); },
    app: async p => { await fill(p); await p.getByRole('link', { name: 'Edit The Root Pizza' }).click(); await expect(p.locator('.extras .xopt')).toHaveCount(25);
      if (width < 768) await p.locator('.manifest .term-bar').click(); }, // US-048: closed at first on a phone
  }));
}
