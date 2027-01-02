import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CatalogFile } from '../../src/types/product.ts';
import { handle, type ApiRequest, type Files } from '../src/api.ts';
import {
  fromPublishedCatalog,
  withBundledPhotos,
  type AdminCatalog,
  type AdminProduct,
  type ProductInput,
} from '../src/catalog.ts';
import { createMemoryStore } from '../src/memory.ts';
import { expiresAt, searchMonths, type Activity } from '../src/orders.ts';
import { createFolio } from '../../src/lib/folio.ts';

const seed: CatalogFile = JSON.parse(
  readFileSync(new URL('../../src/data/catalog.json', import.meta.url), 'utf8'),
);
const staff = { email: 'ana@example.com', groups: ['staff'] };

const draft: ProductInput = {
  id: 'TEST-1',
  name: 'Shampoo de prueba',
  categorySlug: 'capilar',
  brandId: 'kuul',
  price: 129.5,
  visible: true,
  featured: false,
  deleted: false,
  rev: 0,
};

function setup() {
  const { store } = createMemoryStore(seed);
  const published: CatalogFile[] = [];
  const broken = { store: false };
  const files: Files = {
    readCatalog: async () => published.at(-1) ?? seed,
    createUpload: async (path) => ({ url: 'https://upload.test', fields: { key: path } }),
    updateCatalog: async (build) => {
      if (broken.store) throw new Error('S3 is down');
      const catalog = await build();
      if (catalog) published.push(catalog);
    },
  };
  const call = async (
    method: string,
    path: string,
    body?: unknown,
    user: ApiRequest['user'] = staff,
  ) => {
    const request = {
      method,
      path,
      body: body === undefined ? undefined : JSON.stringify(body),
      user,
    };
    const response = await handle(request, store, files);
    return { status: response.status, body: response.body as any };
  };
  const save = (...products: unknown[]) => call('POST', '/api/products', { products });
  const read = async (): Promise<AdminCatalog> => (await call('GET', '/api/catalog')).body;
  return { call, save, read, published, broken };
}

const routes: [string, string][] = [
  ['GET', '/api/catalog'],
  ['POST', '/api/products'],
  ['POST', '/api/brands'],
  ['POST', '/api/categories'],
  ['POST', '/api/uploads'],
  ['POST', '/api/publish'],
  ['GET', '/api/activity'],
  ['POST', '/api/orders/delete'],
];

test('only staff can read or change anything', async () => {
  const { call, read, published } = setup();
  const before = await read();
  for (const [method, path] of routes) {
    const body = { products: [draft], name: 'Marca intrusa' };
    assert.equal((await call(method, path, body, null)).status, 401, path);
    const customer = { email: 'cliente@example.com', groups: [] };
    assert.equal((await call(method, path, body, customer)).status, 403, path);
    const lookalike = { email: 'x@example.com', groups: ['staffing', 'not-staff'] };
    assert.equal((await call(method, path, body, lookalike)).status, 403, path);
  }
  assert.deepEqual(await read(), before);
  assert.equal(published.length, 0);
});

test('unknown routes and broken bodies are rejected', async () => {
  const { call, save } = setup();
  assert.equal((await call('DELETE', '/api/products')).status, 404);
  assert.equal((await save()).status, 400);
  assert.equal(
    (await save(...Array.from({ length: 101 }, (_, i) => ({ ...draft, id: `T${i}` })))).status,
    400,
  );
  assert.equal((await save(draft, draft)).status, 400);
  const broken = await handle(
    { method: 'POST', path: '/api/products', body: '{', user: staff },
    createMemoryStore(seed).store,
    {} as Files,
  );
  assert.equal(broken.status, 400);
});

