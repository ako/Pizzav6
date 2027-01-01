// US-273: the housekeeping comes every 5 minutes, so the file is one of the first to start.
const { test, expect, open, SCREENS } = require('./app');
const { lookup } = require('./orders');
const { sql } = require('./server');

test('US-273 main: a simulated order that ended 25 hours ago is removed; an older order of a guest stays', async ({ page }) => {
  test.setTimeout(420_000);
  // Nobody can wait 24 hours: a finished simulated order of the seed gets an earlier end.
  sql("update ordering$order set completedat = completedat - interval '25 hours' where ordernumber = 1020;");
  await expect.poll(() => sql('select count(*) from ordering$order where ordernumber = 1020;')[0], { timeout: 330_000, intervals: [5000] }).toBe('0');
  expect(sql("select message from simulation$simulationevent where eventtype = 'HOUSEKEEPING';").join()).toMatch(/Housekeeping removed \d+ simulated orders and \d+ events older than 24 h\./);
  await open(page, SCREENS.track);
  await lookup(page, 'MX-1001');
  await expect(page.locator('.trk-head')).toContainText('MX-1001');
});
