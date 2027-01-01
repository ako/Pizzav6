const { test, expect, open } = require('./app');
const { compareScreen, freeze, withNumbers, readNumbers, PROTOTYPE, WIDTHS } = require('./pixels');
const { track, lookup } = require('./orders');

for (const width of WIDTHS) {
  const screen = (name, options) => test(`Pixels ${name} at ${width}`, async ({ page }, info) => compareScreen({ page }, info, { name, width, ...options }));

  screen('SCR-09 invalid link', {
    proto: p => p.goto(`${PROTOTYPE}SCR-09-order-tracking.html?state=invalid&id=MX-abc`),
    app: async p => { await open(p, '/p/track/MX-abc'); await expect(p.getByText('fatal: bad revision')).toBeVisible(); },
  });
  // Hidden: the line with an example, which the prototype has for its readers only.
  const LOOKUP = { hide: ['form + p.t-small'] };
  const proto = (state, act = async () => {}) => async p => { await p.goto(`${PROTOTYPE}SCR-10-track-order-lookup.html?state=${state}`); await p.waitForSelector('#f'); await act(p); };
  const ready = async p => { await open(p, '/p/track'); await expect(p.getByLabel('ORDER_NUMBER')).toBeVisible(); };
  screen('SCR-10 lookup', { ...LOOKUP, proto: proto('empty'), app: ready });
  screen('SCR-10 lookup without values', {
    ...LOOKUP,
    proto: proto('empty', p => p.getByRole('button', { name: 'Find order' }).click()),
    app: async p => { await ready(p); await lookup(p, '', ''); await expect(p.locator('.field-error')).toHaveCount(2); },
  });
  screen('SCR-10 lookup not found', {
    ...LOOKUP, proto: proto('not-found'),
    app: async p => { await ready(p); await lookup(p, 'MX-1999', 'taylor.brooks@example.com'); await expect(p.locator('.page').getByRole('alert')).toBeVisible(); },
  });
}

// The prototype shows one simplified log line per stage; compared as far as it goes, with the times and numbers of the order replaced.
const PANEL = [['MX-\\d+', 'MX-1047'], ['\\[\\d\\d:\\d\\d:\\d\\d\\]', '[12:00:00]'], ['~\\d\\d:\\d\\d', '~12:00'], ['\\(\\d+%\\)', '(33%)']];
test('Pixels SCR-01 home with an order in the oven', async ({ page }, info) => {
  test.setTimeout(400_000);
  await track(page, [{ code: 'PZ-04', size: 'LARGE' }, { code: 'DR-01' }]);
  await expect(page.locator('.trk-head .badge')).toContainText('BAKING', { timeout: 300_000 });
  const stand = p => p.evaluate(() => {
    document.querySelector('#active-order .progress i').style.cssText += ';width:30%;transition:none';
    const lines = document.querySelector('#active-order .code'); // three lines in the app, one per stage in the prototype
    lines.innerHTML = '<div class="log-line"><span class="ts">[12:00:00]</span><span class="tag tag-info">[LOG]</span><span>line</span></div>'.repeat(2);
  });
  const tabs = await Promise.all(WIDTHS.map(async width => {
    const tab = await page.context().newPage();
    await tab.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    await open(tab);
    await expect(tab.locator('#active-order')).toContainText('BAKING');
    await expect(tab.locator('.carousel .pcard')).toHaveCount(6);
    await expect(tab.locator('.kpi')).toHaveCount(4);
    await freeze(tab);
    return { width, tab };
  }));
  for (const { width, tab } of tabs)
    await compareScreen({ page: tab }, info, {
      name: 'SCR-01 home with an active order', width, texts: PANEL,
      proto: async p => { await withNumbers(p); await p.goto(PROTOTYPE + 'SCR-01-home.html?state=active'); await p.waitForSelector('#active-order a'); await freeze(p); await stand(p); },
      app: async p => { await readNumbers(p); await stand(p); },
    });
});
