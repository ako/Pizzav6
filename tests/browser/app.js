// Shared helpers of the browser tests.
const base = require('playwright/test');

const BASE = (process.env.MXCLI_APP_URL || 'http://localhost:8080').replace(/\/$/, ''); // mxcli verify passes it with a slash
const SPEED = 2; // the browser tests run with Simulation.SpeedFactor = 2
const PHONE = { width: 390, height: 844 };
const TABLET = { width: 900, height: 1000 };
const SCREENS = { home: '/p/home', menu: '/p/menu/PIZZAS', cart: '/p/cart', checkout: '/p/checkout', track: '/p/track' };

/** Opens a path and waits until the shell has its data. */
async function open(page, path = '/') {
  await page.goto(path);
  await base.expect(page.locator('.app-header')).toBeVisible({ timeout: 30_000 });
}

/** Presses Escape once the pop-up has the focus. */
async function escape(page) {
  await base.expect(page.locator('.mx-window :focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
}

/** Ends the guest session of a page. The trial licence of Mendix allows only a few sessions at the same time. */
async function endSession(page) {
  if (page.isClosed()) return;
  const context = page.context();
  await context.setOffline(false);
  const token = await page.evaluate(() => window.mx?.session?.sessionData?.csrftoken).catch(() => null);
  // Leave the app first: a page that polls after the logout would start a new session.
  for (const p of context.pages()) await p.goto('about:blank').catch(() => {});
  await new Promise(r => setTimeout(r, 300)); // a request that is still running would bring the session back
  if (token) await context.request.post(new URL('/xas/', BASE).href, { headers: { 'X-Csrf-Token': token }, data: { action: 'logout', params: {} } }).catch(() => {});
}

// Every test starts with an empty session of its own and ends it.
const test = base.test.extend({
  context: async ({ context }, use) => {
    await use(context);
    for (const page of context.pages().slice(0, 1)) await endSession(page);
  },
});

module.exports = { ...base, test, BASE, SPEED, escape, endSession, PHONE, TABLET, SCREENS, open };
