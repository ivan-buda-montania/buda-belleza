import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CatalogFile } from '../../src/types/product.ts';
import { renderProductPage, renderSitemap } from '../src/pages.ts';

const shell = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const catalog: CatalogFile = {
  brands: [{ id: 'kuul', name: 'Kuul' }],
  products: [
    {
      id: 'P-1',
      name: 'Tinte "Ñandú" </script><b> $& 8.1',
      categorySlug: 'tintes',
      brandId: 'kuul',
      price: 129.5,
      image: '/products/a.jpg',
    },
    { id: 'P-2', name: 'Agotado', categorySlug: 'otros', price: 10, soldOut: true },
  ],
};
const page = (path: string) => renderProductPage(shell, catalog, path);
const count = (html: string, text: string) => html.split(text).length - 1;

test('a product page carries its own preview, once, and still loads the app', () => {
  const { status, html } = page('/producto/P-1/cualquier-cosa');
  assert.equal(status, 200);
  for (const tag of ['<title>', 'rel="canonical"', 'name="description"', 'og:title', 'og:image']) {
    assert.equal(count(html, tag), 1, tag);
  }
  assert.match(html, /og:image" content="https:\/\/buda\.beauty\/products\/a\.jpg"/);
  assert.match(html, /href="https:\/\/buda\.beauty\/producto\/P-1\/tinte-nandu-script-b-8-1"/);
  assert.match(html, /\$129\.50 \(precio por confirmar\) · Kuul · Clave P-1/);
  assert.match(html, /<div id="root"><\/div>/);
  assert.match(html, /src="\/src\/main\.tsx"/);
});

test('names cannot inject markup', () => {
  const { html } = page('/producto/P-1');
  assert.equal(count(html, '<b>'), 0);
  const json = /ld\+json">(.*?)<\/script>/s.exec(html)![1];
  assert.equal(JSON.parse(json).name, catalog.products[0].name);
  assert.equal(JSON.parse(json).offers.price, 129.5);
});

test('sold out, unknown, malformed and missing-catalog pages', () => {
  assert.match(page('/producto/P-2').html, /OutOfStock/);
  assert.equal(page('/producto/nada').status, 404);
  assert.match(page('/producto/nada').html, /noindex/);
  assert.equal(page('/producto/%E0%A4%A').status, 404);
  assert.deepEqual(renderProductPage(shell, null, '/producto/P-1'), { status: 200, html: shell });
});

test('the sitemap lists every product', () => {
  assert.equal(count(renderSitemap(catalog), '/producto/'), 2);
});
