const { test, expect, open } = require('./app');
const { compareScreen, PROTOTYPE, WIDTHS } = require('./pixels');
const { fillCart, fillForm, coupon } = require('./orders');

// The cart of the prototype: Inferno Payload Large with pineapple and a Mate Compiler Tonic.
const sample = page => fillCart(page, [{ code: 'PZ-05', size: 'LARGE', extras: ['EX-21'] }, { code: 'DR-01' }]);
const checkout = async page => { await open(page, '/p/checkout'); await expect(page.locator('#total')).toBeVisible(); };
const state = name => p => p.goto(PROTOTYPE + `SCR-06-checkout.html?state=${name}`).then(() => p.waitForURL(/ok=1/));
// The stories prescribe these labels and messages; the prototype words them differently.
const TEXTS = [[/ · Neapolitan Core/, ''], [/Pipeline Transit Fee/, 'PIPELINE_TRANSIT_FEE'], [/SALES_TAX 8.625 %/, 'SALES_TAX (8.625%)'], [/Courier tip (\d+) %/, 'COURIER_TIP ($1%)'],
  [/Ready .* after payment/, 'Ready after payment']].map(([from, to]) => [from.source, to]);

for (const width of WIDTHS) {
  const screen = (name, options) => test(`Pixels ${name} at ${width}`, async ({ page }, info) => compareScreen({ page }, info, { name, width, hide: ['.story-only'], texts: TEXTS, ...options }));

  screen('SCR-06 empty form', { proto: state('guest'), app: async p => { await sample(p); await checkout(p); } });
  screen('SCR-06 filled form', { proto: state('guest-filled'), app: async p => { await sample(p); await checkout(p); await fillForm(p); await expect(p.locator('.field-ok')).toBeVisible(); } });
  screen('SCR-06 pickup', { proto: state('pickup'), app: async p => { await sample(p); await checkout(p); await p.locator('[data-type=PICKUP]').click(); await expect(p.getByText('Pickup location')).toBeVisible(); } });
  screen('SCR-06 validation errors', {
    proto: state('errors'),
    app: async p => {
      await sample(p); await checkout(p);
      await fillForm(p, { line1: '', line2: '', zip: '9411', notes: '', email: 'taylor@', phone: '555' });
      await p.locator('[data-exec]:visible').click();
      await expect(p.locator('.notice.error')).toContainText('4 env variables');
    },
  });
  screen('SCR-06 outside the delivery zone', {
    proto: state('outside-zone'),
    app: async p => { await sample(p); await checkout(p); await fillForm(p, { line1: '4120 Geary Boulevard', line2: '', zip: '94121', notes: '' }); await expect(p.locator('.notice.error')).toBeVisible(); },
  });
  screen('SCR-06 empty cart', {
    // Both go to the menu after 3 seconds; for the picture that timer never ends.
    proto: async p => { await p.addInitScript(() => { const real = window.setTimeout; window.setTimeout = (f, t, ...a) => (t === 3000 ? 0 : real(f, t, ...a)); }); await p.goto(PROTOTYPE + 'SCR-06-checkout.html?state=empty&ok=1'); await p.evaluate(() => localStorage.clear()); await p.reload(); },
    app: async p => { await p.addInitScript(() => { const real = window.setTimeout; window.setTimeout = (f, t, ...a) => (t === 3000 ? 0 : real(f, t, ...a)); }); await open(p, '/p/checkout'); await expect(p.getByText('Redirecting to')).toBeVisible(); },
  });

  // A screen of an earlier group that needs pickup. Hidden: the delivery hint, which pickup does not show (BR-CART-22).
  test(`Pixels SCR-05 coupon that is not for pickup at ${width}`, async ({ page }, info) => compareScreen({ page }, info, {
    name: 'SCR-05 coupon that is not for pickup', width, hide: ['.story-only', '.drawer-body .notice.info'], texts: [[', Neapolitan Core', '']], fullPage: false,
    proto: p => p.goto(PROTOTYPE + 'SCR-05-cart.html?state=coupon-delivery').then(() => p.waitForSelector('.drawer-foot')),
    app: async p => {
      await fillCart(p, [{ code: 'PZ-02' }, { code: 'DR-03' }]); await coupon(p, 'FREE_DISPATCH'); await checkout(p);
      await p.locator('[data-type=PICKUP]').click(); await expect(p.getByText('Pickup location')).toBeVisible();
      await open(p, '/p/cart'); await expect(p.locator('.st-staged')).toBeVisible();
    },
  }));
}
