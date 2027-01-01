const { defineConfig } = require('playwright/test');

module.exports = defineConfig({
  testDir: __dirname,
  outputDir: process.env.TEST_OUTPUT || '/tmp/gitpizza-browser-tests',
  fullyParallel: true,
  workers: 3,
  timeout: 40_000,
  expect: { timeout: 10_000 },
  reporter: process.env.MXCLI_JUNIT ? [['list'], ['junit', { outputFile: process.env.MXCLI_JUNIT }]] : [['list']],
  // What changes the menu for everybody runs alone, at the end.
  projects: [{ name: 'app', testIgnore: /z-.*/ }, { name: 'alone', testMatch: /z-.*/, workers: 1, dependencies: process.env.ALONE ? [] : ['app'] }],
  use: {
    baseURL: process.env.MXCLI_APP_URL || 'http://localhost:8080',
    viewport: { width: 1440, height: 900 },
    contextOptions: { reducedMotion: 'reduce' },
    // The same pixels on every run.
    launchOptions: { args: ['--font-render-hinting=none', '--disable-partial-raster', '--disable-skia-runtime-opts', '--disable-lcd-text',
      '--renderer-process-limit=1', '--disable-site-isolation-trials'] },
    trace: 'off',
  },
});
