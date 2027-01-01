import { defineConfig, devices } from '@playwright/test';

/** The site alone, without a server: the browser writes every page. */
const STATIC = 4173;
/** The store as in production, from `npm run build:store`: the backend writes its pages. */
const STORE = 4175;
/** Another one, because the panel's tests change what is published. */
const ADMIN = 4174;

const reuseExistingServer = !process.env.CI;
const unit = ['search.spec.ts', 'excel.spec.ts', 'photos.spec.ts'];
/** They need a published catalog. */
const admin = ['admin.spec.ts', 'pay.spec.ts', 'prices.spec.ts'];
const at = (port: number) => ({ baseURL: `http://localhost:${port}` });
const store = (port: number) => ({
  // Always a clean catalog.
  command: 'npm run admin -- --fresh --site',
  env: { PORT: String(port), SITE: 'dist-test' },
  port,
  reuseExistingServer: false,
});

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { contextOptions: { reducedMotion: 'reduce' } },
  projects: [
    { name: 'unit', testMatch: unit },
    {
      name: 'phone',
      testIgnore: [...unit, ...admin],
      use: { ...devices['Pixel 7'], ...at(STORE) },
    },
    {
      name: 'desktop',
      testMatch: ['accessibility.spec.ts', 'forms.spec.ts'],
      use: { ...devices['Desktop Chrome'], ...at(STATIC) },
    },
    { name: 'admin', testMatch: admin, use: { ...devices['Pixel 7'], ...at(ADMIN) } },
  ],
  webServer: [
    {
      command: `npm run build && npm run preview -- --port ${STATIC} --strictPort`,
      port: STATIC,
      reuseExistingServer,
    },
    store(STORE),
    store(ADMIN),
  ],
});
