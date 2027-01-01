/** Charges from end to end with the simulator, and pey's adapter against its documented answers. */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { Webhook } from 'standardwebhooks';
import type { CatalogFile } from '../../src/types/product.ts';
import { createFolio } from '../../src/lib/folio.ts';
import { handle, type ApiRequest, type Files } from '../src/api.ts';
import { createMemoryStore } from '../src/memory.ts';
import { createSimulator, ProviderError, signWebhook } from '../src/payment-provider.ts';
import { codiFromEnv, type Codi } from '../src/payment-routes.ts';
import type { PaymentsState, PaymentView, PublicCharge } from '../src/payments.ts';
import { createPeyProvider, readPeyWebhook } from '../src/pey.ts';

const staff = { email: 'ana@example.com', groups: ['staff'] };
const customer = { email: 'cliente@example.com', groups: [] };
const PHONE = '5500001234';
const MINUTE = 60_000;

const catalog: CatalogFile = {
  brands: [],
  products: ['A', 'B'].map((id) => ({
    id,
    name: `Producto ${id}`,
    categorySlug: 'otros',
    salesRank: 1,
  })) as CatalogFile['products'],
};

async function setup(context: TestContext, options: Partial<Codi> = {}) {
  const errors = context.mock.method(console, 'error', () => {});
  let clock = Date.now();
  const now = () => new Date(clock);
  const simulator = createSimulator(now);
  const { store } = createMemoryStore(catalog);
  const files = { readCatalog: async () => catalog } as Files;
  const codi: Codi = { provider: simulator.provider, maxCents: 100, ipKey: 'x', ...options };

  const send = async (request: Partial<ApiRequest>, charges: Codi | undefined = codi) => {
    const response = await handle(
      { method: 'POST', path: '/', user: null, ip: '192.0.2.1', ...request },
      store,
      files,
      now,
      charges,
    );
    return { status: response.status, body: response.body as any };
  };
  const call = (path: string, body: object, user: ApiRequest['user'] = staff, ip?: string) =>
    send({ path: `/api/${path}`, body: JSON.stringify(body), user, ...(ip && { ip }) });

  const folio = createFolio(now());
  const lines = [
    { id: 'A', quantity: 2 },
    { id: 'B', quantity: 1 },
  ];
  await call('orders', { folio, lines, name: 'Ana López', city: 'Tampico' }, null);

  const confirm = (extra = {}) =>
    call('payments/confirm', {
      folio,
      rev: 0,
      lines: [
        { id: 'A', quantity: 2, price: 0.1 },
        { id: 'B', quantity: 0 },
      ],
      shipping: 0.05,
      ...extra,
    });
  const charge = (extra = {}, user: ApiRequest['user'] = staff) =>
    call('payments/charge', { folio, ...extra }, user);
  const state = async () => {
    const { body } = await send({ method: 'GET', path: '/api/payments', user: staff });
    return body as Extract<PaymentsState, { enabled: true }>;
  };
  const view = async (): Promise<PaymentView> => (await state()).payments[0];
  const webhook = (event: { body: string; headers: Record<string, string> }) =>
    send({ path: '/api/webhooks/pey', ...event });
  /** Confirms, charges and returns the public link's token. */
  const start = async () => {
    await confirm();
    const { body } = await charge();
    return (body as PaymentView).charge!.token;
  };
  const open = async (token: string): Promise<PublicCharge> =>
    (await call('pay', { token }, null)).body;
  const notify = (token: string, phone = PHONE, ip?: string) =>
    call('pay/notify', { token, phone }, null, ip);

  return {
    send,
    call,
    store,
    folio,
    confirm,
    charge,
    state,
    view,
    webhook,
    start,
    open,
    notify,
    simulator,
    errors,
    codi,
    now,
    wait: (ms: number) => void (clock += ms),
    lastRequest: () => simulator.requests().at(-1)!,
  };
}

