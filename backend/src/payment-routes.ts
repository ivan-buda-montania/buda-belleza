/** The API of CoDi charges: three public routes for who pays and who tells us, the rest for staff. */
import { createHmac } from 'node:crypto';
import { FOLIO_PATTERN } from '../../src/lib/folio.ts';
import { ConflictError, fail, type ApiRequest, type ApiResponse, type Store } from './api.ts';
import { ProviderError, type PaymentProvider } from './payment-provider.ts';
import {
  addReceipt,
  blockedBy,
  CHARGE_MS,
  chargeStatus,
  hasReceipts,
  isBefore,
  liveNotice,
  MAX_NOTICES,
  newCharge,
  NOTICE_MS,
  parseConfirmation,
  SETTLE_MS,
  TOKEN_PATTERN,
  toCents,
  toPaymentView,
  toPublicCharge,
  withCharge,
  withQr,
  type Charge,
  type Payment,
  type PaymentsState,
  type ReceiptProblem,
  type Transaction,
} from './payments.ts';
import { createPeyProvider } from './pey.ts';

export const WEBHOOK_ROUTE = 'POST /api/webhooks/pey';
/** Open to anyone, but only while charges are on. Not installed on AWS yet. */
export const PAYMENT_ROUTES: ReadonlySet<string> = new Set([
  'POST /api/pay',
  'POST /api/pay/notify',
  WEBHOOK_ROUTE,
]);

/** pey limits the calls of each period without saying how many. */
const CHECK_SECONDS = 30;
const HOUR = 3600;
const MAX_TRIES_PER_CHARGE = 6;
const MAX_TRIES_PER_IP = 10;

export interface Codi {
  provider: PaymentProvider;
  maxCents: number;
  /** Turns addresses into something that cannot be turned back. */
  ipKey: string;
  /** Only on this computer: made-up prices, in cents, by product. */
  samplePrices?: () => Record<string, number>;
}

/** Real charges. Undefined unless CODI_ENABLED=true; then it needs the key. */
export function codiFromEnv(env: Record<string, string | undefined>): Codi | undefined {
  if (env.CODI_ENABLED !== 'true') return undefined;
  if (!env.PEY_API_KEY) throw new Error('Falta PEY_API_KEY');
  const maxCents = toCents(Number(env.CODI_MAX_AMOUNT || 1));
  if (!maxCents) throw new Error('CODI_MAX_AMOUNT no es un monto válido');
  return {
    provider: createPeyProvider({
      apiKey: env.PEY_API_KEY,
      webhookSecret: env.PEY_WEBHOOK_SECRET || undefined,
    }),
    maxCents,
    ipKey: env.PEY_API_KEY,
  };
}

type Now = () => Date;

/** Reads, changes and writes, starting over if someone else wrote meanwhile. */
async function update(
  store: Store,
  folio: string,
  now: Now,
  /** Null leaves it as it is. */
  change: (payment: Payment) => Payment | null,
): Promise<Payment> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const payment = await store.readPayment(folio);
    if (!payment) throw new Error('The payment is gone');
    const changed = change(payment);
    if (!changed) return payment;
    const next = { ...changed, rev: payment.rev + 1 };
    try {
      await store.writePayment(next, now());
      return next;
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
    }
  }
  throw new Error('The payment kept changing');
}

const record = (
  store: Store,
  folio: string,
  now: Now,
  transactions: Transaction[],
  doubt?: ReceiptProblem,
) =>
  update(store, folio, now, (payment) => {
    const next = [...transactions]
      // The first one to pay is the good one.
      .sort((a, b) => a.paidAt.localeCompare(b.paidAt))
      .reduce((current, item) => addReceipt(current, item, doubt) ?? current, payment);
    return next === payment ? null : next;
  });

/** Asks the provider what the latest charge received. Throws ProviderError if it does not say. */
async function check(payment: Payment, store: Store, { provider }: Codi, now: Now) {
  const charge = payment.charges.at(-1);
  if (!charge?.qr) return payment;
  const found = await provider.findPayments({
    qrId: charge.qr.id,
    noticeIds: charge.notices.flatMap(({ id }) => id ?? []),
    charge: charge.id,
    hasUnknownNotice: charge.notices.some(({ id }) => !id),
  });
  return found.length > 0 ? record(store, payment.folio, now, found) : payment;
}

