import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import writeExcelFile from 'write-excel-file/universal-single-thread';
import { expect, test, whatsappFrom, withoutServerContent } from './fixtures';

/** The same address as the site, as in production. */
const BACKEND = 'http://localhost:4174';

// They share one backend, so they run in order; each uses its own products.
test.describe.configure({ mode: 'default' });

async function signIn(page: Page, email = 'demo@local.test', password = 'demo-local') {
  await page.goto('/admin');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

const list = (page: Page) => page.getByRole('list', { name: 'Productos' }).getByRole('listitem');
const search = (page: Page, text: string) =>
  page.getByRole('searchbox', { name: 'Buscar productos' }).fill(text);

async function addProduct(page: Page, id: string, name: string) {
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo producto' });
  await dialog.getByLabel('Nombre').fill(name);
  await dialog.getByLabel('Clave').fill(id);
  await dialog.getByLabel('Precio (MXN)').fill('129.50');
  await dialog.getByLabel('Descripción').fill(`Descripción de ${id}.`);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
}

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('only staff get in', async ({ page, request }) => {
  await signIn(page, 'demo@local.test', 'incorrecta');
  await expect(page.getByRole('alert')).toContainText('no son correctos');
  await signIn(page, 'cliente@local.test');
  await expect(page.getByRole('alert')).toContainText('no tiene permiso');
  await expect(list(page)).toHaveCount(0);
  for (const path of ['products', 'publish', 'uploads', 'brands', 'categories', 'orders/delete']) {
    expect((await request.post(`${BACKEND}/api/${path}`, { data: {} })).status()).toBe(401);
  }
  for (const path of ['catalog', 'activity']) {
    expect((await request.get(`${BACKEND}/api/${path}`)).status()).toBe(401);
  }
});

test('a new person replaces the temporary password, stays signed in and can leave', async ({
  page,
}) => {
  await signIn(page, 'nueva@local.test', 'temporal');
  await page.getByLabel('Nueva contraseña').fill('corta');
  await page.getByRole('button', { name: 'Guardar y entrar' }).click();
  await expect(page.getByRole('alert')).toContainText('10 caracteres');
  await page.getByLabel('Nueva contraseña').fill('una-buena-clave-1');
  await page.getByRole('button', { name: 'Guardar y entrar' }).click();
  await expect(list(page).first()).toBeVisible();
  await page.reload();
  await expect(list(page).first()).toBeVisible();
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
});

test('login, list, editor, Excel and selection are accessible at phone size', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/admin');
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  await expectAccessible(page);
  await signIn(page);
  await expect(list(page).first()).toBeVisible();
  await expectAccessible(page);
  await list(page).first().getByRole('checkbox').check();
  await expect(page.getByRole('region', { name: 'Cambiar seleccionados' })).toBeVisible();
  await expectAccessible(page);
  await list(page).first().getByRole('checkbox').uncheck();
  await list(page).first().getByRole('button').first().click();
  await expect(page.getByRole('dialog', { name: 'Editar producto' })).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Excel' }).click();
  await expect(page.getByRole('dialog', { name: 'Cambios con Excel' })).toBeVisible();
  await expectAccessible(page);
});

test('add, edit, delete, undo and restore', async ({ page }) => {
  await signIn(page);
  await addProduct(page, 'E2E-1', 'Zeta prueba uno');
  await search(page, 'zeta prueba uno');
  await expect(list(page)).toHaveCount(1);
  await expect(list(page).first()).toContainText('$129.50');

  await list(page).first().getByRole('button', { name: /^Zeta/ }).click();
  await page.getByLabel('Precio (MXN)').fill('-4');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('mayor que cero');
  await page.getByLabel('Precio (MXN)').fill('150');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(list(page).first()).toContainText('$150');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(list(page).first()).toContainText('$129.50');

  await list(page).first().getByRole('button', { name: /^Zeta/ }).click();
  await page.getByRole('button', { name: 'Eliminar' }).click();
  await expect(list(page)).toHaveCount(0);
  await page.getByRole('button', { name: /^Eliminados/ }).click();
  await page.getByRole('button', { name: 'Restaurar Zeta prueba uno' }).click();
  await page.getByRole('button', { name: /^Todos/ }).click();
  await expect(list(page)).toHaveCount(1);
});

