import { defineConfig, devices } from '@playwright/test';

const PORT = 3217;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  use: { baseURL: `http://localhost:${PORT}`, locale: 'he-IL', actionTimeout: 8_000 },
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'iphone', use: { ...devices['iPhone 14'] } }
  ],
  // דורש build לפני ההרצה
  webServer: { command: `npx next start -p ${PORT}`, port: PORT, reuseExistingServer: false }
});
