import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CatalogFile } from '../../src/types/product.ts';
import { publicPaths } from '../../src/lib/page-head.ts';
import { renderPage, renderSitemap } from '../src/pages.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const shell = read('../../index.html');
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
const PRODUCT = '/producto/P-1/tinte-nandu-script-b-8-1';
const page = (path: string) => renderPage(shell, catalog, path);
const count = (html: string, text: string) => html.split(text).length - 1;

test('a product page carries its own preview, once, and still loads the app', () => {
  const { status, html } = page(PRODUCT);
  assert.equal(status, 200);
  for (const tag of ['<title>', 'rel="canonical"', 'name="description"', 'og:title', 'og:image']) {
    assert.equal(count(html, tag), 1, tag);
  }
  assert.match(html, /og:image" content="https:\/\/buda\.beauty\/products\/a\.jpg"/);
  assert.ok(html.includes(`href="https://buda.beauty${PRODUCT}"`));
  assert.match(html, /\$129\.50 \(precio por confirmar\) · Kuul · Clave P-1/);
  assert.match(html, /<div id="root"><\/div>/);
  assert.match(html, /src="\/src\/main\.tsx"/);
});

test('names cannot inject markup', () => {
  const { html } = page(PRODUCT);
  assert.equal(count(html, '<b>'), 0);
  const json = /ld\+json">(.*?)<\/script>/s.exec(html)![1];
  assert.equal(JSON.parse(json).name, catalog.products[0].name);
  assert.equal(JSON.parse(json).offers.price, 129.5);
});

test('sold out and missing-catalog pages', () => {
  assert.match(page('/producto/P-2/agotado').html, /OutOfStock/);
  assert.deepEqual(renderPage(shell, null, PRODUCT), { status: 200, html: shell });
});

test('what does not exist answers 404 and stays out of search results', () => {
  for (const path of [
    '/producto/nada',
    '/producto/%E0%A4%A',
    '/categoria/no-existe',
    // Valid, but with nothing published.
    '/categoria/unas',
    '/catalogo/extra',
    '/no-existe',
    '/constructor',
  ]) {
    const { status, html } = page(path);
    assert.equal(status, 404, path);
    assert.match(html, /name="robots" content="noindex"/);
    assert.equal(count(html, 'rel="canonical"'), 0);
  }
});

test('shared lists and the panel work but are not indexed', () => {
  for (const path of ['/lista', '/admin']) {
    assert.equal(page(path).status, 200);
    assert.match(page(path).html, /name="robots" content="noindex"/);
  }
});

test('other spellings of an address lead to the official one', () => {
  for (const [path, location] of [
    ['/producto/P-1', PRODUCT],
    ['/producto/P-1/nombre-viejo', PRODUCT],
    ['/categoria/tintes/', '/categoria/tintes'],
    ['//catalogo', '/catalogo'],
  ]) {
    assert.deepEqual(page(path), { status: 301, html: '', location });
  }
  // Never to another site.
  assert.equal(page('//example.com').location, undefined);
});

test('every address in the sitemap has its own title, description and canonical', () => {
  const published: CatalogFile = JSON.parse(read('../../src/data/catalog.json'));
  const paths = publicPaths(published);
  assert.equal(count(renderSitemap(published), '<loc>'), paths.length);
  const seen = new Map<string, string>();
  for (const path of paths) {
    const { status, html } = renderPage(shell, published, path);
    assert.equal(status, 200, path);
    const [title, description] = [
      /<title>([^<]+)<\/title>/,
      /name="description" content="([^"]+)"/,
    ].map((pattern) => pattern.exec(html)![1]);
    for (const text of [title, description]) {
      assert.equal(seen.get(text), undefined, `${path}: ${text}`);
      seen.set(text, path);
    }
    assert.ok(html.includes(`<link rel="canonical" href="https://buda.beauty${path}" />`), path);
  }
});
