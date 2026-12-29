const { defineConfig } = require('@playwright/test');
const baseURL = 'http://127.0.0.1:3167';

module.exports = defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.cjs',
  use: { baseURL, actionTimeout: 5000, channel: process.env.BROWSER_CHANNEL || 'chrome' },
  webServer: {
    command: 'node dist/api/backend/main.js',
    env: { PORT: '3167' },
    url: baseURL,
    timeout: 15000
  }
});
