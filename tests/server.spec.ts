import { guidePages } from '../src/data/guide-pages';
import { expect, test, whatsappFrom } from './fixtures';

/** One of each page the server writes. */
const PAGES: [path: string, heading: string | RegExp][] = [
  ['/', /^Belleza profesional/],
  ['/catalogo', 'Catálogo'],
  ['/catalogo?q=perox%20kuul&orden=nombre', 'Resultados para «perox kuul»'],
  ['/catalogo?marca=kuul&cat=tintes&tag=new', 'Catálogo'],
  ['/categoria/tintes', 'Tintes y Color'],
  ['/categoria/otros', 'Otros productos'],
  ['/categoria/tintes?tipo=peroxido&marca=kuul&vol=20&contenido=chico', 'Tintes y Color'],
  ['/categoria/capilar?cabello=rizado', 'Tratamiento Capilar'],
  ['/producto/5609/kuul-aceite-de-argan', 'Kuul Aceite de argán'],
  ['/tonos', 'Elige tu tono'],
  ['/tonos/kuul', 'Tintes Kuul'],
  ['/marcas', 'Nuestras marcas'],
  ['/marca/nutrapel', 'Productos Nutrapel'],
  ['/lista?p=5609:2', 'Lista compartida'],
  ['/mayoristas', /mayoreo/i],
  ['/contacto', /./],
  ['/politica-de-envios', /envíos/i],
  ['/no-existe', 'No encontramos esta página'],
  // Not published until a stylist checks it.
  ...guidePages.map(({ slug, title, reviewedBy }): [string, string] => [
    `/guias/${slug}`,
    reviewedBy ? title : 'No encontramos esta página',
  ]),
];

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const [path, heading] of PAGES) {
    test(`${path} can be read`, async ({ page }) => {
      await page.goto(path);
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { level: 1 })).toHaveText(heading);
      // Nothing waits, invisible, for the site's code.
      const transparent = await main.evaluate(
        (element) =>
          [...element.querySelectorAll('h1, h2, h3, p, a, img')].filter(
            (node) => node.checkVisibility() && !node.checkVisibility({ opacityProperty: true }),
          ).length,
      );
      expect(transparent).toBe(0);
    });
  }

  test('a product says what it is, where it belongs and how it arrives', async ({ page }) => {
    await page.goto('/producto/5609/kuul-aceite-de-argan');
    const main = page.getByRole('main');
    await expect(main.getByRole('link', { name: 'Tratamiento Capilar' })).toBeVisible();
    await expect(main.getByText('Clave 5609')).toBeVisible();
    await expect(main.getByText('Cómo lo recibes')).toBeVisible();
    await expect(main.getByRole('link', { name: 'Preguntar por WhatsApp' })).toHaveAttribute(
      'href',
      /^https:\/\/wa\.me\//,
    );
  });
});

for (const [path, heading] of PAGES) {
  test(`the app takes over ${path} without rewriting it`, async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      const missing = message.text().includes('Failed to load resource');
      if (message.type() === 'error' && !missing) problems.push(message.text());
    });
    // Marked before the app starts: a page written again would lose the mark.
    await page.addInitScript(() =>
      document.addEventListener('DOMContentLoaded', () =>
        document.querySelector('h1')?.setAttribute('data-from-server', ''),
      ),
    );
    await page.goto(path);
    await expect(page.locator('h1[data-from-server]')).toHaveText(heading);
    // It works: the menu opens. The product page has its own bar instead.
    if (!path.startsWith('/producto')) {
      await page.getByRole('button', { name: 'Categorías' }).last().click();
      await expect(page.getByRole('dialog', { name: 'Categorías' })).toBeVisible();
    }
    await expect(page.locator('h1[data-from-server]')).toHaveCount(1);
    expect(problems).toEqual([]);
  });
}

test('the list is there after the server writes the page', async ({ page }) => {
  await page.goto('/producto/5609/kuul-aceite-de-argan');
  await page
    .getByRole('region', { name: 'Pedir Kuul Aceite de argán' })
    .getByRole('button', { name: /^Añadir/ })
    .click();
  await page.goto('/categoria/capilar');
  await expect(page.getByRole('button', { name: 'Mi lista (1)' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Mi lista (1)' })).toBeVisible();
});

/** Opens a page whose code does not arrive until the returned function is called. */
async function openSlowly(page: import('@playwright/test').Page, path: string) {
  let start = () => {};
  const ready = new Promise<void>((resolve) => (start = resolve));
  await page.route('**/assets/*.js', async (route) => {
    await ready;
    await route.fallback();
  });
  await page.goto(path, { waitUntil: 'commit' });
  return start;
}

test('a tap before the app is ready is not lost', async ({ page }) => {
  const start = await openSlowly(page, '/categoria/tintes');
  await page
    .getByRole('button', { name: /^Añadir/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Mi lista', exact: true })).toBeVisible();
  start();
  await expect(page.getByRole('button', { name: 'Mi lista (1)' })).toBeVisible();
});

test('nor are several, in the order they were made', async ({ page }) => {
  const start = await openSlowly(page, '/categoria/tintes');
  const tap = (facet: string, option: RegExp) =>
    page.getByRole('group', { name: facet }).getByRole('button', { name: option }).click();
  await tap('Tipo', /^Peróxidos/);
  await tap('Marca', /^Kuul/);
  // Once more, out of impatience: still one choice.
  await tap('Marca', /^Kuul/);
  start();
  await expect(page).toHaveURL(/\?tipo=peroxido&marca=kuul$/);
  await tap('Volumen', /^20 vol/);
  await expect(page).toHaveURL(/vol=20/);
});

test('nor is what was written', async ({ page }) => {
  const start = await openSlowly(page, '/contacto');
  await page.getByLabel('Nombre').fill('Ana');
  await page.getByLabel('Motivo').selectOption('Facturación');
  await page.getByLabel('Mensaje').fill('Necesito mi factura');
  const { text } = await whatsappFrom(page, async () => {
    await page.getByRole('button', { name: 'Continuar en WhatsApp' }).click();
    start();
  });
  expect(text).toContain('Nombre: Ana\nMotivo: Facturación\n\nNecesito mi factura');
  await expect(page).toHaveURL(/\/contacto$/);
});

test('searching does not wait for the app', async ({ page }) => {
  await openSlowly(page, '/');
  // The one for computers hides as soon as the styles arrive.
  await expect(page.getByRole('combobox')).toHaveCount(1);
  await page.getByRole('combobox').fill('perox kuul');
  await page.getByRole('combobox').press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Resultados para «perox kuul»');
});

test('former addresses answer with a permanent redirect', async ({ request }) => {
  for (const [from, to] of [
    ['/tonos?marca=kuul', '/tonos/kuul'],
    ['/producto/5609', '/producto/5609/kuul-aceite-de-argan'],
  ]) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    expect(response.headers().location).toBe(to);
  }
});