/** Only the code: never what was sent, nor what the provider said. */
function logProvider(what: string, error: unknown) {
  if (!(error instanceof ProviderError)) throw error;
  console.error(`CoDi: ${what} (${error.message})`);
  return error;
}

/** The same question, once every 30 seconds however many people ask. Keeps quiet if it fails. */
async function checkSometimes(payment: Payment, store: Store, codi: Codi, now: Now) {
  const charge = payment.charges.at(-1);
  if (!charge?.qr || hasReceipts(payment)) return payment;
  if (!isBefore(now(), charge.expiresAt, 2 * SETTLE_MS)) return payment;
  if ((await store.hit(`check#${charge.id}`, CHECK_SECONDS, now())) > 1) return payment;
  try {
    return await check(payment, store, codi, now);
  } catch (error) {
    logProvider('no se pudo consultar un cobro', error);
    return payment;
  }
}

export async function handlePayment(
  route: string,
  body: Record<string, unknown>,
  request: ApiRequest,
  store: Store,
  codi: Codi | undefined,
  now: Now,
): Promise<ApiResponse | null> {
  if (route === 'GET /api/payments') {
    const state: PaymentsState = codi ? await readPayments(store, codi, now) : { enabled: false };
    return { status: 200, body: state };
  }
  if (!codi) return null;
  const by = request.user?.email ?? '';
  switch (route) {
    case 'POST /api/payments/confirm':
      return confirm(body, by, store, now);
    case 'POST /api/payments/charge':
      return createCharge(body, by, store, codi, now);
    case 'POST /api/pay':
      return showCharge(body, store, codi, now);
    case 'POST /api/pay/notify':
      return notify(body, request.ip, store, codi, now);
    default:
      return null;
  }
}

async function readPayments(store: Store, codi: Codi, now: Now): Promise<PaymentsState> {
  const payments = await Promise.all(
    (await store.readPayments(now())).map((payment) => checkSometimes(payment, store, codi, now)),
  );
  return {
    enabled: true,
    provider: codi.provider.name,
    maxCents: codi.maxCents,
    payments: payments.map((payment) => toPaymentView(payment, now())),
    ...(codi.samplePrices && { samplePrices: codi.samplePrices() }),
  };
}

const NO_ORDER = 'Ese pedido ya no existe. Actualiza la lista.';

async function readOrder(folio: unknown, store: Store, now: Now) {
  if (typeof folio !== 'string' || !FOLIO_PATTERN.test(folio)) return undefined;
  return store.readOrder(folio, now());
}

/** Staff say what there is and what it costs; the total is added up here. */
async function confirm(
  body: Record<string, unknown>,
  by: string,
  store: Store,
  now: Now,
): Promise<ApiResponse> {
  const order = await readOrder(body.folio, store, now);
  if (!order) return fail(404, NO_ORDER);
  const parsed = parseConfirmation(body, order);
  if (typeof parsed === 'string') return fail(400, parsed);

  const previous = await store.readPayment(order.folio);
  const blocked = previous && blockedBy(previous, now());
  if (blocked) return fail(409, blocked);
  const conflict = fail(409, 'Alguien más cambió este pedido. Actualiza e inténtalo de nuevo.');
  if (body.rev !== (previous?.rev ?? 0)) return conflict;
  const payment: Payment = {
    folio: order.folio,
    rev: (previous?.rev ?? 0) + 1,
    confirmation: { ...parsed, at: now().toISOString(), by },
    charges: previous?.charges ?? [],
  };
  try {
    await store.writePayment(payment, now());
  } catch (error) {
    if (error instanceof ConflictError) return conflict;
    throw error;
  }
  return { status: 200, body: toPaymentView(payment, now()) };
}

const toRequest = (folio: string, charge: Charge, seconds: number) => ({
  cents: charge.cents,
  folio,
  charge: charge.id,
  reference: charge.reference,
  concept: `Buda Beauty ${folio}`,
  seconds,
});

