import AxeBuilder from '@axe-core/playwright';
import { expect, test, whatsappFrom } from './fixtures';

test('a product has its own page, reached from the card', async ({ page }) => {
  await page.goto('/catalogo?q=tinte+6.3+nefertiti');
  await page
    .getByRole('article')
    .getByRole('link', { name: 'Tinte Nefertiti 6.3 · Rubio oscuro' })
    .click();
  await expect(page).toHaveURL(/\/producto\/[^/]+\/tinte-nefertiti-6-3$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Tinte Nefertiti 6.3 · Rubio oscuro',
  );
  await expect(page).toHaveTitle('Tinte Nefertiti 6.3 · Rubio oscuro — Buda Beauty');
  expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
    `https://buda.beauty${new URL(page.url()).pathname}`,
  );

  const product = page.getByRole('article', { name: 'Tinte Nefertiti 6.3 · Rubio oscuro' });
  const bar = page.getByRole('region', { name: 'Pedir Tinte Nefertiti 6.3 · Rubio oscuro' });
  await bar.getByRole('button', { name: /^Añadir/ }).click();
  await expect(bar.getByRole('textbox', { name: /^Piezas/ })).toHaveValue('1');
  const { text } = await whatsappFrom(page, () =>
    product.getByRole('link', { name: 'Preguntar por WhatsApp' }).click(),
  );
  expect(text).toContain('Me interesa TINTE NEFERTITI 6.3 (clave ');

  const delivery = page.getByRole('region', { name: 'Cómo lo recibes' });
  await expect(delivery.getByRole('listitem')).toHaveCount(3);
  await expect(delivery).toContainText('Recoger en Ciudad MaderoSin costo.');

  const related = page.getByRole('region', { name: 'También te puede interesar' });
  await expect(related.getByRole('article')).toHaveCount(4);
});

