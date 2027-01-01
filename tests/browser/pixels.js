// Compares a screen of the app with the same screen of the prototype, pixel by pixel.
const fs = require('fs');
const path = require('path');
const { expect, BASE } = require('./app');

const LIMIT = 0.05; // percent of the pixels that may differ
const ROOT = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

// Hidden on every screen: the control panel of the prototype and the text cursor.
const HIDDEN = '.proto-fab, .proto-panel { display: none !important; } * { caret-color: transparent !important; }';

/**
 * Serves the prototype from tests/browser/prototype at the address of the app, so that ../../assets/ are the images of the app.
 * Its fonts, which it takes from Google, are the same files that the app carries (theme/web/fonts). Chromium draws the edges
 * of some letters in one of two ways, at random for every font it loads; from one address both pages share the loaded font.
 */
async function servePrototype(context) {
  await context.route(`${BASE}/prototype/**`, route => {
    const file = path.join(__dirname, decodeURIComponent(new URL(route.request().url()).pathname));
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  const fonts = fs.readFileSync(path.join(ROOT, 'theme/web/_fonts.scss'), 'utf8').replaceAll('url(./fonts/', `url(${BASE}/fonts/`);
  await context.route('https://fonts.googleapis.com/**', route => route.fulfill({ body: route.request().url().includes('JetBrains') ? fonts : '', contentType: 'text/css' }));
}

/** Makes both pages comparable: hides what is listed, replaces changing texts, loads every image. */
async function settle(page, hide, texts) {
  await page.addStyleTag({ content: HIDDEN + hide.map(s => `${s} { display: none !important; }`).join('') });
  await page.evaluate(async list => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      if (['SCRIPT', 'STYLE'].includes(node.parentElement.tagName)) continue;
      let value = node.nodeValue;
      for (const [from, to] of list) value = value.replace(new RegExp(from, 'g'), to);
      if (value !== node.nodeValue) node.nodeValue = value;
    }
    document.activeElement?.blur();
    for (const e of document.querySelectorAll('*')) if (e.scrollTop) e.scrollTop = 0; // a focused field may have scrolled its panel
    for (const i of document.images) {
      i.loading = 'eager';
      i.src = `${i.src}?${Math.random()}`; // load again: Chromium scales a picture from a size it has drawn before
    }
    // Not decode(): that keeps a full-size copy, which Chromium then scales instead of the file, or not.
    await Promise.all([...document.images].map(i => i.complete || new Promise(done => { i.onload = i.onerror = done; })));
    await document.fonts.ready;
  }, texts);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
}

/** Draws everything anew: text that was first drawn during a transition keeps other edges. */
const redraw = page => page.evaluate(async () => {
  document.body.style.display = 'none';
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  document.body.style.display = '';
});

/** A screenshot of a page that stands still: two in a row are the same. */
async function still(page, options) {
  let last = await page.screenshot(options);
  for (let n = 0; n < 8; n++) {
    await page.waitForTimeout(150);
    const next = await page.screenshot(options);
    if (next.equals(last)) return next;
    last = next;
  }
  return last;
}

async function difference(page, a, b) {
  return page.evaluate(async shots => {
    const images = await Promise.all(shots.map(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); return i; }));
    const width = Math.max(...images.map(i => i.width)), height = Math.max(...images.map(i => i.height));
    const [x, y] = images.map(i => {
      const c = document.createElement('canvas'); c.width = width; c.height = height;
      const g = c.getContext('2d'); g.drawImage(i, 0, 0);
      return g.getImageData(0, 0, width, height);
    });
    const out = new ImageData(width, height);
    let count = 0;
    for (let k = 0; k < x.data.length; k += 4) {
      const differs = x.data[k] !== y.data[k] || x.data[k + 1] !== y.data[k + 1] || x.data[k + 2] !== y.data[k + 2] || x.data[k + 3] !== y.data[k + 3];
      if (differs) count++;
      out.data.set(differs ? [255, 0, 0, 255] : [x.data[k] / 3, x.data[k + 1] / 3, x.data[k + 2] / 3, 255], k);
    }
    const c = document.createElement('canvas'); c.width = width; c.height = height;
    c.getContext('2d').putImageData(out, 0, 0);
    return { percent: (100 * count) / (width * height), sizes: images.map(i => [i.width, i.height]), png: c.toDataURL().slice(22) };
  }, [a, b].map(s => s.toString('base64')));
}

