const { test, expect, open } = require('./app');
const { compareScreen, withNumbers, readNumbers, PROTOTYPE, WIDTHS } = require('./pixels');

// Hidden: the filter chips of US-033, which the prototype does not have.
// Hidden: the phone cart bar of an empty cart, which the prototype shows against its own rule; SCR-02 with items compares it.
const MENU = { hide: ['.filters', '.phone-cartbar'] };
// Replaced: the story prescribes another text for an empty search result (TXT-MENU-25).
const NO_RESULTS = [["grep: no matches for '(\\w+)'", "grep: no modules match '$1'"],
  ['Try a pizza name, a dish \\(e\\.g\\. "margherita"\\) or an ingredient \\(e\\.g\\. "jalapeños"\\)\\.', 'Try another dish, ingredient or module name, or clear the search.']];

for (const width of WIDTHS) {
  const screen = (name, options) => test(`Pixels ${name} at ${width}`, async ({ browser, page }, info) => compareScreen({ browser, page }, info, { name, width, ...options }));

  screen('SCR-01 home', {
    proto: async p => { await withNumbers(p); await p.goto(PROTOTYPE + 'SCR-01-home.html'); },
    app: async p => { await open(p); await expect(p.locator('.carousel .pcard')).toHaveCount(6); await expect(p.locator('.kpi')).toHaveCount(4); await readNumbers(p); },
  });
  for (const [cat, count] of [['PIZZAS', 12], ['SIDES', 5], ['DRINKS', 5], ['DESSERTS', 3]])
    screen(`SCR-02 menu ${cat}`, {
      ...MENU,
      proto: p => p.goto(`${PROTOTYPE}SCR-02-menu.html?cat=${cat}`),
      app: async p => { await open(p, `/p/menu/${cat}`); await expect(p.locator('.cards .pcard')).toHaveCount(count); await expect(p.locator('.dbg-foot, .phone-cartbar').first()).toBeAttached(); },
    });
  screen('SCR-02 menu without results', {
    ...MENU,
    texts: NO_RESULTS,
    proto: p => p.goto(PROTOTYPE + 'SCR-02-menu.html?state=no-results'),
    app: async p => { await open(p, '/p/menu/anchovies'); await expect(p.locator('.menu-empty')).toBeVisible(); },
  });
  for (const [state, name] of [['default', 'Garlic Knot Loop'], ['drink', 'Mate Compiler Tonic'], ['pizza', 'Binary BBQ'], ['sold-out', 'Tiramisu Stack']])
    screen(`SCR-04 item info ${state}`, {
      // Hidden: the screen behind the pop-up; the prototype only hints at it.
      hide: ['.backdrop-hint', '.layout', '.app-footer'],
      proto: p => p.goto(`${PROTOTYPE}SCR-04-item-info.html?state=${state}`),
      app: async p => {
        await open(p, `/p/menu/${encodeURIComponent(name)}`);
        await p.getByRole('button', { name: `Details, allergens and nutrition of ${name}` }).click();
        await expect(p.locator('.modal-foot')).toBeVisible();
      },
      fullPage: false,
    });
}
