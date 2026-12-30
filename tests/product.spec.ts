import { expect, test, whatsappFrom } from './fixtures';

test('a product has its own page, reached from the card', async ({ page }) => {
  await page.goto('/catalogo?q=tinte+6.3+nefertiti');
  await page.getByRole('article').getByRole('link', { name: 'TINTE NEFERTITI 6.3' }).click();
  await expect(page).toHaveURL(/\/producto\/[^/]+\/tinte-nefertiti-6-3$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TINTE NEFERTITI 6.3');
  await expect(page).toHaveTitle('TINTE NEFERTITI 6.3 — Buda Belleza');
  expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
    `https://buda.beauty${new URL(page.url()).pathname}`,
  );

  const product = page.getByRole('article', { name: 'TINTE NEFERTITI 6.3' });
  await product.getByRole('button', { name: /^Añadir/ }).click();
  await expect(product.getByRole('textbox', { name: /^Piezas/ })).toHaveValue('1');
  const { text } = await whatsappFrom(page, () =>
    product.getByRole('link', { name: 'Preguntar por WhatsApp' }).click(),
  );
  expect(text).toContain('Me interesa TINTE NEFERTITI 6.3 (clave ');

  const related = page.getByRole('region', { name: 'También te puede interesar' });
  await expect(related.getByRole('article')).toHaveCount(4);
});

test('old names in the address still lead to the product, unknown ones say so', async ({
  page,
}) => {
  await page.goto('/producto/5609/nombre-viejo');
  await expect(page).toHaveURL(/\/producto\/5609\/kuul-aceite-de-argan$/);
  await page.goto('/producto/no-existe/x');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/ya no está en la tienda/);
});

test('sharing copies the public address when there is no share sheet', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => Object.assign(Navigator.prototype, { share: undefined }));
  await page.goto('/producto/5609/kuul-aceite-de-argan');
  await page.getByRole('button', { name: 'Compartir' }).click();
  await expect(page.getByText('Enlace copiado')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'https://buda.beauty/producto/5609/kuul-aceite-de-argan',
  );
});

test('a colour order in a few taps', async ({ page }) => {
  await page.goto('/categoria/tintes');
  await page.getByRole('link', { name: 'Elegir por tono' }).click();
  await page.getByRole('button', { name: 'Nefertiti', exact: true }).click();
  const level = page.getByRole('region', { name: '6 · Rubio oscuro' });
  await expect(level.getByRole('listitem')).toHaveText(
    ['6', '6.07', '6.22', '6.26', '6.3', '6.5', '6.66', '6.8', '6.88'],
    { useInnerText: true },
  );
  const shade = level.getByRole('button', { name: /TINTE NEFERTITI 6\.3 a mi lista/ });
  await shade.click();
  await shade.click();
  await expect(shade).toHaveAccessibleName(/2 en tu lista/);
  await level.getByRole('button', { name: /NEFERTITI 6\.66 / }).click();
  // The POS misspells this one.
  await page.getByRole('button', { name: /TINTE NEFERTITI 10\.02/ }).click();
  await expect(page.getByRole('button', { name: 'Ver mi lista (3)' })).toBeVisible();
});

test('an order can be repeated after emptying the list', async ({ page }) => {
  await page.goto('/producto/5609/kuul-aceite-de-argan');
  const product = page.getByRole('article', { name: 'KUUL ACEITE DE ARGAN' });
  await product.getByRole('button', { name: /^Añadir/ }).click();
  await product.getByRole('button', { name: /^Agregar una pieza/ }).click();
  const bar = page.getByRole('region', { name: 'Mi lista' });
  await whatsappFrom(page, () => bar.getByRole('link', { name: 'Pedir por WhatsApp' }).click());

  await bar.getByRole('button', { name: /^Ver mi lista/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  await expect(drawer.getByText('Pedidos anteriores')).toHaveCount(0);
  await drawer.getByRole('button', { name: 'Vaciar lista' }).click();
  await page.reload();
  await page.getByRole('button', { name: /^Abrir mi lista/ }).click();
  await drawer.getByRole('button', { name: /^Pedir de nuevo/ }).click();
  await expect(drawer.getByRole('textbox', { name: /^Piezas/ })).toHaveValue('2');
});

test('a shared list is only added when asked, and skips what is gone', async ({ page }) => {
  await page.goto('/lista?p=5609:3,7501438363215:1,ya-no-existe:2');
  await expect(page.getByText('2 productos · 1 ya no están en la tienda')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Mi lista' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Añadir todo a mi lista' }).click();
  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  await expect(drawer.getByText('2 productos · 4 piezas')).toBeVisible();

  await page.goto('/lista?p=%3Cscript%3E');
  await expect(page.getByText('Este enlace no tiene productos de la tienda.')).toBeVisible();
});