test('only staff confirm and charge', async (context) => {
  const shop = await setup(context);
  for (const path of ['payments/confirm', 'payments/charge']) {
    assert.equal((await shop.call(path, { folio: shop.folio }, null)).status, 401);
    assert.equal((await shop.call(path, { folio: shop.folio }, customer)).status, 403);
  }
  const read = { method: 'GET', path: '/api/payments' };
  assert.equal((await shop.send({ ...read, user: null })).status, 401);
  assert.equal((await shop.send({ ...read, user: customer })).status, 403);
  assert.equal(shop.simulator.requests().length, 0);
});

test('while charges are off, nothing of them exists', async (context) => {
  const shop = await setup(context);
  const token = await shop.start();
  const off = (path: string, user: ApiRequest['user']) =>
    handle(
      { method: 'POST', path: `/api/${path}`, body: JSON.stringify({ token }), user },
      shop.store,
      {} as Files,
    );
  for (const path of ['pay', 'pay/notify', 'webhooks/pey']) {
    assert.equal((await off(path, null)).status, 404);
  }
  for (const path of ['payments/confirm', 'payments/charge']) {
    assert.equal((await off(path, staff)).status, 404);
  }
  const { body } = await handle(
    { method: 'GET', path: '/api/payments', user: staff },
    shop.store,
    {} as Files,
  );
  assert.deepEqual(body, { enabled: false });
  assert.equal(codiFromEnv({ PEY_API_KEY: 'x' }), undefined);
  assert.equal(codiFromEnv({ PEY_API_KEY: 'x', CODI_ENABLED: 'false' }), undefined);
  assert.throws(() => codiFromEnv({ CODI_ENABLED: 'true' }), /PEY_API_KEY/);
  const real = codiFromEnv({ PEY_API_KEY: 'x', CODI_ENABLED: 'true' });
  assert.equal(real?.maxCents, 100);
  assert.equal(real?.provider.name, 'pey');
});

test('the total is added up on the server and the order stays as it was', async (context) => {
  const shop = await setup(context);
  const before = await shop.store.readOrder(shop.folio, shop.now());
  const { status, body } = await shop.confirm({ total: 0.01, totalCents: 1 });
  assert.equal(status, 200);
  assert.equal(body.confirmation.totalCents, 25);
  assert.equal(body.confirmation.by, staff.email);
  assert.deepEqual(
    body.confirmation.lines.map(({ id }: { id: string }) => id),
    ['A'],
  );
  await shop.charge({ amount: 0.01, cents: 1, total: 1 });
  assert.equal(shop.lastRequest().charge.cents, 25);
  assert.deepEqual(await shop.store.readOrder(shop.folio, shop.now()), before);
});

test('a confirmation with anything odd is refused', async (context) => {
  const shop = await setup(context);
  const line = { id: 'A', quantity: 2, price: 0.1 };
  const other = { id: 'B', quantity: 0 };
  for (const extra of [
    { lines: [line] },
    { lines: [line, { id: 'C', quantity: 1, price: 1 }] },
    { lines: 'x' },
    { lines: [{ ...line, quantity: 0 }, other] },
    { lines: [{ ...line, quantity: 1.5 }, other] },
    { lines: [{ ...line, quantity: -1 }, other] },
    { lines: [{ ...line, price: 0 }, other] },
    { lines: [{ ...line, price: -1 }, other] },
    { lines: [{ ...line, price: 0.001 }, other] },
    { lines: [{ ...line, price: '5' }, other] },
    { lines: [{ ...line, price: undefined }, other] },
    { shipping: -1 },
    { shipping: '5' },
    { shipping: null },
  ]) {
    assert.equal((await shop.confirm(extra)).status, 400, JSON.stringify(extra));
  }
  assert.equal((await shop.confirm({ folio: 'BB-000000-AAAAA' })).status, 404);
  assert.equal((await shop.confirm({ rev: 3 })).status, 409);
  assert.equal((await shop.charge()).status, 409);
});

