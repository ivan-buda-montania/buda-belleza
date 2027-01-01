import { expect, test } from './fixtures';

/** Smaller than a thumb. Links inside a sentence don't count, nor do cards that are all link. */
const small = () =>
  [
    ...document.querySelectorAll(
      'a, button, select, textarea, input:not([type=radio], [type=checkbox])',
    ),
  ]
    .filter((element) => element.checkVisibility({ visibilityProperty: true }))
    .filter((element) => !element.closest('[inert], p, .sr-only'))
    .filter((element) => getComputedStyle(element, '::after').position !== 'absolute')
    .map((element) => ({ element, box: element.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 1 && (box.width < 43.5 || box.height < 43.5))
    .map(({ element, box }) => {
      const name = element.getAttribute('aria-label') ?? element.textContent;
      return `${name}: ${Math.round(box.width)}×${Math.round(box.height)}`;
    });

for (const path of [
  '/',
  '/categoria/capilar',
  '/tonos/nefertiti',
  '/marca/kuul',
  '/producto/5609/kuul-aceite-de-argan',
  '/lista?p=5609:3',
  '/mayoristas',
  '/contacto',
  '/politica-de-envios',
]) {
  test(`everything on ${path} is as big as a thumb`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(small)).toEqual([]);
  });
}

test('the list and the menu are as big as a thumb', async ({ page }) => {
  await page.goto('/lista?p=5609:1');
  await page.getByRole('button', { name: 'Añadir todo a mi lista' }).click();
  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  await expect(drawer.getByText('1 producto · 1 pieza', { exact: true })).toBeVisible();
  expect(await page.evaluate(small)).toEqual([]);
  // The photo and the text lead to the product, the controls below don't.
  await drawer
    .getByRole('listitem')
    .first()
    .click({ position: { x: 20, y: 40 } });
  await expect(page).toHaveURL(/\/producto\/5609\//);

  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await expect(page.getByRole('dialog', { name: /men/i })).toBeVisible();
  expect(await page.evaluate(small)).toEqual([]);
});