test('invalid products never reach the store', async () => {
  const { save, read } = setup();
  const invalid: Partial<Record<keyof ProductInput, unknown>>[] = [
    { id: '' },
    { id: 'a/b' },
    { name: '   ' },
    { name: 'x'.repeat(121) },
    { categorySlug: 'inventada' },
    { brandId: 'inventada' },
    { price: 0 },
    { price: -5 },
    { price: '129' },
    { wholesalePrice: 0 },
    { wholesalePrice: '90' },
    { wholesalePrice: 129.5 },
    { image: 'https://example.com/x.jpg' },
    { image: '/products/../secret.jpg' },
    { visible: 'yes' },
    { soldOut: 'no' },
    { description: 7 },
    { description: 'x'.repeat(501) },
    { rev: -1 },
    { rev: 1.5 },
  ];
  for (const change of invalid) {
    assert.equal((await save({ ...draft, ...change })).status, 400, JSON.stringify(change));
  }
  assert.equal((await save(null)).status, 400);
  assert.equal((await read()).products.length, seed.products.length);
});

test('staff cannot forge authorship or dates', async () => {
  const { save } = setup();
  const forged = { ...draft, updatedBy: 'otra persona', createdAt: '1999-01-01', extra: 1 };
  const [saved]: AdminProduct[] = (await save(forged)).body.products;
  assert.equal(saved.updatedBy, staff.email);
  assert.notEqual(saved.createdAt, '1999-01-01');
  assert.ok(!('extra' in saved));
});

test('two people editing the same product do not overwrite each other', async () => {
  const { save, read } = setup();
  assert.equal((await save(draft)).status, 200);
  assert.equal((await save({ ...draft, rev: 1, price: 100 })).status, 200);

  const other = (await read()).products[0];
  const stale = await save({ ...other, visible: false }, { ...draft, rev: 1, price: 90 });
  assert.equal(stale.status, 409);
  assert.deepEqual(stale.body.ids, [draft.id]);
  const after = await read();
  assert.equal(after.products.find((p) => p.id === draft.id)?.price, 100);
  // All or nothing: the valid half of the batch was not applied either.
  assert.equal(after.products.find((p) => p.id === other.id)?.visible, true);
});

test('a used code cannot be taken, and deleting can be undone', async () => {
  const { save, read } = setup();
  await save(draft);
  assert.equal((await save({ ...draft, name: 'Otro' })).status, 409);
  await save({ ...draft, rev: 1, deleted: true });
  assert.equal((await save({ ...draft, name: 'Otro' })).status, 409);
  await save({ ...draft, rev: 2, deleted: false });
  const restored = (await read()).products.find((product) => product.id === draft.id);
  assert.equal(restored?.deleted, false);
  assert.equal(restored?.name, draft.name);
});

test('saving exposes only visible products, with prices and without staff data', async () => {
  const { save, read, published } = setup();
  await save(
    draft,
    { ...draft, id: 'OCULTO', visible: false },
    { ...draft, id: 'BORRADO', deleted: true },
  );
  assert.equal(published.length, 1);
  const [catalog] = published;
  const ids = catalog.products.map((product) => product.id);
  assert.ok(ids.includes(draft.id));
  assert.ok(!ids.includes('OCULTO') && !ids.includes('BORRADO'));
  assert.doesNotMatch(JSON.stringify(catalog), /updatedBy|@|"rev"/);
  assert.equal((await read()).published?.by, staff.email);
});

test('a description is saved clean, published, and can be removed', async () => {
  const { save, read, published } = setup();
  await save({ ...draft, description: '  Limpia el cabello.\n Sin sal. ' });
  const find = (id: string) => published.at(-1)!.products.find((product) => product.id === id);
  assert.equal(find(draft.id)?.description, 'Limpia el cabello. Sin sal.');
  await save({ ...draft, description: '   ', rev: 1 });
  assert.equal('description' in (await read()).products.find((p) => p.id === draft.id)!, false);
});

