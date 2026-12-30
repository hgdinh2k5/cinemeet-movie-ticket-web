import fs from 'node:fs';
import process from 'node:process';
import { chromium, defineConfig } from '@playwright/test';

const hasBundledChromium = fs.existsSync(chromium.executablePath());

export default defineConfig({
  workers: 2,
  testDir: './e2e',
  testMatch: '**/*.playwright.js',
  use: {
    baseURL: 'http://127.0.0.1:5187',
    browserName: 'chromium',
    ...(hasBundledChromium ? {} : { channel: 'chrome' }),
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5187',
    url: 'http://127.0.0.1:5187',
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
