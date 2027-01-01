import AxeBuilder from '@axe-core/playwright';
import type { Browser, Page } from '@playwright/test';
import { createFolio } from '../src/lib/folio';
import { expect, test } from './fixtures';

/** Charges with the simulator: backend/src/local.ts never reaches pey from the tests. */
const BACKEND = 'http://localhost:4174';
const PHONE = '5500001234';

async function expectAccessible(page: Page) {
  const checks = [
    new AxeBuilder({ page }),
    // With the size of what is pressed. The store's fixed bar covers part of its footer.
    new AxeBuilder({ page }).include('main').withTags(['wcag22aa']),
  ];
  for (const check of checks) {
    const { violations } = await check.analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** An order from the store, open in the panel. */
async function openOrder(page: Page) {
  const folio = createFolio();
  const lines = [{ id: '5609', quantity: 2 }];
  const order = { folio, lines, name: 'Petra Ensayo', city: 'Tampico' };
  expect((await page.request.post(`${BACKEND}/api/orders`, { data: order })).ok()).toBe(true);
  await page.goto('/admin');
  await page.getByLabel('Correo').fill('demo@local.test');
  await page.getByLabel('Contraseña').fill('demo-local');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('button', { name: 'Pedidos' }).click();
  await page.getByLabel('Buscar pedidos').fill(folio);
  await page.getByRole('list', { name: 'Pedidos' }).locator('summary').click();
  return { folio, panel: page.getByRole('region', { name: `Cobro de ${folio}` }) };
}

/** Confirms at $1.25 each plus $2 of delivery, charges and returns the link. */
async function charge(page: Page) {
  const { folio, panel } = await openOrder(page);
  await panel.getByRole('button', { name: 'Confirmar' }).click();
  const dialog = page.getByRole('dialog', { name: `Confirmar ${folio}` });
  // Made up by the local server, always under $10.
  const price = Number(await dialog.getByLabel('Precio (MXN)').inputValue());
  expect(price).toBeGreaterThan(0);
  expect(price).toBeLessThan(10);
  await expectAccessible(page);
  await dialog.getByLabel('Precio (MXN)').fill('');
  await dialog.getByRole('button', { name: 'Confirmar pedido' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Escribe el precio');
  await dialog.getByLabel('Precio (MXN)').fill('1.25');
  await dialog.getByLabel('Envío (MXN)').fill('2');
  await expect(dialog.getByText('$4.50')).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirmar pedido' }).click();
  await expect(dialog).toBeHidden();

  await panel.getByRole('button', { name: 'Generar cobro' }).dblclick();
  await expect(panel.getByText('Pendiente')).toBeVisible();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await panel.getByRole('button', { name: 'Copiar enlace' }).click();
  await expect(panel.getByRole('status')).toHaveText('Enlace copiado.');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/pagar\/[A-Za-z0-9_-]{22}$/);
  expect(link).not.toContain(folio);
  const message = await panel
    .getByRole('link', { name: 'Enviar por WhatsApp' })
    .getAttribute('href');
  const text = new URL(message!).searchParams.get('text');
  expect(text).toContain(link);
  expect(text).toContain('$4.50');
  return { folio, panel, link };
}

/** Pays in the simulator, as the customer would in the bank's app. */
async function pay(page: Page, folio: string, kind: 'QR' | 'Notificación', button: string) {
  await page.goto(`${BACKEND}/simulador`);
  const row = page.getByRole('listitem').filter({ hasText: folio }).filter({ hasText: kind });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: button, exact: true }).click();
}

async function customerPage(browser: Browser, link: string) {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(link);
  return page;
}

test('an order is confirmed, charged to a phone and paid', async ({ page, browser }) => {
  const { folio, panel, link } = await charge(page);
  await expectAccessible(page);

  const customer = await customerPage(browser, link);
  const main = customer.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Paga tu pedido');
  await expect(main).toContainText(folio);
  await expect(main).toContainText('$4.50');
  await expect(customer.locator('body')).not.toContainText(/Petra/);
  await expect(customer.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(main.getByRole('img', { name: /Código QR/ })).toBeVisible();
  // On a phone, sending it to the bank comes first.
  await expect(main.getByRole('heading', { level: 2 })).toHaveText([
    'En tu teléfono',
    'Con código QR',
  ]);
  const order = await main
    .getByRole('heading', { level: 2 })
    .evaluateAll((titles) => titles.map((title) => title.getBoundingClientRect().top));
  expect(order[0]).toBeLessThan(order[1]);
  await expectAccessible(customer);
  for (const control of await main.locator('button, a, input').all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }

  const send = main.getByRole('button', { name: 'Enviar cobro a mi banco' });
  const phone = main.getByLabel('Teléfono registrado en tu banco');
  await phone.fill('833 123');
  await send.click();
  await expect(main.getByRole('alert')).toHaveText('Escribe los 10 dígitos de tu teléfono.');
  await phone.fill('00 0000 0000');
  await send.click();
  await expect(main.getByRole('alert')).toContainText('No pudimos enviarlo a ese número');
  await phone.fill(`+52 ${PHONE}`);
  await send.click();
  const sent = main.getByText('Enviamos el cobro a tu banco.');
  await expect(sent).toBeFocused();
  await expect(customer.locator('body')).not.toContainText(PHONE);
  await expectAccessible(customer);

  const bank = await page.context().newPage();
  await pay(bank, folio, 'Notificación', 'Pagar');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Recibimos tu pago', {
    timeout: 10_000,
  });
  await expect(main.getByRole('img')).toHaveCount(0);
  await expectAccessible(customer);
  await expect(panel.getByText('Pagado')).toBeVisible({ timeout: 15_000 });
  await expect(panel.getByRole('button', { name: 'Generar cobro' })).toHaveCount(0);
  await expectAccessible(page);
  await customer.context().close();
});

test('another amount is left for a person to review', async ({ page, browser }) => {
  const { folio, panel, link } = await charge(page);
  const customer = await customerPage(browser, link);
  await expect(customer.getByRole('img', { name: /Código QR/ })).toBeVisible();
  const bank = await page.context().newPage();
  await pay(bank, folio, 'QR', 'Pagar $0.01 de más');
  await expect(customer.getByRole('heading', { level: 1 })).toHaveText(
    'Estamos revisando tu pago',
    {
      timeout: 10_000,
    },
  );
  await expectAccessible(customer);
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(panel).toContainText('el monto no es el que se pidió');
  await expect(panel.getByText('Revisar')).toBeVisible();
  await customer.context().close();
});

test('a wrong link says so, once', async ({ page }) => {
  let asked = 0;
  await page.route('**/api/pay', (route) => {
    asked += 1;
    return route.continue();
  });
  await page.goto(`/pagar/${'x'.repeat(22)}`);
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'Este enlace no es válido o ya no existe.',
  );
  await expectAccessible(page);
  await page.waitForTimeout(6000);
  expect(asked).toBe(1);
});
