// EP-09: the receipt next to the prototype.
const { test, expect, open, SCREENS } = require('./app');
const { lookup } = require('./orders');
const { compareScreen, PROTOTYPE, WIDTHS } = require('./pixels');

// Generated per reset, or the wording of the story.
const TEXTS = [['\\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d', '2027-01-01 12:00'], ['^\\d\\d:\\d\\d$', '12:00'], ['(txn|rfd)_sim_[0-9a-f]+', '$1_sim_0123456789ab'], ['Sales tax 8\\.625 %', 'SALES_TAX (8.625%)']];

for (const width of WIDTHS) for (const [state, number] of [['completed', 'MX-1014'], ['cancelled', 'MX-1009']]) {
  test(`Pixels SCR-13 ${state} at ${width}`, async ({ page }, info) => {
    await compareScreen({ page }, info, {
      name: `SCR-13 ${state}`, width, hide: ['.story-only'], texts: TEXTS, fullPage: true,
      proto: async p => { await p.goto(`${PROTOTYPE}SCR-13-order-detail-and-receipt.html?state=${state}`); await p.waitForURL(/ok=1/); await p.waitForSelector('.hist'); },
      app: async p => {
        await open(p, SCREENS.track);
        await lookup(p, number);
        await p.getByRole('button', { name: 'View receipt' }).click();
        await expect(p.locator('.hist > div').first()).toBeVisible();
      },
    });
  });
}