test('a used code is refused with a clear reason', async ({ page }) => {
  await signIn(page);
  await addProduct(page, 'E2E-2', 'Zeta prueba dos');
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  await page.getByLabel('Nombre').fill('Otro');
  await page.getByLabel('Clave').fill('E2E-2');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Ya existe');
});

test('an edit made meanwhile by someone else is not overwritten', async ({ page, context }) => {
  await signIn(page);
  await addProduct(page, 'E2E-3', 'Zeta prueba tres');
  const other = await context.newPage();
  await other.goto('/admin');
  await search(other, 'zeta prueba tres');
  await expect(list(other)).toHaveCount(1);

  await search(page, 'zeta prueba tres');
  await list(page).first().getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Ocultar' }).click();
  await expect(list(page).first()).toContainText('Oculto');

  await list(other).first().getByRole('checkbox').check();
  await other.getByRole('button', { name: 'Destacar', exact: true }).click();
  await expect(other.getByRole('alert')).toContainText('Alguien más cambió');
  await expect(list(other).first()).toContainText('Oculto');
});

test('a phone photo is shrunk, uploaded and leaves the to-do list', async ({ page, request }) => {
  await signIn(page);
  await addProduct(page, 'E2E-4', 'Zeta prueba cuatro');
  await page.getByRole('button', { name: /^Sin foto/ }).click();
  await search(page, 'zeta prueba cuatro');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 3000;
    canvas.height = 2000;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'teal';
    context.fillRect(500, 500, 2000, 1000);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page
    .getByLabel('Agregar foto a Zeta prueba cuatro')
    .setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.getByText('Foto guardada')).toBeVisible();
  await expect(list(page)).toHaveCount(0);

  await page.getByRole('button', { name: /^Todos/ }).click();
  const image = list(page).first().locator('img');
  await expect(image).toHaveAttribute('src', /\/products\/[0-9a-f-]+\.jpg$/);
  const stored = await request.get((await image.getAttribute('src'))!);
  expect(stored.headers()['content-type']).toBe('image/jpeg');
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]))
    .toEqual([900, 600]);

  await list(page).first().getByRole('button', { name: /^Zeta/ }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'nota.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('no soy una foto'),
  });
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('No pudimos abrir');
});

test('bulk changes apply to every match and can be undone', async ({ page }) => {
  await signIn(page);
  await page.getByLabel('Categoría').selectOption('capilar');
  await page.getByRole('button', { name: /^Seleccionar \d/ }).click();
  const total = Number(
    /\d+/.exec(await page.getByRole('region', { name: 'Cambiar seleccionados' }).innerText())![0],
  );
  await page.getByRole('button', { name: 'Ocultar' }).click();
  await expect(page.getByRole('button', { name: `Ocultos ${total}` })).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByRole('button', { name: 'Ocultos 0' })).toBeVisible();

  await list(page).first().getByRole('checkbox').check();
  await page.getByLabel('Mover a otra categoría').selectOption('otros');
  await expect(page.getByRole('button', { name: `Todos ${total - 1}` })).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByRole('button', { name: `Todos ${total}` })).toBeVisible();
});

