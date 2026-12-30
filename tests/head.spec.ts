import { expect, test } from './fixtures';

const canonical = (page: import('@playwright/test').Page) =>
  page.locator('link[rel="canonical"]').getAttribute('href');

test('title, description and address follow the shopper', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Buda Beauty — Productos de belleza en Ciudad Madero');
  expect(await canonical(page)).toBe('https://buda.beauty/');

  await page.getByRole('main').getByRole('link', { name: 'Tintes y Color' }).click();
  await expect(page).toHaveTitle('Tintes y Color en Ciudad Madero — Buda Beauty');
  expect(await canonical(page)).toBe('https://buda.beauty/categoria/tintes');
  await expect(page.locator('meta[name="description"]')).toHaveCount(1);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /^Tintes, decolorantes, peróxidos y matizadores\. \d+ productos de /,
  );
});

test('filters and searches share the address of the catalog', async ({ page }) => {
  await page.goto('/catalogo?marca=kuul&q=shampoo');
  await expect(page).toHaveTitle('Catálogo de productos de belleza — Buda Beauty');
  expect(await canonical(page)).toBe('https://buda.beauty/catalogo');
});

test('a missing page is not offered to search engines', async ({ page }) => {
  await page.goto('/no-existe');
  await expect(page).toHaveTitle('Página no encontrada — Buda Beauty');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await page.getByRole('main').getByRole('link', { name: 'Ver catálogo' }).click();
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});
