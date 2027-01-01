// Shared helpers of the browser tests.
const base = require('playwright/test');

const BASE = (process.env.MXCLI_APP_URL || 'http://localhost:8080').replace(/\/$/, ''); // mxcli verify passes it with a slash
const SPEED = 2; // the browser tests run with Simulation.SpeedFactor = 2
const PHONE = { width: 390, height: 844 };
const TABLET = { width: 900, height: 1000 };
const SCREENS = { home: '/p/home', menu: '/p/menu/PIZZAS', cart: '/p/cart', checkout: '/p/checkout', track: '/p/track' };

/** Opens a path and waits until the shell has its data, or an error page, which has no shell. */
async function open(page, path = '/') {
  const isFull = () => page.url().endsWith('/login.html');
  const go = async () => { await page.goto(path); await base.expect(page.locator('.app-header, .err-page').first()).toBeVisible({ timeout: 30_000 }); };
  await go();
  // The trial licence has six sessions. When they are taken, for instance by someone who looks at the app, wait for one.
  for (let n = 0; n < 5 && isFull(); n++) { await page.waitForTimeout(5000); await go(); }
  base.expect(isFull(), 'the server gives no session').toBe(false);
}

/** Presses Escape once the pop-up has the focus. */
async function escape(page) {
  await base.expect(page.locator('.mx-window :focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
}

const sessions = new WeakMap();
/** Remembers every session that the server gives to a browser. */
function watch(context) {
  const ids = new Set();
  sessions.set(context, ids);
  context.on('response', async response => {
    const cookie = await response.headerValue('set-cookie').catch(() => null);
    const id = cookie && cookie.match(/XASSESSIONID=([^;\s]+)/);
    if (id) ids.add(id[1]);
  });
}

/** Ends the guest sessions of a browser. The trial licence of Mendix allows only a few sessions at the same time. */
async function leave(context) {
  await context.setOffline(false);
  for (const p of context.pages()) {
    // Without the answer to its first request nobody knows the session; and a page that polls after the logout would start a new one.
    await p.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
    await p.goto('about:blank').catch(() => {});
  }
  await new Promise(r => setTimeout(r, 300)); // a request that is still running
  const ids = sessions.get(context) || new Set();
  for (const c of await context.cookies()) if (c.name === 'XASSESSIONID') ids.add(c.value);
  await context.clearCookies();
  for (const id of ids) {
    const post = async (action, more = {}) => (await fetch(new URL('/xas/', BASE), { method: 'POST', headers: { 'content-type': 'application/json', cookie: `XASSESSIONID=${id}`, ...more }, body: JSON.stringify({ action, params: {} }) }));
    for (let n = 0; n < 3; n++) {
      try {
        const answer = await post('get_session_data');
        const given = (answer.headers.get('set-cookie') || '').match(/XASSESSIONID=([^;\s]+)/);
        if (given && given[1] !== id && !/^"?"?$/.test(given[1])) ids.add(given[1]); // the session had ended; the question started another one
        const { csrftoken } = await answer.json();
        if (!given || given[1] === id) await post('logout', { 'X-Csrf-Token': csrftoken });
        break;
      } catch { /* try again */ }
    }
  }
  ids.clear();
}

const endSession = page => leave(page.context());

// Every test starts with an empty session of its own and ends it.
const test = base.test.extend({
  context: async ({ context, browser }, use) => {
    watch(context);
    await use(context);
    for (const c of browser.contexts()) await leave(c); // also of a second browser that a test opened
  },
});

module.exports = { ...base, test, watch, BASE, SPEED, escape, endSession, PHONE, TABLET, SCREENS, open };