test('Excel: download, preview and save', async ({ page }) => {
  await signIn(page);
  await addProduct(page, 'E2E-5', 'Zeta prueba cinco');
  await page.getByRole('button', { name: 'Excel' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar catálogo' }).click(),
  ]);
  const picker = page.getByRole('dialog').locator('input[type=file]');
  // What we export must come back without a single change.
  await picker.setInputFiles(await download.path());
  await expect(page.getByText(/^Nuevos: 0 · Con cambios: 0 · Sin cambios: 4\d\d$/)).toBeVisible();
  await expect(page.getByText('Estas filas no se guardarán')).toBeHidden();

  const cells = (...values: (string | number)[]) =>
    values.map((value) =>
      typeof value === 'number' ? { type: Number, value } : { type: String, value },
    );
  const blob = await writeExcelFile([
    cells('Clave', 'Nombre', 'Categoría', 'Precio'),
    cells('E2E-5', 'Zeta prueba cinco', 'tintes', 88),
    cells('E2E-6', 'Zeta prueba seis', 'tintes', 45),
    cells('E2E-7', 'Zeta prueba siete', 'inventada', 45),
  ]).toBlob();
  await picker.setInputFiles({
    name: 'cambios.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(await blob.arrayBuffer()),
  });
  await expect(page.getByText('Nuevos: 1 · Con cambios: 1 · Sin cambios: 0')).toBeVisible();
  await expect(page.getByText('Precio: 129.5 → 88')).toBeVisible();
  await expect(page.getByText(/Fila 4: La categoría «inventada» no existe/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar 2 cambios' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await search(page, 'zeta prueba');
  await expect(list(page).filter({ hasText: 'Zeta prueba cinco' })).toContainText('$88');
  await expect(list(page).filter({ hasText: 'Zeta prueba seis' })).toContainText('$45');
});

test('saving updates the store by itself, and staff data never gets there', async ({
  page,
  request,
}) => {
  const published = async () => (await request.get(`${BACKEND}/catalog/catalog.json`)).text();
  await signIn(page);
  await addProduct(page, 'E2E-8', 'Zeta prueba ocho');
  await expect(page.getByText(/^Producto agregado\. Se verá en la tienda/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Publicar|Reintentar/ })).toHaveCount(0);
  expect(await published()).toContain('Zeta prueba ocho');
  expect(await published()).toContain('"price":129.5');
  expect(await published()).not.toMatch(/updatedBy|demo@local/);

  await page.goto('/catalogo?q=zeta+prueba+ocho');
  await page.getByRole('link', { name: 'Zeta prueba ocho', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zeta prueba ocho');
  await expect(page.getByText('Descripción de E2E-8.')).toBeVisible();
  await page.goto('/admin');
  await search(page, 'zeta prueba ocho');
  await list(page).first().getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Ocultar' }).click();
  await expect(list(page).first()).toContainText('Oculto');
  await page.goto('/catalogo?q=zeta+prueba+ocho');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Zeta prueba ocho', exact: true })).toHaveCount(0);
});

test('when the store cannot be updated the panel says so and tries again', async ({ page }) => {
  await signIn(page);
  await expect(list(page).first()).toBeVisible();
  await page.route(`${BACKEND}/api/products`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), published: null } });
  });
  await addProduct(page, 'E2E-9', 'Zeta prueba nueve');
  await expect(page.getByText('Producto agregado, pero la tienda no se actualizó.')).toBeVisible();
  const notice = page.getByRole('region', { name: 'Cambios sin llegar a la tienda' });
  await expect(notice).toContainText('Un producto con cambios');
  await expectAccessible(page);
  await notice.getByRole('button', { name: 'Reintentar' }).click();
  await expect(notice).toHaveCount(0);
});

test('a new category and a wholesale price reach the store', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo producto' });
  await dialog.getByLabel('Nombre').fill('Zeta prueba diez');
  await dialog.getByLabel('Clave').fill('E2E-10');
  await dialog.getByLabel('Precio (MXN)').fill('100');
  await dialog.getByLabel('Precio a mayoreo').fill('120');
  await dialog.getByLabel('Categoría').selectOption('+ Agregar categoría');
  const name = dialog.getByLabel('Nombre de la categoría nueva');
  await name.fill('Uñas');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByRole('alert')).toContainText('menor que el precio normal');
  await dialog.getByLabel('Precio a mayoreo').fill('80');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Esa categoría ya existe');
  await name.fill('Pestañas postizas');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();

  await page.getByLabel('Categoría').selectOption('Pestañas postizas');
  await expect(list(page)).toHaveCount(1);
  await expect(list(page).first()).toContainText('$100 · Mayoreo $80');

  await page.goto('/categoria/pestanas-postizas');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pestañas postizas');
  await expect(page.getByRole('heading', { name: /^Cómo elegir/ })).toHaveCount(0);
  await expect(page.getByRole('article')).toContainText('Mayoreo $80 c/u desde 6 piezas');
  await expectAccessible(page);
});

