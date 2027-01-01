const { defineConfig } = require('playwright/test');

module.exports = defineConfig({
  testDir: __dirname,
  outputDir: process.env.TEST_OUTPUT || '/tmp/gitpizza-browser-tests',
  fullyParallel: true,
  workers: 3,
  timeout: 40_000,
  expect: { timeout: 10_000 },
  reporter: process.env.MXCLI_JUNIT ? [['list'], ['junit', { outputFile: process.env.MXCLI_JUNIT }]] : [['list']],
  use: {
    baseURL: process.env.MXCLI_APP_URL || 'http://localhost:8080',
    viewport: { width: 1440, height: 900 },
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'off',
  },
});
