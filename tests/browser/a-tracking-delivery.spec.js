// One delivery from the payment to the door, which takes a few minutes: every state next to the prototype, and what moves in between.
const { test, expect, SPEED } = require('./app');
const { track, status } = require('./orders');
const { serverLog } = require('./server');
const { statePictures } = require('./tracking');

const seconds = text => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));

test('US-122 US-124 US-125 US-126 US-127 US-130 US-137 US-247 main: a delivery passes every stage without a reload; each state looks like the prototype', async ({ page }, info) => {
  test.setTimeout(1_200_000);
  const path = await track(page, [{ code: 'PZ-05', size: 'LARGE', extras: ['EX-21'] }, { code: 'DR-01' }], { line1: '500 Howard Street', line2: 'Floor 4, Suite 410', zip: '94105' });
  const pictures = statePictures(page, path, info);
  const map = page.getByRole('region', { name: 'Simulated map' }), log = page.locator('.logbox'), stage = page.locator('.pipe-step[aria-current=step]');
  const eta = page.locator('.eta-row .t-price-lg'), rollback = page.getByRole('button', { name: 'Cancel order' });

  await status(page, 'QUEUED');
  await expect(rollback).toBeEnabled();
  await pictures.take('QUEUED');
  await status(page, 'BAKING', 300_000);
  await expect(stage).toContainText('2. BAKING');
  await expect(page.locator('.stage-detail')).toContainText(/Baking in OVEN_0[12]::\w+ · \d+%/);
  await expect(rollback).toBeDisabled();
  await expect(page.getByText('ROLLBACK REJECTED — your order is already in the oven.')).toBeVisible();
  await expect(map).toContainText('The live map starts when the courier picks up your order.');
  const before = seconds(await eta.innerText());
  await page.waitForTimeout(3000);
  expect(before - seconds(await eta.innerText())).toBeGreaterThanOrEqual(2);
  await pictures.take('BAKING');
  await status(page, 'QA_CHECK', 60_000);
  await expect(page.locator('.pipe-step.done')).toHaveCount(2);
  await pictures.take('QA_CHECK');

  await status(page, 'DISPATCH_READY', 30_000);
  await expect(page.getByText('ROLLBACK REJECTED — your order is already packed.')).toBeVisible();
  await expect(log).toContainText(/Courier (Marek|Alex|Sofia|Jamal) \/\/ [\w-]+ assigned\. Arriving at the store in 00:15\./, { timeout: 300_000 });
  const courier = (await log.textContent()).match(/Courier (.+?) assigned/)[1];
  const card = map.locator('.courier', { hasText: courier }).last();
  await expect(card).toContainText('On the way to the store');
  await expect(map.locator('.map-pin.courier')).toHaveCount(0);
  await expect(card.getByRole('button').or(card.getByRole('link'))).toHaveCount(0);
  await pictures.take('READY_FOR_DISPATCH');

  await status(page, 'IN_TRANSIT', 60_000);
  const started = Date.now();
  await expect(log).toContainText(`Handed over to ${courier}.`);
  await expect(stage).toContainText('Courier on the way');
  await expect(page.getByText('ROLLBACK REJECTED — your order is already on its way.')).toBeVisible();
  const progress = page.getByRole('progressbar', { name: 'Route progress' }), pin = map.locator('.map-pin.courier');
  const first = Number(await progress.getAttribute('aria-valuenow')), place = (await pin.boundingBox()).x;
  await expect.poll(async () => Number(await progress.getAttribute('aria-valuenow'))).toBeGreaterThan(first);
  await expect.poll(async () => (await pin.boundingBox()).x).toBeGreaterThan(place);
  await pictures.take('OUT_FOR_DELIVERY');

  await status(page, 'DEPLOYED', 120_000);
  expect(Math.abs(Date.now() - started - 172_000 / SPEED)).toBeLessThan(10_000);
  await expect(log).toContainText(/\d\.\d mi to go\. ETA 00:\d\d\./);
  await expect(log.locator('.log-line').last()).toContainText('[DEPLOY]Delivered. Enjoy your build!');
  await expect(page.getByRole('status')).toContainText(/DEPLOYED \/\/ Delivered at \d\d:\d\d\. Enjoy your build!/);
  await expect(page.locator('.pipe-step.done')).toHaveCount(5);
  await expect(page.locator('.eta-row')).toHaveCount(0);
  const number = (await page.locator('.trk-head').textContent()).match(/MX-\d+/)[0];
  expect(serverLog(`ORDER ${number} `)).toEqual(['NEW -> PAYMENT_PENDING by guest', 'PAYMENT_PENDING -> QUEUED by sim/payment-gateway', 'QUEUED -> BAKING by sim/kitchen-auto', 'BAKING -> QA_CHECK by sim/kitchen-auto',
    'QA_CHECK -> READY_FOR_DISPATCH by sim/kitchen-auto', 'READY_FOR_DISPATCH -> OUT_FOR_DELIVERY by sim/dispatch', 'OUT_FOR_DELIVERY -> DELIVERED by sim/courier'].map(step => `ORDER ${number} ${step}`));
  await expect(rollback).toHaveCount(0);
  await pictures.take('DELIVERED');
  await pictures.compare();
});
