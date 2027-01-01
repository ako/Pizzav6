// Compares the tracking page with the prototype in the states of an order that is on its way.
const { expect, open } = require('./app');
const { compareScreen, freeze, PROTOTYPE, WIDTHS } = require('./pixels');

// Numbers, codes, times and the courier differ per order.
const TEXTS = [
  ['MX-\\d+', 'MX-1047'], ['#[0-9a-f]{7}', '#a1b2c3d'], ['txn_sim_[0-9a-f]{12}', 'txn_sim_0123456789ab'], ['\\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d', '2027-01-01 12:00'],
  ['\\[\\d\\d:\\d\\d:\\d\\d\\]', '[12:00:00]'], ['(?<!:)\\b\\d\\d:\\d\\d\\b(?!:)', '05:07'], ['OVEN_0\\d(::\\w+)?', 'OVEN_01'], ['\\b\\d+%', '40%'], ['position \\d+', 'position 2'], ['\\b\\d\\.\\d mi\\b', '1.4 mi'],
  ['(Marek|Alex|Sofia|Jamal) // [\\w-]+', 'Marek // Moto-v3'], ['(Marek|Alex|Sofia|Jamal) \\w+ · .*', 'Marek Nowak · Scooter'], ['^(moped|pedal_bike|directions_car)$', 'moped'],
  // The wording of the stories: who assigned the courier, what to show at the counter, what the payment banner says.
  ['assigned[.,] [Aa]rriving at the (store|kitchen)', 'assigned. Arriving at the store'], ['(Ready at the counter).*', '$1'], ['^~(?=05:07)', ''], ['^READY(_FOR_PICKUP)?_AT$', 'READY_AT'],
  ['^Any moment now$', '05:07'], ['at \\d{3}°F', 'at 850°F'], ['(ERROR 402: ).*?(?= Attempt)', '$1Card declined by issuer.'],
  ['^(PAYMENT_FAILED)( //|\\.)$', '$1'], ['^ .*Retry .* or cancel the order\\..*', ' REASON'],
  // The stories name the street on the map, the prototype the ZIP code.
  ['^500 Howard Street$', '94105'],
];
// What a story adds to the prototype, and the time left: a story asks for none in a finished order.
const HIDE = ['.story-only'];
const FINISHED = ['.eta-row'];
// Log lines of the stories that the prototype does not write.
const EXTRA = /is at the store\.|mi to go|Customer arrived/;

/** Puts what moves at the same place on both sides. */
const stand = (page, extra) => page.evaluate(source => {
  for (const bar of document.querySelectorAll('.progress i')) bar.style.cssText += ';width:40%;transition:none';
  const place = document.createElement('style');
  place.textContent = '.map-pin.courier { left: 50% !important; top: 50% !important; transition: none !important; }';
  document.head.append(place);
  for (const line of document.querySelectorAll('.log-line')) if (source && new RegExp(source).test(line.textContent)) line.remove();
}, extra && extra.source);

const proto = state => async page => {
  await page.goto(`${PROTOTYPE}SCR-09-order-tracking.html?state=${state}`);
  await page.waitForURL(/ok=1/);
  await page.waitForSelector('.trk-head');
  if (state.startsWith('PAYMENT_')) { // an unpaid order leaves the cart as it was
    await page.evaluate(() => { GP.state().cart.lines = GP.findOrder(GP.param('id')).lines; GP.save(); });
    await page.reload();
    await page.waitForSelector('.trk-head');
  }
  await freeze(page);
  await stand(page);
};

/** take() keeps the page as it is now in two tabs, one per width; compare() sets them next to the prototype. */
function statePictures(page, path, info) {
  const kept = [];
  return {
    async take(state) {
      await Promise.all(WIDTHS.map(async width => {
        const tab = await page.context().newPage();
        await tab.setViewportSize({ width, height: width < 768 ? 844 : 900 });
        await open(tab, path);
        await expect(tab.locator('.pipeline .pipe-step')).toHaveCount(5);
        await expect(tab.locator('[data-nav=track][aria-current]').first()).toBeAttached();
        await freeze(tab);
        kept.push({ state, width, tab });
      }));
    },
    async compare() {
      for (const { state, width, tab } of kept) {
        const finished = ['DELIVERED', 'CANCELLED', 'PICKED_UP'].includes(state);
        await compareScreen({ page: tab }, info, { name: `SCR-09 ${state}`, width, hide: finished ? [...HIDE, ...FINISHED] : HIDE, texts: TEXTS, proto: proto(state), app: tab => stand(tab, EXTRA) });
        await tab.close();
      }
    },
  };
}

module.exports = { statePictures };
