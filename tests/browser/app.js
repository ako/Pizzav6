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
  const full = page.getByText('The current license does not allow more users'), header = page.locator('.app-header');
  await base.expect(header.or(full).first()).toBeVisible({ timeout: 30_000 });
  // The trial licence has six sessions. When they are taken, for instance by someone who looks at the app, wait for one.
  for (let n = 0; n < 5 && await full.isVisible(); n++) { await page.waitForTimeout(5000); await page.goto(path); await base.expect(header.or(full).first()).toBeVisible({ timeout: 30_000 }); }
  await base.expect(header).toBeVisible();
}

/** Presses Escape once the pop-up has the focus. */
async function escape(page) {
  await base.expect(page.locator('.mx-window :focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
}

/** Ends the guest session of a browser. The trial licence of Mendix allows only a few sessions at the same time. */
async function leave(context) {
  await context.setOffline(false);
  // Leave the app first: a page that polls after the logout would start a new session.
  for (const p of context.pages()) await p.goto('about:blank').catch(() => {});
  const post = (action, headers = {}) => context.request.post(new URL('/xas/', BASE).href, { headers, data: { action, params: {} } });
  for (let n = 0; n < 4; n++) {
    await new Promise(r => setTimeout(r, 300)); // a request that is still running would bring the session back
    if (!(await context.cookies()).some(c => /SESSIONID/i.test(c.name))) return;
    try {
      const { csrftoken } = await (await post('get_session_data')).json();
      await post('logout', { 'X-Csrf-Token': csrftoken });
    } catch { /* try again */ }
  }
}

const endSession = page => leave(page.context());

// Every test starts with an empty session of its own and ends it.
const test = base.test.extend({
  context: async ({ context }, use) => {
    await use(context);
    await leave(context);
  },
});

module.exports = { ...base, test, BASE, SPEED, escape, endSession, PHONE, TABLET, SCREENS, open };