/**
 * name   e.g. 'SCR-02 menu'
 * proto  async page => brings the prototype in the state to compare
 * app    async page => brings the app in the same state
 * hide   selectors hidden on both sides, texts [[pattern, replacement]] applied to both sides
 */
async function compareScreen({ page }, testInfo, { name, width, proto, app, hide = [], texts = [], fullPage = true }) {
  const viewport = { width, height: width < 768 ? 844 : 900 };
  await servePrototype(page.context());
  await page.setViewportSize(viewport);
  await app(page);
  // A page that the app opens shares its process, and with it the loaded fonts and images.
  const [original] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => { window.open('about:blank'); })]);
  await original.setViewportSize(viewport);
  await proto(original);
  await Promise.all([settle(original, hide, texts), settle(page, hide, texts)]);
  await Promise.all([redraw(original), redraw(page)]);
  const [a, b] = await Promise.all([still(original, { fullPage }), still(page, { fullPage })]);
  const blank = await page.context().newPage();
  const { percent, sizes, png } = await difference(blank, a, b);
  const file = s => testInfo.outputPath(`${name.replace(/\W+/g, '-')}-${width}-${s}.png`);
  if (percent > 0) { fs.writeFileSync(file('prototype'), a); fs.writeFileSync(file('app'), b); fs.writeFileSync(file('difference'), Buffer.from(png, 'base64')); }
  await Promise.all([original.close(), blank.close()]);
  console.log(`PIXELS ${name} at ${width}: ${percent.toFixed(4)} % different, sizes ${JSON.stringify(sizes)}`);
  testInfo.annotations.push({ type: 'pixels', description: `${percent.toFixed(4)} %` });
  expect.soft(percent, `${name} at ${width} px, see ${testInfo.outputDir}`).toBeLessThanOrEqual(LIMIT);
}

/** Stops every timer of the page, so that the picture stands still. */
const freeze = page => page.evaluate(() => { for (let n = setTimeout(() => {}); n > 0; n--) { clearInterval(n); } });

// The numbers of the home page are live. The prototype has fixed examples; here it draws the numbers that the app shows.
const numbers = { deploys: 7, avg: "'05:07'", load: '3, 6' };
async function withNumbers(page) {
  await page.route('**/SCR-01-home.html*', route => {
    const html = fs.readFileSync(path.join(__dirname, 'prototype/customer/SCR-01-home.html'), 'utf8');
    const live = html.replace("deploys: 7, avg: '05:07', load: mode === 'heavy' ? [6, 6] : [3, 6]", `deploys: ${numbers.deploys}, avg: ${numbers.avg}, load: [${numbers.load}]`);
    expect(live).toContain(`load: [${numbers.load}]`); // the text to replace is still there
    return route.fulfill({ body: live, contentType: 'text/html' });
  });
}
async function readNumbers(page) {
  await freeze(page);
  const [deploys, avg, load] = await page.locator('.kpi .v').allInnerTexts();
  Object.assign(numbers, { deploys: Number(deploys) || 0, avg: avg === '—' ? 'null' : `'${avg}'`, load: load.match(/\d\/\d/)[0].replace('/', ', ') });
}

const PROTOTYPE = `${BASE}/prototype/customer/`;
module.exports = { compareScreen, freeze, withNumbers, readNumbers, PROTOTYPE, WIDTHS: [1440, 390] };
