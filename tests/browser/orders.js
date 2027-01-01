// Helpers that fill the cart and the checkout form.
const { expect, open } = require('./app');

const GUEST = { line1: '2290 Mission Street', line2: 'Apt 5', zip: '94110', notes: 'Gate code 2048, leave at the door.', name: 'Taylor Brooks', email: 'taylor.brooks@example.com', phone: '(415) 555-0128' };
const NAMES = Object.fromEntries(require('../../resources/seed/menu-items.json').map(p => [p.code, p.name]));
const CATEGORY = { PZ: 'PIZZAS', SD: 'SIDES', DR: 'DRINKS', DS: 'DESSERTS' };

/** Adds products: pizzas with a size or extras through the configurator, others with the button on the card. */
async function fillCart(page, items) {
  let count = 0;
  for (const { code, size, extras = [], quantity = 1 } of items) {
    if (code.startsWith('PZ')) {
      await open(page, `/p/configure/${code}/new`);
      if (size) { await page.locator(`[data-size=${size}]`).click(); await expect(page.locator(`[data-size=${size}]`)).toHaveAttribute('aria-checked', 'true'); }
      for (const extra of extras) { await page.locator(`[data-extra="${extra}"]`).click(); await expect(page.locator(`[data-extra="${extra}"]`)).toBeChecked(); }
      for (let n = 1; n < quantity; n++) await page.getByRole('button', { name: 'Increase quantity' }).click();
      await expect(page.locator('.ctabar .val')).toHaveText(String(quantity));
      await page.locator('#deploy').click();
      await expect(page).not.toHaveURL(/configure/);
      count += quantity;
    } else {
      await open(page, `/p/menu/${CATEGORY[code.slice(0, 2)]}`);
      for (let n = 0; n < quantity; n++) {
        await page.locator('.pcard', { hasText: NAMES[code] }).getByRole('button', { name: /^Add / }).click();
        count += 1;
        await expect(page.getByRole('link', { name: `Cart, ${count} item${count === 1 ? '' : 's'}` }).first()).toBeVisible();
      }
    }
  }
}

/** Types the details of a guest; pass only what differs from GUEST. */
async function fillForm(page, values = {}) {
  for (const [field, value] of Object.entries({ ...GUEST, ...values })) {
    const input = page.locator(`#f-${field}`);
    if (await input.count() && (await input.inputValue()) !== value) await input.fill(value);
  }
  await page.locator('h1').first().click(); // leave the last field
  await expect(page.locator('#f-phone')).toHaveValue(values.phone ?? GUEST.phone);
}

/** Opens the checkout with these items and the details of a guest. */
async function checkout(page, items, { type = 'DELIVERY', card, method, ...values } = {}) {
  await fillCart(page, items);
  await open(page, '/p/checkout');
  await expect(page.locator('#total')).toBeVisible();
  if (type === 'PICKUP') await choose(page, 'type', 'PICKUP');
  if (method) await choose(page, 'method', method);
  if (card) await choose(page, 'card', card);
  await fillForm(page, values);
  if (type === 'DELIVERY' && !('zip' in values)) await expect(page.locator('.field-ok')).toBeVisible();
}

/** Presses one of the radio buttons of the checkout: type, method, card or tip. */
async function choose(page, group, value) {
  await page.locator(`[data-${group}=${value}]`).click();
  await expect(page.locator(`[data-${group}=${value}]`)).toHaveAttribute('aria-checked', 'true');
}

// A blocked button says so with aria-disabled but still answers, so the click is not held back.
const execute = page => page.locator('[data-exec]:visible').click({ force: true });
const coupon = async (page, code) => { await open(page, '/p/cart'); await page.getByLabel('Coupon code').fill(code); await page.getByRole('button', { name: 'Apply coupon' }).click(); await expect(page.getByRole('button', { name: `Remove coupon ${code}` })).toBeVisible(); };
/** The amount next to a label in the summary. */
const amount = (page, label) => page.locator('.co-right .sum-row', { hasText: label }).locator('> span').last();

// The worked examples of the information model, section 6.1.
const EXAMPLE_A = [{ code: 'PZ-05', size: 'LARGE' }, { code: 'PZ-04', size: 'LARGE' }, { code: 'DR-01', quantity: 2 }];
const EXAMPLE_B = [{ code: 'PZ-01' }, { code: 'SD-01' }];
const EXAMPLE_D = [{ code: 'PZ-08', size: 'SMALL' }, { code: 'DR-02' }];

/** The status badge of the tracking page. */
const status = (page, text, timeout = 15_000) => expect(page.locator('.trk-head .badge')).toContainText(text, { timeout });
/** Places and pays an order, and opens its tracking page. Returns the path of that page. */
async function track(page, items, options) {
  await checkout(page, items, options);
  await execute(page);
  await page.locator('.modal.wide').getByRole('link', { name: 'Track this order' }).click({ timeout: 20_000 });
  await expect(page.locator('.trk-head')).toBeVisible();
  return new URL(page.url()).pathname;
}
/** Finds an order with the lookup form. */
async function lookup(page, number, email = 'jordan.lee@example.com') {
  await page.getByLabel('ORDER_NUMBER').fill(number);
  await page.getByLabel('CONTACT_EMAIL').fill(email);
  await page.getByRole('button', { name: 'Find order' }).click();
}

module.exports = { status, track, lookup, GUEST, EXAMPLE_A, EXAMPLE_B, EXAMPLE_D, fillCart, fillForm, checkout, choose, execute, coupon, amount };
