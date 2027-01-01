const { test, expect, open, PHONE } = require('./app');

const configure = async (page, code) => { await open(page, `/p/configure/${code}/new`); await expect(page.locator('.extras .xopt')).toHaveCount(25); };
const option = (page, code) => page.locator(`[data-opt="${code}"]`);
const pick = async (page, code) => { await option(page, code).click(); await expect(option(page, code)).toHaveAttribute('aria-checked', 'true'); };
const size = async (page, code) => { await page.locator(`[data-size=${code}]`).click(); await expect(page.locator(`[data-size=${code}]`)).toHaveAttribute('aria-checked', 'true'); };
const extra = (page, code) => page.locator(`[data-extra="${code}"]`);
const recipe = (page, name) => page.locator('.ing', { hasText: name });
const price = page => page.locator('.grid-2 .sum-row', { hasText: 'Unit price' }).locator('.price');
const allergens = page => page.locator('.grid-2 .panel').first().locator('.t-small');
const chips = page => page.locator('.conf .row.mt-16').first();
const manifest = async page => JSON.parse(await page.locator('.manifest pre').textContent());
const cart = page => page.locator('.dbg-body');
const deploy = page => page.locator('#deploy');

test('US-041 main: opens with the pizza as listed on the menu', async ({ page }) => {
  await open(page, '/p/menu/PIZZAS');
  await page.getByRole('link', { name: 'Configure Inferno Payload' }).or(page.getByRole('button', { name: 'Configure Inferno Payload' })).first().click();
  await expect(page.locator('.page')).toContainText('./pizzas/inferno-payload.ts');
  await expect(page.locator('.live-tag')).toContainText('inferno-payload@v2.4');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inferno Payload');
  for (const code of ['CR-01', 'SA-01', 'CH-02']) await expect(option(page, code)).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-size=MEDIUM]')).toHaveAttribute('aria-checked', 'true');
  await expect(recipe(page, 'Spianata calabrese')).toContainText('fixed');
  await expect(recipe(page, 'Fresh jalapeños')).toContainText('SOLD_OUT');
  await expect(price(page)).toHaveText('$18.49');
});

test('US-041 error: a link to an unknown product shows the 404 screen', async ({ page }) => {
  await open(page, '/p/configure/PZ-99/new');
  await expect(page.getByRole('heading', { name: '404: Slice Not Found' })).toBeVisible();
});

