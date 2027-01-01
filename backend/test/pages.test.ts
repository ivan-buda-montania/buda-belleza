import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CatalogFile } from '../../src/types/product.ts';
import { branch, LOCAL_DELIVERY, PHONE, SHOP_NAME, STORE_NAME } from '../../src/data/business.ts';
import { guidePages } from '../../src/data/guide-pages.ts';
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
    { id: 'P-3', name: 'Sin precio', categorySlug: 'otros', brandId: 'kuul' },
    { id: 'P-2', name: 'Agotado', categorySlug: 'otros', price: 10, soldOut: true },
  ],
};
const PRODUCT = '/producto/P-1/tinte-nandu-script-b-8-1';
const render = (url: string) => `<main>${url} $&</main>`;
const page = (path: string) => renderPage(shell, catalog, path, render);
/** What Google reads on a page, by type. */
function structuredData(html: string) {
  const items = [...html.matchAll(/ld\+json">(.*?)<\/script>/gs)].flatMap(
    ([, json]) => JSON.parse(json)['@graph'],
  );
  return Object.fromEntries(items.map((item) => [item['@type'], item]));
}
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
  assert.ok(html.includes(`<div id="root"><main>${PRODUCT} $&</main></div>`));
  const [, data] = /id="catalog">(.*?)<\/script>/s.exec(html)!;
  assert.deepEqual(JSON.parse(data), catalog);
  assert.match(html, /src="\/src\/main\.tsx"/);
});

test('pages without a photo of their own share the picture of the store', () => {
  const { html } = renderPage(shell, catalog, '/contacto', render);
  assert.deepEqual(html.match(/og:image" content="[^"]*"/g), [
    'og:image" content="https://buda.beauty/compartir.png"',
  ]);
});

test('a guide is published once a stylist has checked it', () => {
  for (const guide of guidePages) {
    const path = `/guias/${guide.slug}`;
    const before = guide.reviewedBy;
    guide.reviewedBy = undefined;
    assert.equal(renderPage(shell, catalog, path, render).status, 404);
    assert.ok(!publicPaths(catalog).includes(path));
    guide.reviewedBy = 'Una estilista';
    const { status, html } = renderPage(shell, catalog, path, render);
    assert.equal(status, 200);
    assert.ok(html.includes(`<title>${guide.title} — Buda Beauty</title>`));
    assert.ok(publicPaths(catalog).includes(path));
    guide.reviewedBy = before;
  }
});

test('llms.txt says what the store says', () => {
  const text = read('../../public/llms.txt');
  const paths = publicPaths(JSON.parse(read('../../src/data/catalog.json')));
  const links = [...text.matchAll(/\(https:\/\/buda\.beauty([^)]*)\)/g)].map(([, path]) => path);
  assert.ok(links.length > 5);
  for (const path of links) assert.ok([...paths, '/sitemap.xml'].includes(path), path);
  for (const fact of [branch.address, LOCAL_DELIVERY, PHONE.label, SHOP_NAME, STORE_NAME]) {
    assert.ok(text.includes(fact), fact);
  }
});

test('a description reaches search engines, shortened where they cut it', () => {
  const description =
    `Shampoo para uso diario. ${'Deja el cabello limpio y suave. '.repeat(6)}`.trim();
  const products = [{ ...catalog.products[0], description }];
  const { html } = renderPage(shell, { ...catalog, products }, PRODUCT, render);
  assert.equal(structuredData(html).Product.description, description);
  assert.match(
    html,
    /name="description" content="Shampoo para uso diario\. [^"]{60,90}… · \$129\.50/,
  );
});

test('names cannot inject markup', () => {
  const { html } = page(PRODUCT);
  assert.equal(count(html, '<b>'), 0);
  const { Product } = structuredData(html);
  assert.equal(Product.name, catalog.products[0].name);
  assert.equal(Product.offers.price, 129.5);
});

