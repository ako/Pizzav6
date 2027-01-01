// Shared helpers of the browser tests.
const base = require('playwright/test');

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
  await page.context().setOffline(false);
  await page.evaluate(async () => {
    const token = window.mx?.session?.getConfig?.('csrftoken') ?? window.mx?.session?.sessionData?.csrftoken;
    if (!token) return 'no session';
    const r = await fetch('/xas/', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Csrf-Token': token }, body: '{"action":"logout","params":{}}' });
    return r.status;
  }).catch(() => {});
}

// Every test starts with an empty session of its own and ends it.
const test = base.test.extend({
  context: async ({ context }, use) => {
    await use(context);
    for (const page of context.pages().slice(0, 1)) await endSession(page);
  },
});

module.exports = { ...base, test, escape, endSession, PHONE, TABLET, SCREENS, open };
