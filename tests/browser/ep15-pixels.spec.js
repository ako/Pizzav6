// EP-15: the error pages next to the prototype.
const { test, expect } = require('./app');
const { compareScreen, freeze, PROTOTYPE, WIDTHS } = require('./pixels');

// The falling snippets are drawn at random, the cursor blinks; the numbers differ per visit.
const HIDE = ['.code-rain'];
const TEXTS = [['LATENCY \\d+ ms', 'LATENCY 20 ms'], ['UPTIME \\d\\d:\\d\\d:\\d\\d', 'UPTIME 12:00:00'], ['ERR-\\d{8}-\\d{6}-[0-9A-F]{4}', 'ERR-20270101-120000-7F3A']];
const still = async page => { await freeze(page); await page.addStyleTag({ content: '.cursor { animation: none !important; }' }); };

for (const width of WIDTHS) for (const [screen, file, path] of [['SCR-40', 'SCR-40-not-found.html?what=/p/no-such-page', '/p/no-such-page'], ['SCR-41', 'SCR-41-unexpected-error.html', '/p/500']]) {
  test(`Pixels ${screen} at ${width}`, async ({ page }, info) => {
    await compareScreen({ page }, info, {
      name: screen, width, hide: HIDE, texts: TEXTS, fullPage: true,
      proto: async p => { await p.goto(PROTOTYPE + file); await expect(p.locator('.err-page')).toBeVisible(); await still(p); },
      app: async p => { await p.goto(path); await expect(p.locator('.err-page .status-line')).toContainText('UPTIME', { timeout: 15_000 }); if (screen === 'SCR-41') await expect(p.locator('.err-page code')).toContainText('ERR-'); await still(p); },
    });
  });
}