test('over the limit, nothing is charged', async (context) => {
  const shop = await setup(context);
  const priced = (price: number) => ({
    lines: [
      { id: 'A', quantity: 1, price },
      { id: 'B', quantity: 0 },
    ],
    shipping: 0,
  });
  await shop.confirm(priced(1.01));
  const refused = await shop.charge();
  assert.equal(refused.status, 400);
  assert.match(refused.body.error, /\$1\.00/);
  assert.equal(shop.simulator.requests().length, 0);
  await shop.confirm({ ...priced(1), rev: 1 });
  assert.equal((await shop.charge()).status, 200);
});

test('two taps, or two people, make one charge', async (context) => {
  const shop = await setup(context);
  await shop.confirm();
  const results = await Promise.all([shop.charge(), shop.charge(), shop.charge()]);
  assert.equal(shop.simulator.requests().length, 1);
  assert.equal(results.filter(({ status }) => status === 200).length, 1);
  const again = await shop.charge();
  assert.equal(again.status, 200);
  assert.equal(shop.simulator.requests().length, 1);
  // Nor can it change under the customer, or disappear.
  assert.equal((await shop.confirm({ rev: again.body.rev })).status, 409);
  assert.equal((await shop.call('orders/delete', { folio: shop.folio })).status, 409);
});

test('the link shows the charge and nothing about the customer', async (context) => {
  const shop = await setup(context);
  const token = await shop.start();
  assert.match(token, /^[A-Za-z0-9_-]{22}$/);
  const charge = await shop.open(token);
  assert.deepEqual(Object.keys(charge).sort(), [
    'canNotify',
    'cents',
    'expiresAt',
    'folio',
    'qr',
    'status',
    'watch',
  ]);
  assert.equal(charge.cents, 25);
  assert.equal(charge.status, 'pendiente');
  assert.doesNotMatch(JSON.stringify(charge), /Ana|Tampico|example\.com/);
  for (const wrong of [shop.folio, 'x'.repeat(22), '', null, { token }]) {
    assert.equal((await shop.call('pay', { token: wrong }, null)).status, 404);
  }
});

test('a signed and matching payment marks the order as paid, once', async (context) => {
  const shop = await setup(context);
  const token = await shop.start();
  const event = shop.simulator.pay(shop.lastRequest().id);
  assert.equal((await shop.webhook(event)).status, 200);
  const paid = await shop.view();
  assert.equal(paid.status, 'pagado');
  assert.equal(paid.receipts.length, 1);
  const charge = await shop.open(token);
  assert.equal(charge.status, 'pagado');
  assert.equal(charge.qr, undefined);
  assert.equal(charge.watch, false);

  // The same webhook, and the same payment in another webhook.
  assert.equal((await shop.webhook(event)).status, 200);
  const signer = new Webhook(shop.simulator.secret);
  const headers = signWebhook(signer, event.body, shop.now());
  assert.equal((await shop.webhook({ body: event.body, headers })).status, 200);
  assert.deepEqual(await shop.view(), paid);
  assert.equal((await shop.charge()).status, 409);

  // The customer's data can go; the payment has none of it.
  assert.equal((await shop.call('orders/delete', { folio: shop.folio })).status, 200);
  assert.equal((await shop.view()).status, 'pagado');
});

test('a webhook that pey did not sign changes nothing', async (context) => {
  const shop = await setup(context);
  await shop.start();
  const event = shop.simulator.pay(shop.lastRequest().id);
  const other = new Webhook(`whsec_${btoa('otro secreto cualquiera')}`);
  const old = new Date(shop.now().getTime() - 6 * MINUTE);
  for (const bad of [
    { ...event, body: event.body.replace('"amount":0.25', '"amount":0.01') },
    { ...event, body: `${event.body} ` },
    { ...event, headers: signWebhook(other, event.body, shop.now()) },
    { ...event, headers: signWebhook(new Webhook(shop.simulator.secret), event.body, old) },
    { ...event, headers: { ...event.headers, 'webhook-id': 'otro' } },
    { ...event, headers: {} },
  ]) {
    assert.equal((await shop.webhook(bad)).status, 401);
  }
  assert.deepEqual((await shop.store.readPayment(shop.folio))!.charges[0].receipts, []);
});

