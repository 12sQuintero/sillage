const { defineConfig } = require('@playwright/test');
const baseURL = process.env.PAGES_URL || 'http://127.0.0.1:3167';

module.exports = defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.cjs',
  use: { baseURL, actionTimeout: 5000, channel: process.env.BROWSER_CHANNEL || 'chrome' },
  webServer: process.env.PAGES_URL ? undefined : {
    command: 'node dist/api/backend/main.js',
    env: { PORT: '3167' },
    url: baseURL,
    timeout: 15000
  }
});
