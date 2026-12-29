import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, contextOptions: { reducedMotion: 'reduce' } },
  projects: [
    { name: 'unit', testMatch: 'search.spec.ts' },
    { name: 'phone', testIgnore: 'search.spec.ts', use: { ...devices['Pixel 7'] } },
    {
      name: 'desktop',
      testMatch: ['accessibility.spec.ts', 'forms.spec.ts'],
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});