test('another amount, currency or a late payment asks for a person', async (context) => {
  const changes = [
    ['monto', { cents: 24 }],
    ['monto', { cents: 26 }],
    ['monto', { cents: 25.4 }],
    ['moneda', { currency: 'USD' }],
  ] as const;
  for (const [problem, change] of changes) {
    const shop = await setup(context);
    const token = await shop.start();
    await shop.webhook(shop.simulator.pay(shop.lastRequest().id, change));
    const view = await shop.view();
    assert.equal(view.status, 'revisar');
    assert.equal(view.receipts[0].problem, problem);
    assert.equal((await shop.open(token)).status, 'revisar');
    assert.equal((await shop.charge()).status, 409);
  }

  const shop = await setup(context);
  const token = await shop.start();
  shop.wait(40 * MINUTE);
  assert.equal((await shop.open(token)).status, 'vencido');
  await shop.webhook(shop.simulator.pay(shop.lastRequest().id));
  assert.equal((await shop.view()).receipts[0].problem, 'tarde');
  assert.equal((await shop.view()).status, 'revisar');
});

test('a webhook that disagrees with the API asks for a person', async (context) => {
  const shop = await setup(context);
  await shop.start();
  const event = shop.simulator.pay(shop.lastRequest().id);
  const body = event.body.replace('"amount":0.25', '"amount":0.01');
  const headers = signWebhook(new Webhook(shop.simulator.secret), body, shop.now());
  assert.equal((await shop.webhook({ body, headers })).status, 200);
  assert.equal((await shop.view()).receipts[0].problem, 'monto');
});

test('news of a timely payment can arrive late', async (context) => {
  const shop = await setup(context);
  await shop.start();
  const paidAt = shop.now().toISOString();
  shop.wait(50 * MINUTE);
  await shop.webhook(shop.simulator.pay(shop.lastRequest().id, { paidAt }));
  assert.equal((await shop.view()).status, 'pagado');
});

test('the same QR paid twice asks for a person', async (context) => {
  const shop = await setup(context);
  await shop.start();
  const { id } = shop.lastRequest();
  await shop.webhook(shop.simulator.pay(id));
  shop.wait(1000);
  await shop.webhook(shop.simulator.pay(id));
  const { status, receipts } = await shop.view();
  assert.equal(status, 'revisar');
  assert.deepEqual(
    receipts.map(({ problem }) => problem),
    [undefined, 'repetido'],
  );
});

test('after it expires there can be another charge, if the first one was not paid', async (context) => {
  const shop = await setup(context);
  const first = await shop.start();
  shop.wait(30 * MINUTE);
  assert.equal((await shop.open(first)).status, 'vencido');
  assert.equal((await shop.open(first)).qr, undefined);
  // The bank may still be confirming a payment of the last second.
  assert.equal((await shop.charge()).status, 409);
  shop.wait(MINUTE);

  shop.simulator.control.offline = true;
  assert.equal((await shop.charge()).status, 503);
  shop.simulator.control.offline = false;
  const second = (await shop.charge()).body.charge.token;
  assert.notEqual(second, first);
  assert.equal((await shop.open(first)).status, 'vencido');
  assert.equal((await shop.open(second)).status, 'pendiente');
});

test('a payment nobody told us about is found before charging again', async (context) => {
  const shop = await setup(context);
  await shop.start();
  shop.simulator.pay(shop.lastRequest().id);
  shop.wait(32 * MINUTE);
  const result = await shop.charge();
  assert.equal(result.status, 409);
  assert.match(result.body.error, /ya está pagado/);
  assert.equal(shop.simulator.requests().length, 1);
});

test('without webhooks, the page and the panel ask, but not at every visit', async (context) => {
  const shop = await setup(context);
  const token = await shop.start();
  const asked = context.mock.method(shop.simulator.provider, 'findPayments');
  for (let i = 0; i < 5; i += 1) await shop.open(token);
  await shop.view();
  assert.equal(asked.mock.callCount(), 1);
  shop.simulator.pay(shop.lastRequest().id);
  shop.wait(31_000);
  assert.equal((await shop.open(token)).status, 'pagado');
  shop.wait(MINUTE);
  await shop.open(token);
  assert.equal(asked.mock.callCount(), 2);
});