for (const width of [360, 390]) {
  test(`the button to order stays on screen at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/producto/5609/kuul-aceite-de-argan');
    const add = page.getByRole('button', { name: 'Añadir Kuul Aceite de argán a mi lista' });
    await expect(add).toHaveCount(1);
    for (const position of [0, 0.5, 1]) {
      await page.evaluate(
        (part) => window.scrollTo({ top: document.body.scrollHeight * part, behavior: 'instant' }),
        position,
      );
      await expect(add).toBeInViewport({ ratio: 1 });
    }
    expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // The end of the page is not under the bar.
    const [legal, bar] = await Promise.all([
      page.getByText('Hecho en México').boundingBox(),
      page.getByRole('region', { name: /^Pedir / }).boundingBox(),
    ]);
    expect(legal!.y + legal!.height).toBeLessThanOrEqual(bar!.y + 1);
  });
}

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

test('the list is shared from the icon next to emptying it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => Object.assign(Navigator.prototype, { share: undefined }));
  await page.goto('/lista?p=5609:2');
  await page.getByRole('button', { name: 'Añadir todo a mi lista' }).click();
  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  const share = drawer.getByRole('button', { name: 'Compartir mi lista' });
  await expect(share).toHaveText('');
  const [icon, empty] = await Promise.all([
    share.boundingBox(),
    drawer.getByRole('button', { name: 'Vaciar lista' }).boundingBox(),
  ]);
  expect(icon!.y).toBe(empty!.y);
  await share.click();
  await expect(drawer.getByText('Enlace copiado')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'https://buda.beauty/lista?p=5609:2',
  );
});

test('a colour order in a few taps', async ({ page }) => {
  await page.goto('/categoria/tintes');
  await page.getByRole('link', { name: 'Elegir por tono' }).click();
  await page
    .getByRole('main')
    .getByRole('link', { name: /^Nefertiti \d+ tonos/ })
    .click();
  await expect(page).toHaveURL(/\/tonos\/nefertiti$/);
  const level = page.getByRole('region', { name: '6 · Rubio oscuro' });
  await expect(level.getByRole('listitem')).toHaveText(
    ['6', '6.07', '6.22', '6.26', '6.3', '6.5', '6.66', '6.8', '6.88'],
    { useInnerText: true },
  );
  const shade = level.getByRole('button', { name: /Tinte Nefertiti 6\.3 .* a mi lista/ });
  await shade.click();
  await shade.click();
  await expect(shade).toHaveAccessibleName(/2 en tu lista/);
  // One too many: corrected on the spot, without opening the list.
  const strip = page.getByRole('region', { name: 'Último tono' });
  await shade.click();
  await strip.getByRole('button', { name: /^Quitar una pieza/ }).click();
  await expect(shade).toHaveAccessibleName(/2 en tu lista/);
  await level.getByRole('button', { name: /Nefertiti 6\.66 / }).click();
  // The POS misspells this one.
  await page.getByRole('button', { name: /Tinte Nefertiti 10\.02/ }).click();
  await expect(page.getByRole('button', { name: 'Mi lista (3)' })).toBeVisible();
});

test('an order can be repeated after emptying the list', async ({ page }) => {
  await page.goto('/producto/5609/kuul-aceite-de-argan');
  const bar = page.getByRole('region', { name: 'Pedir Kuul Aceite de argán' });
  await bar.getByRole('button', { name: /^Añadir/ }).click();
  await bar.getByRole('button', { name: /^Agregar una pieza/ }).click();
  await bar.getByRole('button', { name: /^Ver mi lista/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  await whatsappFrom(page, () => drawer.getByRole('link', { name: 'Pedir por WhatsApp' }).click());

  await expect(drawer.getByText('Pedidos anteriores')).toHaveCount(0);
  await drawer.getByRole('button', { name: 'Vaciar lista' }).click();
  await page.reload();
  await page.getByRole('button', { name: /^Abrir mi lista/ }).click();
  await drawer.getByRole('button', { name: /^Pedir de nuevo/ }).click();
  await expect(drawer.getByRole('textbox', { name: /^Piezas/ })).toHaveValue('2');
});

test('the last order is two taps from the home page, and nothing moves to show it', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Tu último pedido' })).toHaveCount(0);
  await page.evaluate(() => {
    const lines = [
      { id: '5609', quantity: 2 },
      { id: 'ya-no-existe', quantity: 1 },
    ];
    localStorage.setItem(
      'buda-belleza:orders:v1',
      JSON.stringify([{ at: '2026-01-05T18:00:00.000Z', lines }]),
    );
  });
  await page.addInitScript(() => {
    const shifts: number[] = [];
    Object.assign(window, { shifts });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        shifts.push((entry as unknown as { value: number }).value);
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.reload();
  const last = page.getByRole('region', { name: 'Tu último pedido' });
  await expect(last.getByText('Kuul Aceite de argán')).toBeVisible();
  const moved = await page.evaluate(() =>
    (window as unknown as { shifts: number[] }).shifts.reduce((sum, value) => sum + value, 0),
  );
  expect(moved).toBeLessThan(0.05);

  await last.getByRole('button', { name: /^Pedir de nuevo/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  await expect(drawer.getByRole('textbox', { name: /^Piezas/ })).toHaveValue('2');
  const { text } = await whatsappFrom(page, () =>
    drawer.getByRole('link', { name: 'Pedir por WhatsApp' }).click(),
  );
  expect(text).toContain('5609');
});

test('a shared list is only added when asked, and skips what is gone', async ({ page }) => {
  await page.goto('/lista?p=5609:3,7501438363215:1,ya-no-existe:2');
  await expect(page.getByText('2 productos · 1 ya no está en la tienda')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mi lista', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Añadir todo a mi lista' }).click();
  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  await expect(drawer.getByText('2 productos · 4 piezas')).toBeVisible();

  await page.goto('/lista?p=%3Cscript%3E');
  await expect(page.getByText('Este enlace no tiene productos de la tienda.')).toBeVisible();
});

test('from dyes, the 20 volume Kuul peroxide is three taps away', async ({ page }) => {
  await page.goto('/categoria/tintes');
  const choose = (facet: string, option: RegExp) =>
    page.getByRole('group', { name: facet }).getByRole('button', { name: option }).click();
  await choose('Tipo', /^Peróxidos/);
  await choose('Marca', /^Kuul/);
  await choose('Volumen', /^20 vol/);
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByRole('article').first()).toContainText('Kuul Peróxido 20 vol');

  // Combinations are not pages of their own for search engines.
  await expect(page).toHaveURL(/tipo=peroxido&marca=kuul&vol=20/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://buda.beauty/categoria/tintes',
  );
  const { violations } = await new AxeBuilder({ page }).exclude('[data-decorative]').analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);

  // They survive a visit to a product.
  await page.getByRole('article').first().getByRole('link').click();
  await expect(page).toHaveURL(/\/producto\//);
  await page.goBack();
  await expect(page.getByRole('article')).toHaveCount(2);
  await page.getByRole('button', { name: 'Quitar filtros' }).click();
  await expect(page.getByRole('article')).toHaveCount(24);
});

test('the addresses of shades and brands before they had pages still work', async ({ page }) => {
  await page.goto('/tonos?marca=voglia');
  await expect(page).toHaveURL(/\/tonos\/voglia$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tintes Voglia');
  await page.goto('/catalogo?marca=voglia');
  await expect(page.getByRole('button', { name: 'Quitar filtro Voglia' })).toBeVisible();
});

test('a dye leads to its line, and its brand to everything else', async ({ page }) => {
  await page.goto('/marca/kuul');
  await page.getByRole('main').getByRole('link', { name: 'Elegir tinte por tono' }).click();
  await expect(page).toHaveURL(/\/tonos\/kuul$/);
  await page.goto('/producto/5609/kuul-aceite-de-argan');
  await page.getByRole('main').getByRole('link', { name: 'Kuul', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Productos Kuul');
});
