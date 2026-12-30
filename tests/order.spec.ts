import { expect, test, whatsappFrom } from './fixtures';

test('from search to a complete WhatsApp order', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('combobox', { name: 'Buscar productos' });
  await search.fill('tinte 6.3 nefertiti');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/catalogo\?q=/);

  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(1);
  await cards.getByRole('button', { name: /^Añadir/ }).click();
  await cards.getByRole('button', { name: /^Agregar una pieza/ }).click();

  await search.fill('champu kuul');
  await search.press('Enter');
  await cards
    .first()
    .getByRole('button', { name: /^Añadir/ })
    .click();

  const bar = page.getByRole('region', { name: 'Mi lista' });
  await bar.getByRole('button', { name: 'Ver mi lista (2)' }).click();

  const drawer = page.getByRole('dialog', { name: 'Mi lista' });
  await drawer.getByLabel('Nombre').fill('Ana');
  await drawer.getByRole('textbox', { name: 'Ciudad' }).fill('Tampico');
  await drawer.getByText('Recoger en Ciudad Madero').click();

  const { number, text } = await whatsappFrom(page, () =>
    drawer.getByRole('link', { name: 'Pedir por WhatsApp' }).click(),
  );
  expect(number).toBe('528331057952');
  expect(text).toContain('• 2 × TINTE NEFERTITI 6.3 (clave ');
  expect(text).toMatch(/• 1 × .*KUUL/);
  expect(text).toContain('Nombre: Ana\nCiudad: Tampico\nEntrega: Recoger en sucursal');

  // The sticky bar sends the same message, and everything survives a reload.
  await drawer.getByText('Entrega en Tampico, Ciudad Madero y Altamira').click();
  await expect(drawer.getByText('Te confirmamos costo y día antes de que pagues.')).toBeVisible();
  await page.reload();
  const again = await whatsappFrom(page, () =>
    bar.getByRole('link', { name: 'Pedir por WhatsApp' }).click(),
  );
  expect(again.text).toBe(
    text.replace(/Entrega: .*/, 'Entrega: Entrega local (Tampico, Ciudad Madero y Altamira)'),
  );
});

test('the optional details can stay empty', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('button', { name: /^Añadir/ })
    .first()
    .click();
  const { text } = await whatsappFrom(page, () =>
    page
      .getByRole('region', { name: 'Mi lista' })
      .getByRole('link', { name: 'Pedir por WhatsApp' })
      .click(),
  );
  expect(text).toContain('• 1 × ');
  // The order number is for the store only.
  expect(text).not.toMatch(/Nombre|Ciudad:|Entrega|Folio/);
});

test('the card button becomes a stepper and back', async ({ page }) => {
  await page.goto('/');
  const card = page.getByRole('article').first();
  await card.getByRole('button', { name: /^Añadir/ }).click();
  await expect(card.getByRole('button', { name: /^Agregar una pieza/ })).toBeFocused();

  const pieces = card.getByRole('textbox', { name: /^Piezas/ });
  await pieces.fill('24');
  await pieces.press('Enter');
  await expect(pieces).toHaveValue('24');

  // Clearing the field by accident must not lose the product.
  await pieces.fill('');
  await pieces.blur();
  await expect(pieces).toHaveValue('24');

  await pieces.fill('1');
  await pieces.press('Enter');
  await card.getByRole('button', { name: /^Quitar .* de la lista/ }).click();
  await expect(card.getByRole('button', { name: /^Añadir/ })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Mi lista' })).toHaveCount(0);
});

test('the first "Añadir" is on the first screen, with no sideways scroll', async ({ page }) => {
  for (const path of ['/', '/categoria/tintes', '/catalogo']) {
    await page.goto(path);
    const button = page.getByRole('button', { name: /^Añadir/ }).first();
    await expect(button).toBeInViewport({ ratio: 1 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);
  }
});

test('nothing floats over the add buttons', async ({ page }) => {
  await page.goto('/catalogo');
  await page
    .getByRole('button', { name: /^Añadir/ })
    .first()
    .click();
  const covered = await page.evaluate(() => {
    const bar = document.querySelector('section[aria-label="Mi lista"]')!.getBoundingClientRect();
    const header = document.querySelector('header')!.getBoundingClientRect();
    const failures: string[] = [];
    for (const button of document.querySelectorAll<HTMLElement>('article button')) {
      button.scrollIntoView({ block: 'center', behavior: 'instant' });
      const box = button.getBoundingClientRect();
      if (box.top < header.height || box.bottom > bar.top) continue;
      for (const x of [box.left + 6, box.right - 6]) {
        const top = document.elementFromPoint(x, box.top + box.height / 2);
        if (!top || !button.contains(top)) failures.push(button.getAttribute('aria-label') ?? '');
      }
    }
    return failures;
  });
  expect(covered).toEqual([]);
});

test('a search without results offers WhatsApp', async ({ page }) => {
  await page.goto('/catalogo?q=zzzzzz');
  const { text } = await whatsappFrom(page, () =>
    page.getByRole('link', { name: 'Preguntar por WhatsApp' }).click(),
  );
  expect(text).toContain('«zzzzzz»');
});

test('clearing the search brings the catalog back', async ({ page }) => {
  await page.goto('/catalogo?q=kuul');
  await page.getByRole('button', { name: 'Borrar la búsqueda' }).click();
  await expect(page).toHaveURL(/\/catalogo$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Catálogo');
});

test('choosing a suggested product opens its page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Buscar productos' }).fill('kuul 8.1');
  await page.getByRole('option', { name: /Tinte Kuul 8\.1 / }).click();
  await expect(page).toHaveURL(/\/producto\//);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tinte Kuul 8.1 · Rubio claro');
});