test('if the provider does not answer, nothing is left half done', async (context) => {
  const shop = await setup(context);
  await shop.confirm();
  shop.simulator.control.offline = true;
  assert.equal((await shop.charge()).status, 503);
  const view = await shop.view();
  assert.equal(view.status, null);
  assert.equal(view.blocked, null);
  shop.simulator.control.offline = false;
  const { body } = await shop.charge();
  const { token } = (body as PaymentView).charge!;

  // A webhook that cannot be checked yet does not mark anything, and is not lost.
  const event = shop.simulator.pay(shop.lastRequest().id);
  shop.simulator.control.offline = true;
  assert.equal((await shop.webhook(event)).status, 503);
  assert.equal((await shop.open(token)).status, 'pendiente');
  shop.simulator.control.offline = false;
  assert.equal((await shop.webhook(event)).status, 200);
  assert.equal((await shop.open(token)).status, 'pagado');
});

test('the charge goes to a phone one at a time, and the number is not kept', async (context) => {
  const shop = await setup(context);
  const token = await shop.start();
  for (const phone of ['', '123', '55000012345', '55 0000 1234', 5500001234, null]) {
    assert.equal((await shop.notify(token, phone as string)).status, 400);
  }
  const [one, two] = await Promise.all([shop.notify(token), shop.notify(token)]);
  assert.deepEqual([one.status, two.status].sort(), [200, 409]);
  assert.equal(shop.simulator.control.notices, 1);
  const sent = await shop.open(token);
  assert.ok(sent.noticeUntil && !sent.canNotify);

  const saved = JSON.stringify([
    await shop.store.readPayment(shop.folio),
    shop.errors.mock.calls.map((call) => call.arguments),
  ]);
  assert.ok(!saved.includes(PHONE));

  const { kind, id } = shop.lastRequest();
  assert.equal(kind, 'pn');
  await shop.webhook(shop.simulator.pay(id));
  assert.equal((await shop.view()).status, 'pagado');
  assert.equal((await shop.notify(token)).status, 409);
});

test('paying both the notice and the QR asks for a person', async (context) => {
  const shop = await setup(context);
  const token = await shop.start();
  const qr = shop.lastRequest().id;
  await shop.notify(token);
  await shop.webhook(shop.simulator.pay(shop.lastRequest().id));
  await shop.webhook(shop.simulator.pay(qr));
  assert.equal((await shop.view()).status, 'revisar');
});

test('notices are limited by charge, by address and by the time left', async (context) => {
  const shop = await setup(context);
  const token = await shop.start();
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await shop.notify(token)).status, 200);
    shop.wait(6 * MINUTE);
  }
  assert.equal((await shop.notify(token)).status, 429);

  const late = await setup(context);
  const lateToken = await late.start();
  late.wait(24 * MINUTE + 1000);
  assert.equal((await late.notify(lateToken)).status, 409);
  assert.equal((await late.open(lateToken)).canNotify, false);

  // Numbers the provider refuses count as tries, and always get the same answer.
  const wrong = await setup(context);
  const wrongToken = await wrong.start();
  for (let i = 0; i < 6; i += 1) {
    assert.equal((await wrong.notify(wrongToken, '0000000000', `192.0.2.${i}`)).status, 422);
  }
  assert.equal((await wrong.notify(wrongToken, PHONE, '192.0.2.9')).status, 429);
});

test('ten tries from one address are enough, whatever the charge', async (context) => {
  const shop = await setup(context);
  const token = await shop.start();
  const hit = context.mock.method(shop.store, 'hit');
  await shop.notify(token, '0000000000');
  const keys = hit.mock.calls.map((call) => call.arguments[0]);
  assert.ok(keys.every((key) => !key.includes('192.0.2.1')));
  for (let i = 0; i < 9; i += 1) await shop.store.hit(keys.at(-1)!, 3600, shop.now());
  assert.equal((await shop.notify(token)).status, 429);
  assert.equal((await shop.notify(token, PHONE, '198.51.100.7')).status, 200);
});