test('US-042 main: size changes the price of the pizza and its extras', async ({ page }) => {
  await configure(page, 'PZ-01');
  await expect(page.locator('.seg .opt')).toHaveText([/SMALL10" · 6 slices · \$11\.99/, /MEDIUM12" · 8 slices · \$14\.99/, /LARGE14" · 8 slices · \$17\.99/]);
  await extra(page, 'EX-01').click();
  await expect(price(page)).toHaveText('$16.99');
  await size(page, 'LARGE');
  await expect(price(page)).toHaveText('$20.49');
  await size(page, 'SMALL');
  await expect(price(page)).toHaveText('$13.49');
});

test('US-042 error: a crust that does not come in the new size is reset with a notice', async ({ page }) => {
  await configure(page, 'PZ-01');
  await pick(page, 'CR-04');
  await expect(price(page)).toHaveText('$17.49');
  await size(page, 'SMALL');
  await expect(option(page, 'CR-01')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('status').filter({ hasText: 'Cheese-Stuffed v2 is not available in Small 10"' })).toBeVisible();
  await expect(price(page)).toHaveText('$11.99');
  await pick(page, 'CR-05');
  await expect(price(page)).toHaveText('$14.99');
  await size(page, 'LARGE');
  await expect(page.getByRole('status').filter({ hasText: 'Gluten-Free Fork is not available in Large 14"' })).toBeVisible();
  await expect(price(page)).toHaveText('$17.99');
});

test('US-043 main: five crusts with surcharges', async ({ page }) => {
  await configure(page, 'PZ-01');
  await expect(page.locator('[data-opt^=CR-]')).toHaveText([/Neapolitan Coreneapolitan_core · included/, /thin_client · included/, /\+\$1\.50/, /\+\$2\.50/, /Small 10" only/]);
  await expect(option(page, 'CR-05')).toBeDisabled();
  await pick(page, 'CR-03');
  await expect(price(page)).toHaveText('$16.49');
  await expect(page.locator('[data-opt^=CR-][aria-checked=true]')).toHaveCount(1);
});

test('US-043 error: the calzone has one size and a fixed crust', async ({ page }) => {
  await configure(page, 'PZ-12');
  await expect(page.locator('.seg .opt')).toHaveText([/12" · 1 piece · \$16\.49/]);
  await expect(page.locator('[data-opt^=CR-]')).toHaveCount(0);
  await expect(page.locator('.page')).toContainText('Crust is fixed for this module: Neapolitan Core.');
});

test('US-044 main: sauce and cheese surcharges add up', async ({ page }) => {
  await configure(page, 'PZ-01');
  await expect(page.locator('[data-opt^=SA-]')).toHaveCount(6);
  await expect(page.locator('[data-opt^=CH-]')).toHaveCount(4);
  await expect(option(page, 'SA-01')).toContainText('default');
  await pick(page, 'SA-04');
  await expect(price(page)).toHaveText('$16.99');
  await pick(page, 'CH-02');
  await expect(price(page)).toHaveText('$18.99');
});

test('US-044 error: leaving a default option never lowers the price', async ({ page }) => {
  await configure(page, 'PZ-05');
  await pick(page, 'CH-01');
  await expect(price(page)).toHaveText('$18.49');
});

test('US-045 main: an extra raises the price and the counter', async ({ page }) => {
  await configure(page, 'PZ-05');
  await size(page, 'LARGE');
  await extra(page, 'EX-11').click();
  await expect(price(page)).toHaveText('$25.00');
  await expect(page.locator('.group-head')).toContainText(['', '', '', '1 / 5 dependencies'].slice(3));
  await extra(page, 'EX-11').click();
  await expect(price(page)).toHaveText('$22.50');
});

test('US-045 error: no more than the maximum', async ({ page }) => {
  await configure(page, 'PZ-12');
  for (const code of ['EX-01', 'EX-03', 'EX-04']) { await extra(page, code).click(); await expect(extra(page, code)).toBeChecked(); }
  await expect(page.locator('.page')).toContainText('Maximum of 3 extra toppings reached.');
  await expect(extra(page, 'EX-05')).toBeDisabled();
  await extra(page, 'EX-01').click();
  await expect(extra(page, 'EX-05')).toBeEnabled();
});

test('US-046 main: unlink and relink an ingredient for free', async ({ page }) => {
  await configure(page, 'PZ-05');
  await page.getByRole('button', { name: 'Remove Calabrian chili oil' }).click();
  await expect(recipe(page, 'Calabrian chili oil')).toHaveClass(/removed/);
  await expect(price(page)).toHaveText('$18.49');
  await page.getByRole('button', { name: 'Add back Calabrian chili oil' }).click();
  await expect(recipe(page, 'Calabrian chili oil')).not.toHaveClass(/removed/);
});

test('US-046 error: signature ingredients cannot be removed', async ({ page }) => {
  await configure(page, 'PZ-08');
  const fixed = page.locator('.ing', { hasText: 'fixed' });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quad-Core Formaggi');
  await expect(fixed).toHaveCount(3);
  await expect(fixed.getByRole('button')).toHaveCount(0);
  await expect(page.locator('.ing button')).toHaveCount(1);
});

test('US-047 main: allergens and flags follow every change', async ({ page }) => {
  await configure(page, 'PZ-10');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Low-Mem Garden');
  await expect(allergens(page)).toHaveText('Allergens: Cereals containing gluten, Tree nuts');
  await expect(chips(page)).toContainText('<Vegan />');
  await pick(page, 'CR-04');
  await expect(allergens(page)).toContainText('Milk');
  await expect(chips(page)).toContainText('<Vegetarian />');
  await size(page, 'SMALL');
  await pick(page, 'CR-05');
  await expect(allergens(page)).toHaveText('Allergens: Tree nuts');
  await expect(chips(page)).toContainText('<Vegan />');
  await expect(price(page)).toHaveText('$16.49');
});

test('US-047 error: an allergen stays while another ingredient has it', async ({ page }) => {
  await configure(page, 'PZ-04');
  await pick(page, 'SA-01');
  await expect(allergens(page)).toContainText('Mustard');
});

test('US-048 main: manifest.json always equals the choices', async ({ page }) => {
  await configure(page, 'PZ-05');
  await size(page, 'LARGE');
  await extra(page, 'EX-11').click();
  await page.getByRole('button', { name: 'Increase quantity' }).click();
  await expect(page.locator('.manifest pre')).toContainText('"instances": 2');
  const json = await manifest(page);
  expect(Object.keys(json)).toEqual(['module', 'version', 'size', 'core_kernel', 'base_layer', 'cheese_driver', 'dependencies', 'unlinked', 'instances', 'unit_price', 'allergens', 'vegetarian', 'vegan']);
  expect(json).toMatchObject({ module: 'inferno-payload', size: 'LARGE', dependencies: ['cherry_tomatoes'], unlinked: ['jalapeno'], instances: 2, unit_price: 25 });
  await expect(page.locator('.manifest pre')).toContainText('"unit_price": 25.00');
});

test('US-049 main: adds with quantity, returns to the menu and merges the same build', async ({ page }) => {
  await open(page, '/p/menu/PIZZAS');
  const build = async quantity => {
    await page.locator('.pcard', { hasText: 'Inferno Payload' }).locator('h3').click();
    await size(page, 'LARGE');
    await extra(page, 'EX-11').click();
    if (quantity === 2) await page.getByRole('button', { name: 'Increase quantity' }).click();
    await expect(deploy(page)).toHaveAccessibleName(`Add to cart, $${quantity * 25}.00`);
    await deploy(page).click();
    await expect(page).toHaveURL(/menu\/PIZZAS/);
  };
  await build(1);
  await expect(page.locator('.toast')).toContainText('Built Inferno Payload (Large 14") and deployed to MANIFEST.LOCK.');
  await build(2);
  await expect(cart(page)).toContainText('3× Inferno Payload (Large 14") $75.00');
  await expect(cart(page).getByText('Inferno Payload')).toHaveCount(1);
});

test('US-049 error: quantity from 1 to 10, and a full line says so', async ({ page }) => {
  for (const wanted of [10, 1]) {
    await configure(page, 'PZ-01');
    const more = page.getByRole('button', { name: 'Increase quantity' });
    await expect(page.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled();
    for (let n = 2; n <= wanted; n++) { await more.click(); await expect(page.locator('.stepper .val')).toHaveText(String(n)); }
    if (wanted === 10) await expect(more).toBeDisabled();
    await deploy(page).click();
    await expect(page.locator('.toast').last()).toContainText(wanted === 10 ? 'Built The Root Pizza' : 'Max 10 instances per line.');
  }
});

test('US-051 main: what is out of stock cannot be chosen, the pizza can still be added', async ({ page }) => {
  await configure(page, 'PZ-05');
  await expect(extra(page, 'EX-09')).toBeDisabled();
  await expect(page.locator('.xopt', { has: extra(page, 'EX-09') })).toContainText('SOLD_OUT');
  await expect(recipe(page, 'Fresh jalapeños')).toHaveClass(/removed/);
  await expect(recipe(page, 'Fresh jalapeños').getByRole('button')).toHaveCount(0);
  await deploy(page).click();
  await expect(page.locator('.toast').first()).toContainText('Built Inferno Payload');
});

test('US-052 main: the breakdown of example C adds up to $30.99', async ({ page }) => {
  await configure(page, 'PZ-02');
  await size(page, 'LARGE');
  await pick(page, 'CR-04');
  await pick(page, 'CH-02');
  for (const code of ['EX-11', 'EX-21']) { await extra(page, code).click(); await expect(extra(page, code)).toBeChecked(); }
  await page.getByRole('button', { name: /^Remove Dried Sicilian oregano/ }).click();
  await page.getByRole('button', { name: 'Increase quantity' }).click();
  await expect(page.locator('.grid-2 .sum-row')).toHaveText([/Boolean Pepperoni Large 14"\$20\.49/, /Cheese-Stuffed v2\+\$2\.50/, /San Marzano Tomato\$0\.00/, /Buffalo Mozzarella\+\$2\.00/,
    /Cherry tomatoes\+\$2\.50/, /'Nduja\+\$3\.50/, /oregano removed\$0\.00/, /Unit price\$30\.99/, /× 2 = line total\$61\.98/]);
});

test('US-053 main: sticky price bar on a phone, below the last option', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await configure(page, 'PZ-01');
  const bar = page.locator('.ctabar');
  await expect(bar).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.manifest pre')).toBeHidden();
  await page.locator('.manifest .term-bar').click();
  await expect(page.locator('.manifest pre')).toBeVisible();
  await pick(page, 'CR-03');
  await expect(bar).toContainText('$16.49');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const last = await page.locator('.grid-2.group').boundingBox(), top = (await bar.boundingBox()).y;
  expect(last.y + last.height).toBeLessThanOrEqual(top);
});

test('US-050 main: edit a cart line and commit it to the manifest', async ({ page }) => {
  await configure(page, 'PZ-05');
  await size(page, 'LARGE');
  await extra(page, 'EX-11').click();
  await expect(price(page)).toHaveText('$25.00');
  await page.getByRole('button', { name: 'Increase quantity' }).click();
  await deploy(page).click();
  await page.getByRole('link', { name: 'Cart, 2 items' }).click();
  await page.getByRole('link', { name: 'Edit Inferno Payload' }).click();
  await expect(page.locator('.page')).toContainText('Editing a manifest line');
  await expect(page.locator('[data-size=LARGE]')).toHaveAttribute('aria-checked', 'true');
  await expect(extra(page, 'EX-11')).toBeChecked();
  await expect(page.locator('.stepper .val')).toHaveText('2');
  await size(page, 'MEDIUM');
  await expect(deploy(page)).toHaveAccessibleName('Update cart item, $40.98');
  await deploy(page).click();
  await expect(page.locator('.cline')).toHaveCount(1);
  await expect(page.locator('.cline')).toContainText('Medium 12", + Cherry tomatoes');
  await expect(page.locator('.cline .price')).toHaveText('$40.98');
});

test('US-050 error: leaving the editor changes nothing; an equal build merges', async ({ page }) => {
  for (const code of ['MEDIUM', 'LARGE']) {
    await configure(page, 'PZ-01');
    await size(page, code);
    await deploy(page).click();
    await expect(page).not.toHaveURL(/configure/);
  }
  await open(page, '/p/cart');
  await page.getByRole('link', { name: 'Edit The Root Pizza' }).last().click();
  await size(page, 'SMALL');
  await page.getByRole('link', { name: /back to/ }).click();
  await expect(page.locator('.cline').last()).toContainText('Large 14"');
  await page.getByRole('link', { name: 'Edit The Root Pizza' }).last().click();
  await size(page, 'MEDIUM');
  await deploy(page).click();
  await expect(page.locator('.cline')).toHaveCount(1);
  await expect(page.locator('.cline .val')).toHaveText('2');
});
