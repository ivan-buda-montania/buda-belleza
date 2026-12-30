import { expect, test, whatsappFrom } from './fixtures';

const submit = 'Continuar en WhatsApp';

test('the contact form opens WhatsApp with the message', async ({ page }) => {
  await page.goto('/contacto');
  await page.getByLabel('Nombre').fill('Ana');
  await page.getByLabel('Motivo').selectOption('Facturación');
  await page.getByLabel('Mensaje').fill('Necesito mi factura & el folio #12');
  const { number, text } = await whatsappFrom(page, () =>
    page.getByRole('button', { name: submit }).click(),
  );
  expect(number).toBe('528331057952');
  expect(text).toContain('Nombre: Ana\nMotivo: Facturación\n\nNecesito mi factura & el folio #12');
  expect(text).not.toContain('Negocio');

  // The site cannot know whether it was sent, so it must not claim so.
  await expect(page.getByRole('status')).toContainText('Falta un paso');
  await page.getByRole('button', { name: 'Corregir mis datos' }).click();
  await expect(page.getByLabel('Nombre')).toHaveValue('Ana');
});

test('the wholesale form asks for no RFC and opens WhatsApp', async ({ page }) => {
  await page.goto('/mayoristas');
  await expect(page.getByLabel('RFC')).toHaveCount(0);
  await page.getByRole('button', { name: submit }).click();
  await expect(page.getByLabel('Nombre')).toBeFocused();
  await expect(page.getByText('Escribe tu nombre.')).toBeVisible();

  await page.getByLabel('Nombre').fill('Luis');
  await page.getByLabel('Ciudad').fill('Altamira');
  await page.getByLabel('Giro').selectOption('Barbería');
  const { text } = await whatsappFrom(page, () =>
    page.getByRole('button', { name: submit }).click(),
  );
  expect(text).toContain('mayoreo');
  expect(text).toContain('Nombre: Luis\nCiudad: Altamira\nGiro: Barbería');
});

test('the branch card links to the map', async ({ page }) => {
  await page.goto('/contacto');
  const href = await page.getByRole('link', { name: 'Cómo llegar' }).getAttribute('href');
  expect(new URL(href ?? '').searchParams.get('query')).toBe(
    'Distribuidora de Belleza Coco, Benito Juárez 105A Sur, Zona Centro, 89400 Ciudad Madero, Tamaulipas',
  );
});

test('search engines read the same shop details people see', async ({ page }) => {
  await page.goto('/contacto');
  const json = await page.locator('script[type="application/ld+json"]').textContent();
  const store = JSON.parse(json ?? '')['@graph'][1];
  expect(store.name).toBe('Distribuidora de Belleza Coco');
  expect(store.alternateName).toBe('Buda Beauty');
  const card = page.getByRole('region', { name: 'Visítanos en Ciudad Madero' });
  await expect(card).toContainText(store.address.streetAddress);
  await expect(card).toContainText(store.telephone);
  await expect(card).toContainText('Domingo12:00 a 17:00');
});
