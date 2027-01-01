// EP-14 Simulation: what a guest notices of the traffic and the reset, and what the server writes about them.
const { test, expect, open, SCREENS } = require('./app');
const { track, lookup, status, fillCart } = require('./orders');
const { serverLog, sql } = require('./server');

const SIDES = [{ code: 'DR-01' }, { code: 'SD-01', quantity: 2 }];

test('US-265 main: simulated customers keep ordering and the kitchen on the home page is busy', async ({ page }) => {
  test.setTimeout(240_000);
  await expect.poll(() => serverLog('SPAWN ').length, { timeout: 200_000 }).toBeGreaterThan(0);
  const line = serverLog('SPAWN ').at(-1);
  expect(line).toMatch(/^SPAWN MX-\d+ (DELIVERY 941\d\d|PICKUP COUNTER) items=\d+$/);
  const number = line.match(/MX-\d+/)[0];
  expect(serverLog(`ORDER ${number} NEW -> PAYMENT_PENDING by sim/traffic`)).toHaveLength(1);
  await open(page);
  await expect(page.locator('.kpi', { hasText: 'KITCHEN_LOAD' })).toContainText(/\d\/6\s*· \d+%/);
});

test('US-114 main: a simulated order pays at the first attempt, at the same gateway as a guest', async () => {
  test.setTimeout(240_000);
  await expect.poll(() => serverLog('SPAWN ').length, { timeout: 200_000 }).toBeGreaterThan(0);
  const number = serverLog('SPAWN ')[0].match(/MX-\d+/)[0];
  await expect.poll(() => serverLog(`ORDER ${number} PAYMENT_PENDING -> QUEUED by sim/payment-gateway`).length, { timeout: 15_000 }).toBe(1);
  for (const line of serverLog('SPAWN ')) expect(serverLog(`ORDER ${line.match(/MX-\d+/)[0]} PAYMENT_PENDING -> PAYMENT_FAILED`)).toHaveLength(0);
  expect(sql(`select count(*) from ordering$paymentattempt a join ordering$order o on o.id = a.ordering$paymentattempt_order where o.ordernumber = ${Number(number.slice(3))};`)).toEqual(['1']);
});

test('US-265 error: a guest cannot find or open a simulated order', async ({ page }) => {
  await open(page, '/p/track/MX-1028');
  await expect(page.getByRole('heading', { name: /404/ })).toBeVisible();
  const [email] = sql('select contactemail from ordering$order where ordernumber = 1028;');
  await open(page, SCREENS.track);
  await lookup(page, 'MX-1028', email);
  await expect(page.locator('.page').getByRole('alert')).toContainText('No order matches MX-1028 and this email.');
});

test('US-270 main: the app starts with the demo data of the seed and says so in the log', async ({ page }) => {
  expect(serverLog('CONFIG ').at(-1)).toBe('CONFIG SpeedFactor=2 ResetOnStartup=true');
  expect(serverLog('RESET start').at(-1)).toBe('RESET start by startup');
  expect(Number(serverLog('RESET end').at(-1).match(/^RESET end orders=\d+ duration=(\d+)s$/)[1])).toBeLessThanOrEqual(60);
  for (const number of ['MX-1001', 'MX-1009', 'MX-1018']) {
    await open(page, SCREENS.track);
    await lookup(page, number);
    await expect(page.locator('.trk-head')).toContainText(number);
  }
});

test('US-270 error: a guest whose cart and order were cleared by a reset is told so, once', async ({ page }) => {
  const token = (await track(page, SIDES)).split('/').pop();
  await fillCart(page, [{ code: 'DR-01' }]);
  // No screen or address starts a reset. This session is made to believe that it did not see the last one; the reset itself is in the unit tests.
  sql(`update storefront$guestsession set seenresetat = timestamp '2000-01-01' where latesttoken = :'token';`, { token });
  const told = page.getByText(/^Demo data was reset by the system at \d\d:\d\d\.$/);
  await expect(told).toBeVisible({ timeout: 7_000 });
  await expect(page.getByText('The demo was reset. Your cart and session data were cleared.')).toBeVisible();
  await expect(told).toHaveCount(0, { timeout: 15_000 });
});

test('US-271 main: every step of an order is in its log and once in the server log', async ({ page }) => {
  await track(page, SIDES);
  const number = (await page.locator('.trk-head').textContent()).match(/MX-\d+/)[0];
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.locator('.modal.dialog').getByRole('button', { name: 'Cancel order' }).click();
  await status(page, 'ROLLED_BACK');
  await expect(page.locator('.logbox .log-line')).toContainText([/\[INIT\]Order MX-\d+ staged\. Commit #[0-9a-f]{7} signed\./, '[PAYMENT]Handshake', '[PAYMENT]Payment confirmed. TxID txn_sim_', '[KITCHEN]Order queued at position', '[ROLLBACK]Order rolled back by customer. Refund issued.']);
  expect(serverLog(`ORDER ${number} `)).toEqual([`ORDER ${number} NEW -> PAYMENT_PENDING by guest`, `ORDER ${number} PAYMENT_PENDING -> QUEUED by sim/payment-gateway`, `ORDER ${number} QUEUED -> CANCELLED by guest`]);
});

test('US-271 error: the server log holds no contact data, address or tracking token', async ({ page }) => {
  const token = (await track(page, SIDES)).split('/').pop();
  const all = serverLog('').join('\n');
  expect(all).toContain('ORDER MX-');
  for (const secret of [token, '@', '(415)', 'Taylor', 'Mission Street']) expect(all).not.toContain(secret);
});
