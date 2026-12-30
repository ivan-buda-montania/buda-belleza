import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
/** The same site connected to a local backend, for the admin panel's tests. */
const ADMIN_PORT = 4174;
const BACKEND_PORT = 5191;

const reuseExistingServer = !process.env.CI;
const unit = ['search.spec.ts', 'excel.spec.ts', 'photos.spec.ts'];
/** They need a published catalog. */
const admin = ['admin.spec.ts', 'prices.spec.ts'];

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, contextOptions: { reducedMotion: 'reduce' } },
  projects: [
    { name: 'unit', testMatch: unit },
    { name: 'phone', testIgnore: [...unit, ...admin], use: { ...devices['Pixel 7'] } },
    {
      name: 'desktop',
      testMatch: ['accessibility.spec.ts', 'forms.spec.ts'],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'admin',
      testMatch: admin,
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${ADMIN_PORT}` },
    },
  ],
  webServer: [
    {
      command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
      port: PORT,
      reuseExistingServer,
    },
    {
      command: `npm run admin -- --fresh`,
      env: { PORT: String(BACKEND_PORT) },
      port: BACKEND_PORT,
      // Always a clean catalog.
      reuseExistingServer: false,
    },
    {
      command: `npx vite build --outDir dist-test && npm run preview -- --outDir dist-test --port ${ADMIN_PORT} --strictPort --bypass-lock`,
      env: { VITE_BACKEND_URL: `http://localhost:${BACKEND_PORT}` },
      port: ADMIN_PORT,
      reuseExistingServer,
    },
  ],
});