/** Takes no amount: it charges what was confirmed. */
async function createCharge(
  body: Record<string, unknown>,
  by: string,
  store: Store,
  codi: Codi,
  now: Now,
): Promise<ApiResponse> {
  const order = await readOrder(body.folio, store, now);
  if (!order) return fail(404, NO_ORDER);
  const { folio } = order;
  let payment = await store.readPayment(folio);
  if (!payment) return fail(409, 'Confirma el pedido antes de cobrarlo.');

  // A second tap gets the same charge.
  const last = payment.charges.at(-1);
  if (last?.qr && chargeStatus(last, now()) === 'pendiente') {
    return { status: 200, body: toPaymentView(payment, now()) };
  }
  if (last && !hasReceipts(payment)) {
    try {
      payment = await check(payment, store, codi, now);
    } catch (error) {
      logProvider('no se pudo consultar el cobro anterior', error);
      return fail(503, 'No pudimos saber si el cobro anterior se pagó. Inténtalo en un minuto.');
    }
  }

  // Everything is checked again on what is stored when the order is held for this charge.
  let problem: ApiResponse | undefined;
  let charge: Charge | undefined;
  const limit = codi.maxCents;
  await update(store, folio, now, (current) => {
    const blocked = blockedBy(current, now());
    const { totalCents } = current.confirmation;
    problem = blocked
      ? fail(409, blocked)
      : // pey reads 0 as "let the payer choose".
        totalCents < 1
        ? fail(400, 'El total debe ser mayor que cero.')
        : totalCents > limit
          ? fail(400, `El total pasa del límite por cobro: $${(limit / 100).toFixed(2)}.`)
          : undefined;
    if (problem) return null;
    charge = newCharge(current.confirmation, by, now());
    return { ...current, charges: [...current.charges, charge] };
  });
  if (problem || !charge) return problem ?? fail(500, 'Algo falló. Inténtalo de nuevo.');

  const { id } = charge;
  try {
    const qr = await codi.provider.createQr(toRequest(folio, charge, CHARGE_MS / 1000));
    const saved = await update(store, folio, now, (current) =>
      withCharge(current, id, (held) => withQr(held, qr)),
    );
    return { status: 200, body: toPaymentView(saved, now()) };
  } catch (error) {
    // Even if the QR exists, nobody has seen it: it cannot be paid, and trying again is safe.
    await update(store, folio, now, (current) => ({
      ...current,
      charges: current.charges.filter((other) => other.id !== id),
    }));
    const { kind, code } = logProvider('no se creó un cobro', error);
    return kind === 'rejected'
      ? fail(502, `El proveedor rechazó el cobro (${code}).`)
      : fail(503, 'El proveedor de cobros no responde. Inténtalo en un minuto.');
  }
}

async function findCharge(token: unknown, store: Store) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return null;
  const folio = await store.findFolio(token);
  const payment = folio && (await store.readPayment(folio));
  const charge = payment && payment.charges.find((item) => item.token === token && item.qr);
  return charge ? { payment, charge } : null;
}

const NO_CHARGE = 'Este enlace no es válido o ya no existe.';

async function showCharge(
  body: Record<string, unknown>,
  store: Store,
  codi: Codi,
  now: Now,
): Promise<ApiResponse> {
  const found = await findCharge(body.token, store);
  if (!found) return fail(404, NO_CHARGE);
  const payment = await checkSometimes(found.payment, store, codi, now);
  const charge = payment.charges.find(({ id }) => id === found.charge.id) ?? found.charge;
  return { status: 200, body: toPublicCharge(payment, charge, now()) };
}

