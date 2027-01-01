const { test, expect, open } = require('./app');
const { compareScreen, PROTOTYPE, WIDTHS } = require('./pixels');
const { fillCart, fillForm, execute } = require('./orders');

const SHEET = '.modal.sheet';
/** The order of the prototype, executed with a test card. */
const run = async (page, card, options = {}) => {
  await fillCart(page, [{ code: 'PZ-05', size: 'LARGE', extras: options.extras || [] }, { code: 'DR-01' }]);
  await open(page, '/p/checkout');
  await expect(page.locator('#total')).toBeVisible();
  if (options.type) { await page.locator(`[data-type=${options.type}]`).click(); await expect(page.getByText('Pickup location')).toBeVisible(); }
  await fillForm(page, options.type ? { line1: null, line2: null, zip: null, notes: null } : {});
  if (card !== 'VISA_4242') await page.locator(`[data-card=${card}]`).click();
  await execute(page);
};
/** Stops every timer of the page, so that the picture stands still. */
const freeze = page => page.evaluate(() => { for (let n = setTimeout(() => {}); n > 0; n--) { clearInterval(n); } });
const proto = (file, name, ready) => async p => { await p.goto(`${PROTOTYPE}${file}?state=${name}`); await p.waitForURL(/ok=1/); await p.waitForSelector(ready); await freeze(p); };

// Numbers, codes and times differ per order. The failure text is the one of US-104; the prototype adds the card and a hint.
const TEXTS = [['MX-\\d+', 'MX-1047'], ['#[0-9a-f]{7}', '#a1b2c3d'], ['txn_sim_[0-9a-f]{12}', 'txn_sim_0123456789ab'], ['\\[\\d\\d:\\d\\d:\\d\\d\\]', '[12:00:00]'], ['\\b\\d\\d:\\d\\d\\b(?!:)', '05:07'],
  ['^ \\((Visa|Amex).*', ' REASON'], ['^\\. Attempt \\d of 3 failed\\..*', ' REASON'], ['position \\d+', 'position 2'], ['^\\d{1,2}$', '2'], ['load \\d+%', 'load 50%'],
  ['https?://.*', 'LINK'], ['Attempt 1 of 3 failed\\. Retry', 'Retry']];

for (const width of WIDTHS) {
  const screen = (name, options) => test(`Pixels ${name} at ${width}`, async ({ page }, info) => compareScreen({ page }, info, { name, width, fullPage: false, texts: TEXTS, ...options }));
  const sheet = (name, options) => screen(name, { ...options, hide: ['.page', '.app-footer', '.story-only', '.progress i', ...(options.hide || [])] });

  sheet('SCR-07 processing', { proto: proto('SCR-07-payment-sheet.html', 'processing', SHEET), app: async p => { await run(p, 'AMEX_0005'); await expect(p.locator(SHEET)).toContainText('Handshake'); await freeze(p); } , texts: [...TEXTS, ['Amex •••• 0005', 'Visa •••• 4242']] });
  for (const [state, card, text] of [['declined', 'VISA_0002', 'Card declined'], ['insufficient', 'VISA_9995', 'Insufficient funds'], ['timeout', 'AMEX_0005', 'timed out']]) {
    sheet(`SCR-07 failed: ${state}`, {
      proto: proto('SCR-07-payment-sheet.html', state, `${SHEET} .notice`),
      app: async p => { await run(p, card); await expect(p.locator(SHEET).getByRole('alert')).toContainText(text, { timeout: 15_000 }); await freeze(p); },
    });
  }
  sheet('SCR-07 third failure', {
    // The prototype starts at the third attempt and so has a shorter log; the log is compared in the other states.
    hide: [`${SHEET} .term`],
    proto: async p => { await p.goto(`${PROTOTYPE}SCR-07-payment-sheet.html?state=third`); await p.waitForURL(/ok=1/); await p.locator('#retry').click(); await expect(p.getByText('payment failed 3 times').first()).toBeVisible({ timeout: 15_000 }); await freeze(p); },
    app: async p => {
      test.setTimeout(60_000);
      await run(p, 'VISA_0002');
      for (const attempt of [1, 2]) {
        await expect(p.locator(SHEET).getByRole('alert')).toContainText(`Attempt ${attempt} of 3`, { timeout: 15_000 });
        await p.locator(SHEET).getByRole('button', { name: /^Retry/ }).click();
      }
      await expect(p.locator(SHEET)).toContainText('ROLLED_BACK //', { timeout: 15_000 });
      await freeze(p);
    },
  });
  for (const [state, type] of [['default'], ['pickup', 'PICKUP']]) {
    screen(`SCR-08 ${state}`, {
      // The second log line, the handshake, is asked by US-110 and is not in the prototype.
      hide: ['.page', '.app-footer', '.story-only', '.first-lines .log-line:nth-child(2)'],
      proto: async p => { await proto('SCR-08-order-confirmation.html', state, '.modal.wide')(p); await p.evaluate(() => { document.querySelector('.modal.wide .input').value = 'LINK'; }); },
      app: async p => {
        await run(p, 'VISA_4242', { type, extras: ['EX-21'] });
        await expect(p.locator('.modal.wide')).toBeVisible({ timeout: 15_000 });
        await freeze(p);
        await p.evaluate(() => { document.querySelector('.modal.wide .input').value = 'LINK'; });
      },
    });
  }
}
