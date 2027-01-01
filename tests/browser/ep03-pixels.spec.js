const { test, expect, open } = require('./app');
const { compareScreen, PROTOTYPE, WIDTHS } = require('./pixels');

const ready = async p => { await expect(p.locator('.extras .xopt')).toHaveCount(25); await expect(p.locator('.conf-left img')).toBeVisible(); };
// US-048: on a phone the preview starts closed; the prototype always shows it.
const unfold = async p => { const bar = p.locator('.manifest .term-bar'); if ((await p.viewportSize()).width < 768) { await bar.click(); await expect(bar).toHaveAttribute('aria-expanded', 'true'); } };
const extra = async (p, code) => { await p.locator(`[data-extra="${code}"]`).click(); await expect(p.locator('.xopt.on', { has: p.locator(`[data-extra="${code}"]`) })).toBeVisible(); };

// Hidden: rows of the price breakdown with $0.00, the line total in it and "Reset to defaults", which only the stories ask for.
// Replaced: SOLD_OUT is the text that US-051 prescribes for an option or ingredient that is not available.
const COMMON = { hide: ['.story-only'], texts: [['unavailable today', 'SOLD_OUT']] };

for (const width of WIDTHS) {
  const screen = (name, options) => test(`Pixels ${name} at ${width}`, async ({ browser, page }, info) => compareScreen({ browser, page }, info, { name, width, ...COMMON, ...options }));

  screen('SCR-03 configurator', {
    proto: p => p.goto(PROTOTYPE + 'SCR-03-pizza-configurator.html?p=PZ-05'),
    app: async p => { await open(p, '/p/configure/PZ-05/new'); await ready(p); await unfold(p); },
  });
  screen('SCR-03 configurator at the maximum', {
    proto: p => p.goto(PROTOTYPE + 'SCR-03-pizza-configurator.html?p=PZ-05&state=max-extras'),
    app: async p => {
      await open(p, '/p/configure/PZ-05/new'); await ready(p); await unfold(p);
      await p.locator('[data-size=LARGE]').click();
      for (const code of ['EX-01', 'EX-03', 'EX-04', 'EX-16', 'EX-21']) await extra(p, code);
    },
  });
  screen('SCR-03 configurator for a calzone', {
    proto: p => p.goto(PROTOTYPE + 'SCR-03-pizza-configurator.html?p=PZ-12'),
    app: async p => { await open(p, '/p/configure/PZ-12/new'); await ready(p); await unfold(p); },
  });
}
