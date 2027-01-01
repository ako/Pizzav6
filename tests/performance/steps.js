// Times the main steps of a guest, from the click to the moment the result is on the screen, ten rounds after one to warm up.
// Usage, with the app running: psql ... -f tests/performance/orders.sql, then NODE_PATH=$(npm root -g) node tests/performance/steps.js
const { chromium } = require('playwright');

const BASE = (process.env.MXCLI_APP_URL || 'http://localhost:8080').replace(/\/$/, '');
const ROUNDS = 10;
const times = new Map();

(async () => {
  const browser = await chromium.launch();
  for (let round = 0; round <= ROUNDS; round++) {
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    // Looks every 10 ms; waitFor of Playwright looks only every 500 ms after a while.
    const seen = async (selector, options) => {
      const target = page.locator(selector, options).first(), end = Date.now() + 30_000;
      while (!await target.isVisible()) { if (Date.now() > end) throw new Error(`not seen: ${selector}`); await new Promise(r => setTimeout(r, 10)); }
    };
    const step = async (name, act, done) => {
      const start = performance.now();
      await act();
      await done();
      if (round) times.set(name, [...(times.get(name) || []), performance.now() - start]);
    };
    const card = name => page.locator('.pcard', { hasText: name });

    await step('Open the app on the home page', () => page.goto('/'), () => seen('.kpi .v'));
    await step('Open the menu', () => page.locator('.app-header [data-nav=menu]').click(), () => seen('.pcard', { hasText: 'The Root Pizza' }));
    await step('Add a drink to the cart', async () => { await page.locator('.content a, .content button', { hasText: 'drinks.env' }).first().click(); await seen('.pcard', { hasText: 'Mate Compiler Tonic' }); await card('Mate Compiler Tonic').getByRole('button', { name: /^Add / }).click(); }, () => seen('[data-cart][aria-label="Cart, 1 item"]'));
    await step('Open the configurator', () => page.goto('/p/configure/PZ-05/new'), () => seen('[data-size=LARGE]'));
    await step('Choose a size', () => page.locator('[data-size=LARGE]').click(), () => seen('[data-size=LARGE][aria-checked=true]'));
    await step('Add the pizza to the cart', () => page.locator('#deploy').click(), () => seen('[data-cart][aria-label="Cart, 2 items"]'));
    await step('Open the cart', () => page.locator('.app-header [data-cart]').click(), () => seen('.drawer .cline, .mx-window .cline'));
    await step('Change a quantity', () => page.locator('.mx-window .cline').first().getByRole('button', { name: /Increase/ }).click(), () => seen('[data-cart][aria-label="Cart, 3 items"]'));
    await step('Open the checkout', () => page.goto('/p/checkout'), () => seen('#total'));
    for (const [id, value] of Object.entries({ line1: '2290 Mission Street', name: 'Taylor Brooks', email: 'taylor.brooks@example.com', phone: '(415) 555-0128' })) await page.locator(`#f-${id}`).fill(value);
    await step('Check a ZIP code', () => page.locator('#f-zip').fill('94110'), () => seen('.field-ok'));
    await page.waitForTimeout(500);
    await step('Place the order', () => page.locator('[data-exec]:visible').click(), () => seen('.modal.sheet', { hasText: 'Processing payment' }));
    await page.locator('.modal.wide').waitFor({ timeout: 30_000 }); // the simulated payment takes its own time
    await step('Open the tracking page', () => page.getByRole('link', { name: 'Track this order' }).click(), () => seen('.trk-head .badge'));
    await step('Roll the order back', async () => { await page.getByRole('button', { name: 'Cancel order' }).click(); await page.locator('.modal.dialog').getByRole('button', { name: 'Cancel order' }).click(); }, () => seen('.trk-head .badge', { hasText: 'ROLLED_BACK' }));
    await page.goto('/p/track');
    await page.locator('#no').fill('MX-1014');
    await page.locator('#em').fill('jordan.lee@example.com');
    await step('Find an order by number and email', () => page.getByRole('button', { name: 'Find order' }).click(), () => seen('.trk-head', { hasText: 'MX-1014' }));
    await step('Open the receipt', () => page.getByRole('button', { name: 'View receipt' }).click(), () => seen('.hist > div'));

    await page.goto('about:blank');
    const post = (data, headers = {}) => context.request.post('/xas/', { headers, data });
    const { csrftoken } = await (await post({ action: 'get_session_data', params: {} })).json();
    await post({ action: 'logout', params: {} }, { 'X-Csrf-Token': csrftoken });
    await context.close();
  }
  await browser.close();
  let isSlow = false;
  for (const [name, list] of times) {
    const sorted = [...list].sort((a, b) => a - b), worst = sorted.at(-1);
    if (worst >= 1000) isSlow = true;
    console.log(`${name.padEnd(36)} median ${Math.round(sorted[Math.floor(sorted.length / 2)]).toString().padStart(5)} ms   slowest ${Math.round(worst).toString().padStart(5)} ms`);
  }
  process.exit(isSlow ? 1 : 0);
})();