test('the store still works when the backend is down', async ({ page }) => {
  await withoutServerContent(page);
  for (const path of ['api', 'catalog']) {
    await page.route(`${BACKEND}/${path}/**`, (route) => route.abort());
  }
  await page.goto('/catalogo');
  await expect(page.getByRole('button', { name: /^Añadir/ }).first()).toBeVisible();
});

test('an order reaches WhatsApp and the panel, and its folio stays in the panel', async ({
  page,
}) => {
  await Promise.all([
    page.waitForResponse(`${BACKEND}/api/events`),
    page.goto('/catalogo?q=palabra+rarisima'),
  ]);
  await page.goto('/producto/5609/kuul-aceite-de-argan');
  await page.getByRole('button', { name: 'Añadir Kuul Aceite de argán a mi lista' }).click();
  await page.getByRole('button', { name: /^Ver mi lista/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  await expect(drawer.getByText(/guardamos tu lista y estos datos/)).toBeVisible();
  await drawer.getByLabel('Nombre').fill('Zoila Prueba');
  const send = () =>
    whatsappFrom(page, () => drawer.getByRole('link', { name: 'Pedir por WhatsApp' }).click());
  const { text } = await send();
  expect(text).toContain('KUUL ACEITE DE ARGAN');
  expect(text).not.toMatch(/folio|BB-/i);
  // Coming back and tapping again is the same order; a changed list is another one.
  expect((await send()).text).toBe(text);
  await drawer.getByRole('button', { name: /^Agregar una pieza/ }).click();
  expect((await send()).text).toContain('2 × KUUL ACEITE DE ARGAN');
  await expect(page.locator('body')).not.toContainText(/folio|BB-\d/i);

  await signIn(page);
  await expect(list(page).first()).toBeVisible();
  await page.getByRole('button', { name: 'Pedidos' }).click();
  const orders = page.getByRole('list', { name: 'Pedidos' }).locator('details');
  await page.getByLabel('Buscar pedidos').fill('zoila');
  await expect(orders).toHaveCount(2);
  const first = orders.filter({ hasText: '1 × KUUL' });
  const folio = /BB-\d{6}-[2-9A-Z]{5}/.exec((await first.locator('summary').textContent())!)![0];
  await page.getByLabel('Buscar pedidos').fill(folio);
  await expect(orders).toHaveCount(1);
  await orders.locator('summary').click();
  await expect(orders).toContainText('1 × KUUL ACEITE DE ARGAN (5609)');
  const missed = page.getByRole('heading', { name: 'Buscado sin encontrar' }).locator('..');
  await expect(missed).toContainText('palabra rarisima');
  await expectAccessible(page);

  await page.getByRole('button', { name: `Eliminar pedido ${folio}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar', exact: true }).click();
  await expect(page.getByText('Ningún pedido coincide.')).toBeVisible();
  await page.getByRole('button', { name: 'Volver a productos' }).click();
  await expect(list(page).first()).toBeVisible();
});

test('WhatsApp opens even when the order cannot be saved', async ({ page }) => {
  await page.route(`${BACKEND}/api/**`, (route) => route.abort());
  await page.goto('/producto/5609/kuul-aceite-de-argan');
  await page.getByRole('button', { name: 'Añadir Kuul Aceite de argán a mi lista' }).click();
  await page.getByRole('button', { name: /^Ver mi lista/ }).click();
  const { text } = await whatsappFrom(page, () =>
    page
      .getByRole('dialog', { name: 'Mi lista' })
      .getByRole('link', { name: 'Pedir por WhatsApp' })
      .click(),
  );
  expect(text).toContain('• 1 × KUUL ACEITE DE ARGAN');
});
