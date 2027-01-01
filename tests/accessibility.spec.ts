import AxeBuilder from '@axe-core/playwright';
import { guidePages } from '../src/data/guide-pages';
import { expect, test } from './fixtures';

const paths = [
  '/',
  '/catalogo',
  '/catalogo?q=zzzzzz',
  '/categoria/tintes',
  '/producto/5609/kuul-aceite-de-argan',
  '/producto/no-existe',
  '/tonos',
  '/tonos/kuul',
  '/marca/kuul',
  '/lista?p=5609:2',
  '/marcas',
  '/mayoristas',
  '/contacto',
  '/aviso-de-privacidad',
  '/terminos-de-venta',
  '/politica-de-envios',
  '/no-existe',
  ...guidePages.map(({ slug }) => `/guias/${slug}`),
];

/** Claims the owner has not confirmed, or asked to remove. */
const banned =
  /envío (es )?gratis|crédito|6,000|mínimo de \$|pedido mínimo|3,000|3,200|4,500|80 marcas|31 estados|Guadalajara|Monterrey|Insurgentes|centros? de distribución|@budabelleza\.mx/i;

for (const path of paths) {
  test(`${path} is accessible and makes no unconfirmed claims`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).exclude('[data-decorative]').analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
    expect(await page.locator('body').innerText()).not.toMatch(banned);
  });
}

test('the open list is accessible', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('button', { name: /^Añadir/ })
    .first()
    .click();
  await page.getByRole('button', { name: /^Abrir mi lista/ }).click();
  await expect(page.getByRole('dialog', { name: 'Mi lista' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