test('products are offered to Google only with a price, and pages say where they are', () => {
  const unpriced = structuredData(page('/producto/P-3/sin-precio').html);
  assert.deepEqual(Object.keys(unpriced), ['BreadcrumbList']);
  const steps = unpriced.BreadcrumbList.itemListElement;
  assert.deepEqual(
    steps.map((step: { position: number; item: string }) => [step.position, step.item]),
    [
      [1, 'https://buda.beauty/catalogo'],
      [2, 'https://buda.beauty/categoria/otros'],
      [3, 'https://buda.beauty/producto/P-3/sin-precio'],
    ],
  );
  assert.equal(
    structuredData(page('/categoria/tintes').html).BreadcrumbList.itemListElement.length,
    2,
  );
  assert.deepEqual(structuredData(page('/contacto').html), {});
});

test('if writing the content fails, the app writes it in the browser', (context) => {
  context.mock.method(console, 'error', () => {});
  const { status, html } = renderPage(shell, catalog, '/contacto', () => {
    throw new Error('broken');
  });
  assert.equal(status, 200);
  assert.match(html, /<div id="root"><\/div>/);
  assert.match(html, /<title>Contacto/);
});

test('sold out and missing-catalog pages', () => {
  assert.match(page('/producto/P-2/agotado').html, /OutOfStock/);
  assert.deepEqual(renderPage(shell, null, PRODUCT, render), { status: 200, html: shell });
});

test('what does not exist answers 404 and stays out of search results', () => {
  for (const path of [
    '/producto/nada',
    '/producto/%E0%A4%A',
    '/categoria/no-existe',
    // Valid, but with nothing published.
    '/categoria/unas',
    '/catalogo/extra',
    '/tonos/ouro',
    '/marca/no-existe',
    '/marca/kuul/extra',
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

test('the link of a charge is not indexed and says nothing about the order', () => {
  const token = 'abcdefghijklmnopqrstuv';
  const { status, html } = page(`/pagar/${token}`);
  assert.equal(status, 200);
  assert.match(html, /name="robots" content="noindex"/);
  assert.match(html, /<title>Paga tu pedido — Buda Beauty<\/title>/);
  assert.equal(count(html, 'rel="canonical"'), 0);
  assert.ok(!html.slice(0, html.indexOf('</head>')).includes(token));
  assert.ok(!publicPaths(catalog).some((path) => path.startsWith('/pagar')));
  assert.equal(page('/pagar').status, 404);
  assert.equal(page(`/pagar/${token}/extra`).status, 404);
});

test('other spellings of an address lead to the official one', () => {
  for (const [path, location] of [
    ['/producto/P-1', PRODUCT],
    ['/producto/P-1/nombre-viejo', PRODUCT],
    ['/categoria/tintes/', '/categoria/tintes'],
    ['//catalogo', '/catalogo'],
    ['/categoria/tintes/?tipo=tinte', '/categoria/tintes?tipo=tinte'],
  ]) {
    assert.deepEqual(page(path), { status: 301, html: '', location });
  }
  // Never to another site.
  assert.equal(page('//example.com').location, undefined);
});

test('dye lines and brands are pages of their own, linked from their products', () => {
  const published: CatalogFile = JSON.parse(read('../../src/data/catalog.json'));
  const paths = publicPaths(published);
  assert.deepEqual(
    paths.filter((path) => path.startsWith('/tonos/')),
    ['/tonos/nefertiti', '/tonos/voglia', '/tonos/kuul'],
  );
  assert.ok(paths.includes('/marca/ouro'));
  const dye = published.products.find(({ name }) => name === 'TINTE KUUL 8.1')!;
  const { html } = renderPage(shell, published, `/producto/${dye.id}/tinte-kuul-8-1`, render);
  assert.deepEqual(
    structuredData(html).BreadcrumbList.itemListElement.map(({ name }: { name: string }) => name),
    ['Catálogo', 'Tintes y Color', 'Tonos Kuul', 'Tinte Kuul 8.1 · Rubio claro'],
  );
});

test('every address in the sitemap has its own title, description and canonical', () => {
  const published: CatalogFile = JSON.parse(read('../../src/data/catalog.json'));
  const paths = publicPaths(published);
  assert.equal(count(renderSitemap(published), '<loc>'), paths.length);
  const seen = new Map<string, string>();
  for (const path of paths) {
    const { status, html } = renderPage(shell, published, path, render);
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