test('a notice without an answer keeps its place and its payment is still found', async (context) => {
  const shop = await setup(context);
  const token = await shop.start();
  const send = shop.simulator.provider.notify.bind(shop.simulator.provider);
  context.mock.method(
    shop.simulator.provider,
    'notify',
    async (...sent: Parameters<typeof send>) => {
      await send(...sent);
      throw new ProviderError('unknown', 'NO_RESPONSE');
    },
    { times: 1 },
  );
  assert.equal((await shop.notify(token)).status, 504);
  assert.equal((await shop.notify(token)).status, 409);
  shop.simulator.pay(shop.lastRequest().id);
  shop.wait(31_000);
  assert.equal((await shop.open(token)).status, 'pagado');
});

// ── pey ─────────────────────────────────────────────────────────────────────

const request = {
  cents: 1999,
  folio: 'BB-270101-AAAAA',
  charge: 'cobro-1',
  reference: '1234567',
  concept: 'Buda Beauty BB-270101-AAAAA',
  seconds: 1800,
};

/** pey with canned answers, and what was sent to it. */
function fakePey(...answers: [status: number, body: unknown][]) {
  const sent: { url: string; method?: string; headers: Headers; body: any }[] = [];
  const provider = createPeyProvider({
    apiKey: 'llave-de-prueba',
    fetch: async (url, init) => {
      const { method, body } = init!;
      sent.push({
        url: String(url),
        method,
        headers: new Headers(init!.headers),
        body: body && JSON.parse(String(body)),
      });
      const [status, answer] = answers.shift()!;
      return new Response(JSON.stringify(answer), { status });
    },
  });
  return { provider, sent };
}

/** As in its documentation. */
const documented = {
  id: '01HXYZTXN1234567890ABCDE00',
  status: 'PAID',
  amount: 19.99,
  currency: 'MXN',
  dateCreated: 1704067200,
  datePaid: 1704067260,
  metadata: {
    clabe: '000000000000000000',
    bankCode: 40012,
    trackingKey: '0192191042',
    externalMetadata: { folio: request.folio, cobro: request.charge },
  },
};

test('pey receives what it documents', async () => {
  const { provider, sent } = fakePey(
    [201, { id: 'AB12CD34EF', qrString: '{"TYP":20}' }],
    [200, { transactionId: '01J5KXYZ', codiId: '12345678901234567890' }],
  );
  assert.deepEqual(await provider.createQr(request), { id: 'AB12CD34EF', text: '{"TYP":20}' });
  assert.deepEqual(await provider.notify({ ...request, seconds: 360 }, PHONE), { id: '01J5KXYZ' });
  const [qr, notice] = sent;
  assert.equal(`${qr.method} ${qr.url}`, 'POST https://api.pey.mx/codi/qr');
  assert.equal(qr.headers.get('authorization'), 'Bearer llave-de-prueba');
  const body = {
    amount: 19.99,
    concept: request.concept,
    expiration: 1800,
    numRef: '1234567',
    metadata: { folio: request.folio, cobro: request.charge },
  };
  assert.deepEqual(qr.body, body);
  assert.equal(notice.url, 'https://api.pey.mx/codi/pn');
  assert.deepEqual(notice.body, { ...body, expiration: 360, phoneNumber: PHONE });
  assert.ok(request.concept.length <= 40);
});

test("pey's payments are read without the payer's account", async () => {
  const { provider, sent } = fakePey(
    [200, { items: [documented], nextToken: 'a b' }],
    [200, { ...documented, id: 'PN', status: 'PENDING', datePaid: undefined }],
    [200, { items: [{ ...documented, id: 'SEGUNDO' }], nextToken: null }],
  );
  const found = await provider.findPayments({
    qrId: 'AB/12',
    noticeIds: ['PN'],
    charge: request.charge,
    hasUnknownNotice: false,
  });
  assert.deepEqual(
    sent.map(({ url }) => url.replace('https://api.pey.mx', '')),
    [
      '/transaction/codi/qr/AB%2F12',
      '/transaction/PN',
      '/transaction/codi/qr/AB%2F12?nextToken=a%20b',
    ],
  );
  assert.deepEqual(
    found.map(({ id, paid }) => [id, paid]),
    [
      [documented.id, true],
      ['SEGUNDO', true],
      ['PN', false],
    ],
  );
  assert.deepEqual(found[0], {
    id: documented.id,
    paid: true,
    cents: 1999,
    currency: 'MXN',
    paidAt: '2024-01-01T00:01:00.000Z',
    folio: request.folio,
    charge: request.charge,
    qrId: 'AB/12',
  });
});