/** Sends the charge to a phone. The number goes to the provider and is not written anywhere. */
async function notify(
  body: Record<string, unknown>,
  ip: string | undefined,
  store: Store,
  codi: Codi,
  now: Now,
): Promise<ApiResponse> {
  const { phone } = body;
  const found = await findCharge(body.token, store);
  if (!found) return fail(404, NO_CHARGE);
  if (typeof phone !== 'string' || !/^\d{10}$/.test(phone)) {
    return fail(400, 'Escribe los 10 dígitos de tu teléfono.');
  }
  const { folio } = found.payment;
  const { id } = found.charge;

  const address = createHmac('sha256', codi.ipKey)
    .update(ip ?? '')
    .digest('base64url');
  const tries = await Promise.all([
    store.hit(`notify#${id}`, HOUR, now()),
    store.hit(`notify#${address}`, HOUR, now()),
  ]);
  if (tries[0] > MAX_TRIES_PER_CHARGE || tries[1] > MAX_TRIES_PER_IP) {
    return fail(429, 'Hiciste demasiados intentos. Paga con el código QR.');
  }

  // Held before asking, so two taps cannot send two.
  const expiresAt = new Date(now().getTime() + NOTICE_MS).toISOString();
  let problem: ApiResponse | undefined;
  const held = await update(store, folio, now, (payment) => {
    const charge = payment.charges.find((item) => item.id === id)!;
    const { status, canNotify } = toPublicCharge(payment, charge, now());
    problem =
      status !== 'pendiente'
        ? fail(409, 'Este cobro ya no está pendiente.')
        : liveNotice(charge, now())
          ? fail(409, 'Ya enviamos este cobro a un teléfono. Espera a que venza para enviar otro.')
          : charge.notices.length >= MAX_NOTICES
            ? fail(429, 'Ya no se puede enviar más veces. Paga con el código QR.')
            : !canNotify
              ? fail(409, 'Queda poco tiempo para enviarlo. Paga con el código QR.')
              : undefined;
    if (problem) return null;
    return withCharge(payment, id, (item) => ({
      ...item,
      notices: [...item.notices, { expiresAt }],
    }));
  });
  if (problem) return problem;

  const settle = (change: (notices: Charge['notices']) => Charge['notices']) =>
    update(store, folio, now, (payment) =>
      withCharge(payment, id, (item) => ({ ...item, notices: change(item.notices) })),
    );
  const charge = held.charges.find((item) => item.id === id)!;
  try {
    const sent = await codi.provider.notify(toRequest(folio, charge, NOTICE_MS / 1000), phone);
    const payment = await settle((notices) =>
      notices.map((notice) =>
        notice.expiresAt === expiresAt && !notice.id ? { ...notice, id: sent.id } : notice,
      ),
    );
    const current = payment.charges.find((item) => item.id === id)!;
    return { status: 200, body: toPublicCharge(payment, current, now()) };
  } catch (error) {
    const { kind } = logProvider('no se envió una notificación', error);
    if (kind === 'unknown') {
      // It may have gone out: it keeps its place until it would have expired.
      return fail(
        504,
        'No sabemos si el cobro llegó a tu banco. Búscalo en su app; si no está, paga con el código QR.',
      );
    }
    await settle((notices) =>
      notices.filter((notice) => notice.expiresAt !== expiresAt || notice.id),
    );
    // The same words for every reason, so nobody can find out who has CoDi.
    return kind === 'rejected'
      ? fail(422, 'No pudimos enviarlo a ese número. Revísalo o paga con el código QR.')
      : fail(503, 'Por ahora no podemos enviarlo. Paga con el código QR.');
  }
}

/**
 * The provider says that a payment arrived. The signature proves who says it; the payment is then
 * asked for, because the notice does not bring the currency or the state.
 */
export async function receiveWebhook(
  request: ApiRequest,
  store: Store,
  { provider }: Codi,
  now: Now,
): Promise<ApiResponse> {
  if (!provider.readWebhook) return fail(404, 'No encontrado.');
  let event;
  try {
    event = provider.readWebhook(request.body ?? '', request.headers ?? {});
  } catch {
    return fail(401, 'Firma no válida.');
  }
  const done: ApiResponse = { status: 200, body: {} };
  if (!event || (await store.sawWebhook(event.id))) return done;

  const known = event.folio && FOLIO_PATTERN.test(event.folio);
  const payment = known ? await store.readPayment(event.folio!) : undefined;
  if (!payment) {
    console.error(`CoDi: pago sin pedido (transacción ${event.transactionId})`);
    await store.rememberWebhook(event.id, now());
    return done;
  }

  let transaction: Transaction | null;
  try {
    transaction = await provider.getPayment(event.transactionId);
  } catch (error) {
    logProvider('no se pudo comprobar un pago', error);
    transaction = null;
  }
  // Not forgotten: the charge is asked about again from its page and from the panel.
  if (!transaction?.paid) return fail(503, 'Todavía no se puede comprobar el pago.');

  await record(
    store,
    payment.folio,
    now,
    [{ ...transaction, qrId: event.qrId ?? transaction.qrId }],
    event.cents === transaction.cents ? undefined : 'monto',
  );
  await store.rememberWebhook(event.id, now());
  return done;
}
