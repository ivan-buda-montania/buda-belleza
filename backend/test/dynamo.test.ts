/** Runs only against DynamoDB Local: see `npm run test:dynamo`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CreateTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { ConflictError } from '../src/api.ts';
import { createDynamoStore } from '../src/aws.ts';
import type { AdminProduct } from '../src/catalog.ts';
import { newCharge, type Payment } from '../src/payments.ts';

const endpoint = process.env.AWS_ENDPOINT_URL_DYNAMODB ?? '';
const local = /^http:\/\/(localhost|127\.0\.0\.1):/.test(endpoint);

const product = (id: string, rev: number, name = 'Producto'): AdminProduct => ({
  id,
  name,
  categorySlug: 'capilar',
  visible: true,
  featured: false,
  deleted: false,
  rev,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01T00:00:00.000Z',
  updatedBy: 'test',
});

test('DynamoDB store keeps the same promises as the local one', { skip: !local }, async () => {
  const TableName = `test-${Date.now()}`;
  await new DynamoDBClient({}).send(
    new CreateTableCommand({
      TableName,
      BillingMode: 'PAY_PER_REQUEST',
      KeySchema: [
        { AttributeName: 'pk', KeyType: 'HASH' },
        { AttributeName: 'sk', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'pk', AttributeType: 'S' },
        { AttributeName: 'sk', AttributeType: 'S' },
      ],
    }),
  );
  const store = createDynamoStore(TableName);

  const all = Array.from({ length: 100 }, (_, index) => product(`P${index}`, 1));
  await store.writeProducts(all);
  await store.writeProducts([{ ...product('P0', 2, 'Editado'), price: 99.5, brandId: undefined }]);

  const lost = (ids: string[]) => (error: unknown) => {
    assert.ok(error instanceof ConflictError);
    assert.deepEqual(error.ids, ids);
    return true;
  };
  await assert.rejects(store.writeProducts([product('P0', 1)]), lost(['P0']));
  await assert.rejects(
    store.writeProducts([product('P1', 2, 'No'), product('P0', 2)]),
    lost(['P0']),
  );
  await assert.rejects(store.writeProducts([product('NUEVO', 2)]), lost(['NUEVO']));

  const read = await store.readProducts(all.map(({ id }) => id));
  assert.equal(read.length, 100);
  assert.deepEqual(
    read.find(({ id }) => id === 'P0'),
    { ...product('P0', 2, 'Editado'), price: 99.5 },
  );
  assert.equal(read.find(({ id }) => id === 'P1')?.name, 'Producto');

  await store.addBrand({ id: 'kuul', name: 'Kuul' });
  await assert.rejects(store.addBrand({ id: 'kuul', name: 'Otra' }), lost(['kuul']));

  const publication = { at: '2026-01-01T00:00:00.000Z', by: 'test', count: 100 };
  assert.equal((await store.readCatalog()).published, null);
  await store.writePublication(publication);
  const catalog = await store.readCatalog();
  assert.deepEqual(catalog.published, publication);
  assert.deepEqual(catalog.brands, [{ id: 'kuul', name: 'Kuul' }]);
  assert.equal(catalog.products.length, 100);

  const now = new Date();
  const order = { at: now.toISOString(), lines: [{ id: 'P0', name: 'Editado', quantity: 2 }] };
  const [older, newer] = ['BB-261228-AAAAA', 'BB-261229-BBBBB'];
  await store.addOrder({ ...order, folio: older, at: '2026-12-28T00:00:00.000Z' }, now);
  await store.addOrder({ ...order, folio: newer, at: '2026-12-29T00:00:00.000Z' }, now);
  await store.addOrder({ ...order, folio: newer, name: 'Otra' }, now);
  // Expired, but not yet removed by DynamoDB.
  await store.addOrder({ ...order, folio: 'BB-250101-CCCCC' }, new Date('2025-01-01T00:00:00Z'));
  await store.count({ type: 'add' }, now);
  await store.count({ type: 'search', term: 'tinte', found: true }, now);
  await store.count({ type: 'search', term: 'tinte', found: false }, now);
  await store.count({ type: 'search', found: false }, now);
  const activity = await store.readActivity(now);
  assert.deepEqual(
    activity.orders.map(({ folio, name }) => [folio, name]),
    [
      [newer, undefined],
      [older, undefined],
    ],
  );
  assert.ok(!('expiresAt' in activity.orders[0]));
  assert.deepEqual(
    { ...activity.days[0], date: '' },
    { date: '', searches: 3, adds: 1, whatsapp: 0 },
  );
  assert.deepEqual(activity.searches, [{ term: 'tinte', count: 2, misses: 1 }]);
  assert.equal((await store.readOrder(newer, now))?.folio, newer);
  assert.equal(await store.readOrder('BB-250101-CCCCC', now), undefined);
  await store.deleteOrder(newer);
  assert.equal((await store.readActivity(now)).orders.length, 1);

  const confirmation = {
    lines: [{ id: 'P0', name: 'Editado', quantity: 2, priceCents: 50 }],
    shippingCents: 0,
    totalCents: 100,
    at: now.toISOString(),
    by: 'test',
  };
  const charge = newCharge(confirmation, 'test', now);
  const payment: Payment = { folio: older, rev: 1, confirmation, charges: [] };
  assert.equal(await store.readPayment(older), undefined);
  await store.writePayment(payment, now);
  await assert.rejects(store.writePayment(payment, now), lost([older]));
  const receipt = { id: 'T1', cents: 1.5, currency: 'MXN', paidAt: now.toISOString() };
  const charged = { ...payment, rev: 2, charges: [{ ...charge, receipts: [receipt] }] };
  // Of two people at once, one wins.
  const race = await Promise.allSettled([
    store.writePayment(charged, now),
    store.writePayment(charged, now),
  ]);
  assert.deepEqual(race.map(({ status }) => status).sort(), ['fulfilled', 'rejected']);
  assert.ok(race.some((result) => result.status === 'rejected' && lost([older])(result.reason)));
  assert.deepEqual(await store.readPayment(older), charged);
  assert.deepEqual(await store.readPayments(now), [charged]);
  assert.equal(await store.findFolio(charge.token), older);
  assert.equal(await store.findFolio('x'.repeat(22)), undefined);

  const hits = await Promise.all([1, 2, 3].map(() => store.hit('clave', 3600, now)));
  assert.deepEqual(hits.sort(), [1, 2, 3]);
  const nextHour = new Date(now.getTime() + 3_600_000);
  assert.equal(await store.hit('clave', 3600, nextHour), 1);

  assert.equal(await store.sawWebhook('msg_1'), false);
  await store.rememberWebhook('msg_1', now);
  await store.rememberWebhook('msg_1', now);
  assert.equal(await store.sawWebhook('msg_1'), true);
});