test('the first publication matches the current site', async () => {
  const { call, published } = setup();
  await call('POST', '/api/publish');
  const pick = (catalog: CatalogFile) =>
    catalog.products
      .map(({ id, name, brandId, categorySlug, image, salesRank }) => ({
        id,
        name,
        brandId,
        categorySlug,
        image,
        salesRank,
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(
    JSON.parse(JSON.stringify(pick(published[0]))),
    JSON.parse(JSON.stringify(pick(seed))),
  );
  assert.deepEqual(published[0].brands, seed.brands);
});

test('an empty catalog is never published', async () => {
  const { call, save, read, published } = setup();
  const { products } = await read();
  for (let i = 0; i < products.length; i += 100) {
    const batch = products.slice(i, i + 100).map((product) => ({ ...product, visible: false }));
    const { status, body } = await save(...batch);
    assert.equal(status, 200);
    // The last batch hides everything that was left.
    assert.equal(body.published === null, i + 100 >= products.length);
  }
  assert.equal((await call('POST', '/api/publish')).status, 400);
  assert.ok(published.at(-1)!.products.length > 0);
});

test('brands get a stable id and cannot be duplicated', async () => {
  const { call, save } = setup();
  assert.deepEqual((await call('POST', '/api/brands', { name: ' Línea  Ñandú ' })).body, {
    id: 'linea-nandu',
    name: 'Línea Ñandú',
  });
  assert.equal((await call('POST', '/api/brands', { name: 'KUUL' })).status, 409);
  assert.equal((await call('POST', '/api/brands', { name: '!!!' })).status, 400);
  assert.equal((await save({ ...draft, brandId: 'linea-nandu' })).status, 200);
});

test('added categories can be used, are published and cannot repeat one of the site', async () => {
  const { call, save, published } = setup();
  const add = (name: string) => call('POST', '/api/categories', { name });
  assert.equal((await save({ ...draft, categorySlug: 'pestanas' })).status, 400);
  assert.deepEqual((await add(' Pestañas ')).body, { slug: 'pestanas', name: 'Pestañas' });
  for (const name of ['pestañas', 'Uñas', 'Tintes', 'Tintes y color']) {
    assert.equal((await add(name)).status, 409, name);
  }
  for (const name of ['', '!!!', 'x'.repeat(41)]) assert.equal((await add(name)).status, 400);
  assert.equal((await save({ ...draft, categorySlug: 'pestanas' })).status, 200);
  assert.deepEqual(published.at(-1)?.categories, [{ slug: 'pestanas', name: 'Pestañas' }]);
});

test('a change stays saved when the store cannot be updated, and can be sent later', async () => {
  const { call, save, read, published, broken } = setup();
  broken.store = true;
  const { status, body } = await save(draft);
  assert.equal(status, 200);
  assert.equal(body.published, null);
  const saved = await read();
  assert.ok(saved.products.find(({ id }) => id === draft.id)!.updatedAt > saved.published!.at);
  broken.store = false;
  assert.equal((await call('POST', '/api/publish')).status, 200);
  assert.ok(published.at(-1)!.products.some(({ id }) => id === draft.id));
});

test('orders keep the wholesale price only from six pieces of a product', async () => {
  const { call, save } = setup();
  await save({ ...draft, wholesalePrice: 99.999 });
  for (const [quantity, price] of [
    [5, 129.5],
    [6, 100],
  ]) {
    const body = orderBody({ lines: [{ id: draft.id, quantity }] });
    await call('POST', '/api/orders', body, null);
    const { orders } = (await call('GET', '/api/activity')).body as Activity;
    assert.equal(orders.find(({ folio }) => folio === body.folio)?.lines[0].price, price);
  }
});

const [first, second] = seed.products;
const orderBody = (extra = {}) => ({
  folio: createFolio(),
  lines: [
    { id: first.id, quantity: 2, name: 'Nombre falso', price: 1 },
    { id: 'NO-EXISTE', quantity: 1 },
  ],
  name: '  Ana\n\u0000 López ',
  city: 'Tampico',
  delivery: 'pickup',
  ...extra,
});

test('a shopper can leave an order, but not read, change or fake one', async () => {
  const { call } = setup();
  const activity = async () => (await call('GET', '/api/activity')).body as Activity;
  const body = orderBody();
  assert.equal((await call('POST', '/api/orders', body, null)).status, 200);
  const [saved] = (await activity()).orders;
  assert.equal(saved.folio, body.folio);
  assert.equal(saved.name, 'Ana López');
  // Names come from the catalog, unknown products are dropped, invented prices are ignored.
  assert.deepEqual(saved.lines, [{ id: first.id, name: first.name, quantity: 2 }]);

  const changed = { ...body, lines: [{ id: second.id, quantity: 9 }], name: 'Otra' };
  await call('POST', '/api/orders', changed, null);
  assert.deepEqual((await activity()).orders, [saved]);

  await call('POST', '/api/orders/delete', { folio: body.folio });
  assert.deepEqual((await activity()).orders, []);
});

test('an order keeps how it will be received, and nothing invented', async () => {
  const { call } = setup();
  for (const [sent, kept] of [
    ['local', 'local'],
    ['shipping', 'shipping'],
    ['dron', undefined],
  ]) {
    const body = orderBody({ delivery: sent });
    await call('POST', '/api/orders', body, null);
    const { orders } = (await call('GET', '/api/activity')).body as Activity;
    assert.equal(orders.find(({ folio }) => folio === body.folio)?.delivery, kept);
  }
});

test('invalid or oversized orders are refused', async () => {
  const { call } = setup();
  const line = { id: first.id, quantity: 1 };
  for (const extra of [
    { folio: 'BB-200101-AAAAA' },
    { folio: `${createFolio()}x` },
    { folio: 5 },
    { lines: [] },
    { lines: 'x' },
    { lines: [null] },
    { lines: [{ ...line, quantity: 0 }] },
    { lines: [{ ...line, quantity: 1.5 }] },
    { lines: [{ ...line, quantity: '3' }] },
    { lines: [{ id: 'NO-EXISTE', quantity: 1 }] },
    { lines: Array(301).fill(line) },
  ]) {
    const result = await call('POST', '/api/orders', orderBody(extra), null);
    assert.equal(result.status, 400, JSON.stringify(extra).slice(0, 80));
  }
  const huge = orderBody({ name: 'x'.repeat(40_000) });
  assert.equal((await call('POST', '/api/orders', huge, null)).status, 413);
});

test('activity is counted without keeping emails or phone numbers', async () => {
  const { call } = setup();
  const event = (body: object) => call('POST', '/api/events', body, null);
  await event({ type: 'add' });
  await event({ type: 'whatsapp' });
  await event({ type: 'search', term: ' Tinte  ROJO ', found: true });
  await event({ type: 'search', term: 'tinte rojo', found: false });
  await event({ type: 'search', term: 'ana@example.com', found: false });
  await event({ type: 'search', term: '833 123 4567', found: false });
  assert.equal((await event({ type: 'otro' })).status, 400);
  const { days, searches } = (await call('GET', '/api/activity')).body as Activity;
  assert.equal(days.length, 1);
  assert.deepEqual({ ...days[0], date: '' }, { date: '', searches: 4, adds: 1, whatsapp: 1 });
  assert.deepEqual(searches, [{ term: 'tinte rojo', count: 2, misses: 1 }]);
});

test('orders expire after 12 months and searches cover the turn of the year', () => {
  const now = new Date('2026-12-29T18:00:00Z');
  assert.equal(expiresAt(now), Date.parse('2027-12-29T18:00:00Z') / 1000);
  assert.deepEqual(searchMonths(new Date('2027-01-02T18:00:00Z')), ['2027-01', '2026-12']);
});

test('bundled photos fill gaps and never replace what staff uploaded', () => {
  const now = new Date();
  const image = '/products/0123456789ab.webp';
  const catalog = { ...seed, products: seed.products.slice(0, 4).map((p) => ({ ...p, image })) };
  const [empty, old, uploaded, same] = fromPublishedCatalog(catalog, now);
  const changed = withBundledPhotos(
    [
      { ...empty, image: undefined, price: 50, rev: 3 },
      { ...old, image: '/products/ffffffffffff.webp' },
      { ...uploaded, image: '/products/7f1c1f0e-0000-4000-8000-000000000000.jpg' },
      same,
    ],
    catalog,
    now,
  );
  assert.deepEqual(
    changed.map(({ id, image: photo, rev, price }) => ({ id, photo, rev, price })),
    [
      { id: empty.id, photo: image, rev: 4, price: 50 },
      { id: old.id, photo: image, rev: 2, price: undefined },
    ],
  );
});
