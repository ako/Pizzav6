// EP-09 Receipt: what it shows, who may see it, and how it prints.
const { test, expect, open, endSession, BASE, SCREENS } = require('./app');
const { lookup, track } = require('./orders');

const receipt = page => page.locator('.scr-13 .page');
async function openReceipt(page, number, email) {
  await open(page, SCREENS.track);
  await lookup(page, number, email);
  await page.getByRole('button', { name: 'View receipt' }).click();
  await expect(receipt(page).locator('h1')).toContainText(number);
}

test('US-166 main: the receipt of a delivered order shows everything that was ordered and paid', async ({ page }) => {
  await openReceipt(page, 'MX-1014', 'jordan.lee@example.com');
  const all = receipt(page);
  await expect(all.locator('h1')).toHaveText(/^commit [0-9a-f]{7} \(MX-1014\)$/);
  await expect(all).toContainText(/Author: Jordan Lee <jordan\.lee@example\.com>\s*Date: \d{4}-\d\d-\d\d 22:50 \(America\/Los_Angeles\) · DELIVERY/);
  await expect(all.locator('.badge').first()).toContainText('DEPLOYED');
  const lines = all.locator('table.lines tbody tr');
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0)).toContainText(/Inferno Payload.*Diavola · Large 14".*CRUST: Neapolitan Core \(default\).*SAUCE: San Marzano Tomato \(default\).*CHEESE: Buffalo Mozzarella \(default\).*Allergens: .*1\$22\.50\$22\.50/s);
  await expect(lines.nth(2)).toContainText(/Mate Compiler Tonic.*2\$4\.50\$9\.00/s);
  await expect(all.locator('.sum-row')).toHaveText(['Subtotal$55.50', 'Delivery fee$0.00 (free from $40.00)', 'SALES_TAX (8.625%)$4.79', 'Courier tip 15 %$8.33']);
  await expect(all.locator('.sum-total')).toContainText('$68.62');
  await expect(all).toContainText(/Visa •••• 4242 · PAID\s*TxID txn_sim_[0-9a-f]{12} \(simulated\)\s*Paid \d{4}-\d\d-\d\d \d\d:\d\d/);
  await expect(all.getByRole('heading', { name: 'Delivered to' }).locator('..')).toContainText(/San Francisco, CA 941\d\d/);
  await expect(all.locator('.hist > div')).toHaveText([/STAGED/, /QUEUED/, /BAKING/, /QA_CHECK/, /DISPATCH_READY/, /IN_TRANSIT/, /DEPLOYED/]);
  await expect(all.locator('.hist')).not.toContainText(/sim\/|guest/i);
});

test('US-166 main: a cancelled order shows who cancelled it, why and the refund', async ({ page }) => {
  await openReceipt(page, 'MX-1025', 'kevin.nguyen@example.net');
  await expect(receipt(page).locator('.notice.error')).toContainText(/This order was rolled back\. The store cancelled it\. Reason: .+ Refund of \$\d+\.\d\d issued to .+ \(simulated\) · rfd_sim_[0-9a-f]{12}\./);
  await expect(receipt(page)).toContainText(/REFUNDED.*Refunded \$\d+\.\d\d on \d{4}-\d\d-\d\d \d\d:\d\d · rfd_sim_[0-9a-f]{12}/s);
});

test('US-166 error: the receipt of someone else does not exist without the tracking link; with it, it is read-only', async ({ page, browser }) => {
  const path = await track(page, [{ code: 'PZ-01', size: 'LARGE' }]);
  const number = (await page.locator('.trk-head').textContent()).match(/MX-\d+/)[0];
  const other = await (await browser.newContext({ baseURL: BASE })).newPage();
  await open(other, `/p/receipt/${number}`);
  await expect(other.getByRole('heading', { name: /404/ })).toBeVisible();
  await expect(receipt(other)).toHaveCount(0);
  await open(other, path);
  await other.getByRole('button', { name: 'View receipt' }).click();
  await expect(receipt(other).locator('h1')).toContainText(number);
  await expect(receipt(other).getByRole('button')).toHaveText([/Print receipt/]);
  await endSession(other);
});

test('US-167 main: the receipt prints without navigation, banners and buttons', async ({ page }) => {
  await openReceipt(page, 'MX-1014', 'jordan.lee@example.com');
  await page.evaluate(() => { window.printed = 0; window.print = () => { window.printed += 1; }; });
  await page.getByRole('button', { name: 'Print receipt' }).click();
  await expect.poll(() => page.evaluate(() => window.printed)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  for (const hidden of ['.app-header', '.demo-banner', '.sidebar', '.app-footer', '.bottom-nav', '.toasts', '.skip-link', '.history']) for (const part of await page.locator(hidden).all()) await expect(part).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print receipt' })).toBeHidden();
  const all = receipt(page);
  await expect(all.getByRole('img', { name: 'Git Pizza MxDev' })).toBeVisible();
  for (const text of ['Git Pizza MxDev — Mission Kitchen', '2140 Folsom Street', '(415) 555-0142', 'MX-1014', 'Inferno Payload', '$68.62', 'Visa •••• 4242']) await expect(all.getByText(text).first()).toBeVisible();
});

test('US-167 error: the printed receipt says that it is no tax invoice', async ({ page }) => {
  await openReceipt(page, 'MX-1014', 'jordan.lee@example.com');
  const note = receipt(page).getByText('Receipt — demo order. No real payment was taken. Not a tax invoice.');
  await expect(note).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(note).toBeVisible();
});