test("an amount is never rounded to the charge's", async () => {
  for (const [amount, cents] of [
    [0.01, 1],
    [19.99, 1999],
    [0.1 + 0.2, 30],
    [0.015, 1.5],
    ['19.99', 0],
    [null, 0],
  ] as const) {
    const { provider } = fakePey([200, { ...documented, amount }]);
    assert.equal((await provider.getPayment('x'))?.cents, cents);
  }
});

test("pey's errors say whether to try again and never repeat its words", async () => {
  const error = (type: string) => ({ error: { type, message: `El teléfono ${PHONE} no existe` } });
  for (const [status, type, kind] of [
    [400, 'CREATE_CODI_PN_ERROR', 'rejected'],
    [401, undefined, 'rejected'],
    [429, 'CALL_LIMIT_REACHED', 'unavailable'],
    [503, 'SERVICE_UNAVAILABLE', 'unavailable'],
    [500, 'INTERNAL_SERVER_ERROR', 'unknown'],
    [502, 'CREATE_CODI_PN_ERROR', 'unknown'],
  ] as const) {
    const { provider } = fakePey([status, type ? error(type) : {}]);
    await assert.rejects(provider.notify(request, PHONE), (caught: ProviderError) => {
      assert.equal(caught.kind, kind);
      assert.equal(caught.code, type ?? 'HTTP_401');
      assert.ok(!`${caught.stack}${caught.cause}`.includes(PHONE));
      return true;
    });
  }
  const { provider } = fakePey([404, error('NOT_FOUND')]);
  assert.equal(await provider.getPayment('x'), null);
  const broken = fakePey([201, { id: 'sin qr' }]);
  await assert.rejects(broken.provider.createQr(request), { kind: 'unknown' });
});

test('pey gets a limited time to answer', async () => {
  const provider = createPeyProvider({
    apiKey: 'x',
    timeoutMs: 20,
    fetch: (_, init) =>
      new Promise((_resolve, reject) => {
        init!.signal!.addEventListener('abort', () => reject(new Error(`para ${PHONE}`)));
      }),
  });
  // Keeps the process alive: the timeout's own timer does not.
  const alive = setTimeout(() => {}, 1000);
  await assert.rejects(provider.notify(request, PHONE), (error: ProviderError) => {
    assert.equal(error.kind, 'unknown');
    assert.ok(!`${error.stack}${error.cause}`.includes(PHONE));
    return true;
  });
  clearTimeout(alive);
  assert.equal(provider.readWebhook, undefined);
});

test('webhooks are read as pey documents them', () => {
  const secret = `whsec_${btoa('un secreto de prueba')}`;
  const signer = new Webhook(secret);
  const read = (event: object) => {
    const body = JSON.stringify(event);
    return readPeyWebhook(secret, body, signWebhook(signer, body, new Date(), 'msg_1'));
  };
  const { metadata } = documented;
  const event = {
    type: 'codi.qr.payment_received',
    transactionId: 'T1',
    amount: 150,
    codiQrId: '35a13c183a',
    datePaid: 1790724818,
    numRef: '34567',
    metadata,
  };
  assert.deepEqual(read(event), {
    id: 'msg_1',
    transactionId: 'T1',
    cents: 15000,
    qrId: '35a13c183a',
    folio: request.folio,
    charge: request.charge,
  });
  assert.equal(read({ ...event, type: 'payment_link.status_updated' }), null);
  assert.equal(read({ ...event, transactionId: undefined }), null);
});
