import AxeBuilder from '@axe-core/playwright';
import { expect, test, whatsappFrom, withoutServerContent } from './fixtures';

const product = (id: string, name: string, extra = {}) => ({
  id,
  name,
  categorySlug: 'capilar',
  brandId: 'kuul',
  ...extra,
});

/** A published catalog where some products have a price. */
test.beforeEach(async ({ page }) => {
  await withoutServerContent(page);
  await page.route('**/catalog/catalog.json', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {
        brands: [{ id: 'kuul', name: 'Kuul' }],
        products: [
          product('P-1', 'Shampoo uno', { price: 129.9 }),
          product('P-2', 'Shampoo dos'),
          product('P-4', 'Shampoo cuatro', { price: 100, wholesalePrice: 80.5 }),
          product('P-3', 'Shampoo tres', { price: 80, soldOut: true }),
        ],
      },
    }),
  );
});

const card = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('article').filter({ hasText: name });

test('prices, availability and an estimated total, also on WhatsApp', async ({ page }) => {
  await page.goto('/catalogo');
  await expect(card(page, 'Shampoo uno')).toContainText('$129.90');
  await expect(card(page, 'Shampoo dos')).toContainText('Precio por WhatsApp');
  await expect(card(page, 'Shampoo tres')).toContainText('Agotado');
  await expect(card(page, 'Shampoo tres').getByRole('button')).toHaveCount(0);

  await card(page, 'Shampoo uno')
    .getByRole('button', { name: /^Añadir/ })
    .click();
  await card(page, 'Shampoo uno')
    .getByRole('button', { name: /^Agregar una pieza/ })
    .click();
  await card(page, 'Shampoo dos')
    .getByRole('button', { name: /^Añadir/ })
    .click();
  await page.getByRole('button', { name: /^Mi lista/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  await expect(drawer.getByText('Total estimado (por confirmar)')).toBeVisible();
  await expect(drawer.getByText('$259.80', { exact: true })).toBeVisible();
  await expect(drawer.getByText('No incluye 1 producto sin precio o agotado.')).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  const { text } = await whatsappFrom(page, () =>
    drawer.getByRole('link', { name: 'Pedir por WhatsApp' }).click(),
  );
  expect(text).toContain(
    '• 2 × Shampoo uno (clave P-1) · $259.80\n• 1 × Shampoo dos (clave P-2)\n',
  );
  expect(text).toContain('Total estimado: $259.80 (por confirmar)\nNo incluye 1 producto');
});

test('the wholesale price applies from six pieces of the same product', async ({ page }) => {
  await page.goto('/catalogo');
  const four = card(page, 'Shampoo cuatro');
  await expect(four).toContainText('Mayoreo $80.50 c/u desde 6 piezas');
  await four.getByRole('button', { name: /^Añadir/ }).click();
  const more = four.getByRole('button', { name: /^Agregar una pieza/ });
  for (let pieces = 1; pieces < 5; pieces += 1) await more.click();
  await page.getByRole('button', { name: /^Mi lista/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  await expect(drawer.getByText('$500', { exact: true })).toBeVisible();
  await expect(drawer.getByText('Desde 6 piezas: $80.50 c/u')).toBeVisible();
  await drawer.getByRole('button', { name: /^Agregar una pieza/ }).click();
  await expect(drawer.getByText('$483', { exact: true })).toBeVisible();
  await expect(drawer.getByText('Precio de mayoreo: $80.50 c/u')).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  const { text } = await whatsappFrom(page, () =>
    drawer.getByRole('link', { name: 'Pedir por WhatsApp' }).click(),
  );
  expect(text).toContain('• 6 × Shampoo cuatro (clave P-4) · $483 (mayoreo)');
});

test('a sold-out product can still be asked for', async ({ page }) => {
  await page.goto('/producto/P-3/shampoo-tres');
  await expect(page.getByText('Agotado por ahora.')).toBeVisible();
  const main = page.getByRole('article', { name: 'Shampoo tres' });
  await expect(main.getByRole('button', { name: /^Añadir/ })).toHaveCount(0);
  await expect(main.getByRole('link', { name: 'Preguntar por WhatsApp' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});
