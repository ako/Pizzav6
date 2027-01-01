const { test, expect, open, SCREENS } = require('./app');
const { checkout, execute } = require('./orders');
const { sql } = require('./server');

// These tests take something out of stock for everybody, so they run alone, one by one, after all others (see playwright.config.js).
// The app has no screen for the stock; the rule that turns stock into "can be ordered" has unit tests (BR-DATA-12).
test.describe.configure({ mode: 'default' });

const mozzarella = isInStock => sql(`begin;
  update catalog$ingredient set isinstock = ${isInStock} where code = 'buffalo_mozzarella';
  update catalog$product p set isorderable = ${isInStock} from catalog$pizzaoption o where o.id = p.catalog$product_defaultcheese and o.code = 'CH-02';
commit;`);
const cake = isInStock => sql(`update catalog$product set issoldout = ${!isInStock}, isorderable = ${isInStock} where name = 'Lava Exception Cake';`);

test('US-031 US-051 error, US-071 main: without buffalo mozzarella a pizza that needs it is sold out, another loses a choice, and a cart with it cannot be ordered', async ({ page }) => {
  await open(page, '/p/configure/PZ-05/new');
  await page.locator('#deploy').click();
  await expect(page.locator('[data-cart][aria-label="Cart, 1 item"]').first()).toBeVisible();
  await expect(page).not.toHaveURL(/configure/);
  await open(page, '/p/configure/PZ-01/new'); // The Root Pizza, with mozzarella as another cheese
  await page.locator('[data-opt="CH-02"]').click();
  await expect(page.locator('[data-opt="CH-02"]')).toHaveAttribute('aria-checked', 'true');
  await page.locator('#deploy').click();
  await expect(page.locator('[data-cart][aria-label="Cart, 2 items"]').first()).toBeVisible();
  await expect(page).not.toHaveURL(/configure/);
  mozzarella(false);
  try {
    await open(page, '/p/configure/PZ-01/new');
    await expect(page.locator('[data-opt="CH-02"]')).toBeDisabled();
    await expect(page.locator('#deploy')).toBeEnabled();

    await open(page, '/p/configure/PZ-05/new');
    await expect(page.locator('.notice.error')).toContainText("404: OUT_OF_STOCK. Inferno Payload is sold out today. You can look, but you can't deploy it.");
    await expect(page.locator('#deploy')).toBeDisabled();

    await open(page, SCREENS.cart);
    const inferno = page.locator('.cline', { hasText: 'Inferno Payload' }), root = page.locator('.cline', { hasText: 'The Root Pizza' });
    await expect(inferno).toContainText(/404: OUT_OF_STOCK[^]*Sold out today\./);
    await expect(inferno.getByRole('link', { name: /^Edit/ })).toHaveCount(0);
    await expect(inferno.getByRole('button', { name: 'Remove Inferno Payload from cart' })).toBeVisible();
    await expect(root).toContainText(/404: OUT_OF_STOCK[^]*Buffalo Mozzarella is no longer available\./);
    await expect(root.getByRole('link', { name: 'Edit The Root Pizza' })).toBeVisible();
    await expect(root.getByRole('button', { name: 'Remove The Root Pizza from cart' })).toBeVisible();
    await expect(page.locator('.drawer-body')).toContainText('Remove unavailable items from your manifest first.');
    await expect(page.getByRole('link', { name: 'Go to checkout' })).toHaveAttribute('aria-disabled', 'true');
  } finally {
    mozzarella(true);
  }
});

test('US-095 main: a product that sold out during the checkout is named, with a link to the cart; no order is created', async ({ page }) => {
  await checkout(page, [{ code: 'DS-03', quantity: 3 }]);
  const orders = () => sql("select count(*) from ordering$order where source = 'GUEST';")[0];
  const before = orders();
  cake(false);
  try {
    await execute(page);
    const toast = page.locator('.toast.error');
    await expect(toast).toContainText('Some modules became unavailable: Lava Exception Cake.');
    await expect(page.locator('.modal.sheet')).toHaveCount(0);
    expect(orders()).toBe(before);
    await toast.getByRole('link', { name: 'Review the cart' }).click();
    await expect(page.locator('.drawer')).toBeVisible();
  } finally {
    cake(true);
  }
});
