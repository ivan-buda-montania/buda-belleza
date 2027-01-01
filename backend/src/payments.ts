/**
 * CoDi charges: what staff confirmed, what was asked for and what arrived. Only the rules, without
 * network or storage. An order never changes: its payment is kept apart, under the same folio.
 * Loaded by the panel too, for its types: nothing from Node here.
 */
import type { Order } from './orders.ts';

export const CURRENCY = 'MXN';
/** A QR cannot be cancelled, so the next charge has to wait for this one to expire. */
export const CHARGE_MS = 30 * 60_000;
/** The shortest pey allows. */
export const NOTICE_MS = 6 * 60_000;
export const MAX_NOTICES = 3;
/** pey starts counting a few seconds after us, and banks confirm a few seconds later. */
export const SETTLE_MS = 60_000;
/** How long a charge holds the order while the provider has not answered. */
const CREATING_MS = 60_000;
const MAX_CENTS = 100_000_000;

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export type ChargeStatus = 'pendiente' | 'pagado' | 'vencido' | 'revisar';

/** Why a person has to look at a payment. */
export type ReceiptProblem = 'cobro' | 'monto' | 'moneda' | 'tarde' | 'repetido';

export interface ConfirmedLine {
  id: string;
  name: string;
  quantity: number;
  priceCents: number;
}

export interface Confirmation {
  lines: ConfirmedLine[];
  shippingCents: number;
  /** Always added up here, never received. */
  totalCents: number;
  at: string;
  by: string;
}

/** Money that arrived, as the provider reports it. Never the payer's account or phone. */
export interface Receipt {
  id: string;
  cents: number;
  currency: string;
  paidAt: string;
  problem?: ReceiptProblem;
}

/** A charge sent to a phone. The number is not kept. */
export interface Notice {
  expiresAt: string;
  /** Missing while we do not know whether it went out. */
  id?: string;
}

export interface Charge {
  id: string;
  /** What the public link carries: 128 random bits. */
  token: string;
  /** The folio does not fit in CoDi's seven digits. */
  reference: string;
  cents: number;
  createdAt: string;
  by: string;
  expiresAt: string;
  /** Missing until the provider creates it. */
  qr?: { id: string; text: string };
  notices: Notice[];
  receipts: Receipt[];
}

export interface Payment {
  folio: string;
  /** Goes up by one with each change, so two people cannot overwrite each other. */
  rev: number;
  confirmation: Confirmation;
  /** Oldest first. */
  charges: Charge[];
}

/** A payment as the provider knows it. */
export interface Transaction {
  id: string;
  paid: boolean;
  /** Not a whole number, or 0, if the amount makes no sense: it will match no charge. */
  cents: number;
  currency: string;
  paidAt: string;
  /** What we attached when asking for the money. */
  folio?: string;
  charge?: string;
  qrId?: string;
}

/** What the panel sees. */
export interface PaymentView {
  folio: string;
  rev: number;
  confirmation: Confirmation;
  /** Null before the first charge. */
  status: ChargeStatus | null;
  /** Why it cannot be confirmed or charged again. */
  blocked: string | null;
  /** The latest one. */
  charge: Pick<Charge, 'token' | 'cents' | 'expiresAt'> | null;
  receipts: Receipt[];
}

export type PaymentsState =
  | { enabled: false }
  | {
      enabled: true;
      provider: string;
      maxCents: number;
      payments: PaymentView[];
      /** Made-up prices, in cents, for trying charges on this computer. */
      samplePrices?: Record<string, number>;
    };

/** What anyone with the link sees: nothing about the customer. */
export interface PublicCharge {
  folio: string;
  cents: number;
  status: ChargeStatus;
  expiresAt: string;
  /** Whether it can still change by itself. */
  watch: boolean;
  qr?: string;
  /** Until when the charge already sent to a phone can be paid. */
  noticeUntil?: string;
  canNotify: boolean;
}

/** Pesos to cents; null unless it is an amount with two decimals at most. */
export function toCents(amount: unknown): number | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return null;
  const cents = Math.round(amount * 100);
  return cents <= MAX_CENTS && Math.abs(amount * 100 - cents) < 1e-6 ? cents : null;
}

/** Every product of the order, each with its quantity (0: not in stock) and price. */
export function parseConfirmation(
  body: Record<string, unknown>,
  order: Order,
): Pick<Confirmation, 'lines' | 'shippingCents' | 'totalCents'> | string {
  const sent = new Map<unknown, { quantity?: unknown; price?: unknown }>();
  for (const line of Array.isArray(body.lines) ? body.lines : []) sent.set(line?.id, line);
  if (sent.size !== order.lines.length) return 'Revisa los productos del pedido.';

  const lines: ConfirmedLine[] = [];
  for (const { id, name } of order.lines) {
    const line = sent.get(id);
    const quantity = line?.quantity;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity)) {
      return `Escribe la cantidad de ${name}.`;
    }
    if (quantity < 0 || quantity > 9999) return `Revisa la cantidad de ${name}.`;
    if (quantity === 0) continue;
    const priceCents = toCents(line?.price);
    if (!priceCents) return `Escribe el precio de ${name}.`;
    lines.push({ id, name, quantity, priceCents });
  }
  if (lines.length === 0) return 'Deja al menos un producto con existencias.';

  const shippingCents = body.shipping === undefined ? 0 : toCents(body.shipping);
  if (shippingCents === null) return 'Revisa el costo de envío.';
  const totalCents = lines.reduce(
    (sum, line) => sum + line.priceCents * line.quantity,
    shippingCents,
  );
  if (totalCents > MAX_CENTS) return 'El total es demasiado alto.';
  return { lines, shippingCents, totalCents };
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/** Holds the order until the provider answers; then `withQr` gives it its real expiry. */
export function newCharge(confirmation: Confirmation, by: string, now: Date): Charge {
  const [random] = crypto.getRandomValues(new Uint32Array(1));
  return {
    id: crypto.randomUUID(),
    token: randomToken(),
    reference: String(1_000_000 + (random % 9_000_000)),
    cents: confirmation.totalCents,
    createdAt: now.toISOString(),
    by,
    expiresAt: new Date(now.getTime() + CREATING_MS).toISOString(),
    notices: [],
    receipts: [],
  };
}

export const withQr = (charge: Charge, qr: { id: string; text: string }): Charge => ({
  ...charge,
  qr,
  expiresAt: new Date(Date.parse(charge.createdAt) + CHARGE_MS).toISOString(),
});

/** Changes one charge of a payment. */
export const withCharge = (payment: Payment, id: string, change: (charge: Charge) => Charge) => ({
  ...payment,
  charges: payment.charges.map((charge) => (charge.id === id ? change(charge) : charge)),
});

export const isBefore = (now: Date, iso: string, extraMs = 0) =>
  now.getTime() < Date.parse(iso) + extraMs;

export function chargeStatus({ receipts, expiresAt }: Charge, now: Date): ChargeStatus {
  if (receipts.some(({ problem }) => problem)) return 'revisar';
  if (receipts.length > 0) return 'pagado';
  return isBefore(now, expiresAt) ? 'pendiente' : 'vencido';
}

const allReceipts = (payment: Payment) => payment.charges.flatMap(({ receipts }) => receipts);

export const hasReceipts = (payment: Payment) => allReceipts(payment).length > 0;

/** Money that arrived through any charge counts for the whole order. */
export function paymentStatus(payment: Payment, now: Date): ChargeStatus | null {
  const receipts = allReceipts(payment);
  if (receipts.some(({ problem }) => problem)) return 'revisar';
  if (receipts.length > 0) return 'pagado';
  const last = payment.charges.at(-1);
  return last ? chargeStatus(last, now) : null;
}

/** What stops the order from being confirmed or charged again. */
export function blockedBy(payment: Payment, now: Date): string | null {
  const status = paymentStatus(payment, now);
  if (status === 'revisar') return 'Hay un pago por revisar en este pedido.';
  if (status === 'pagado') return 'Este pedido ya está pagado.';
  const last = payment.charges.at(-1);
  return last && isBefore(now, last.expiresAt, SETTLE_MS)
    ? 'Hay un cobro vigente y no se puede cancelar. Espera un minuto después de que venza.'
    : null;
}

/**
 * Writes down a payment once; null if there is nothing new. Only an exact, timely and first
 * payment is good: anything else is kept with the reason a person must look at it. `doubt` is
 * a reason found before getting here.
 */
export function addReceipt(
  payment: Payment,
  transaction: Transaction,
  doubt?: ReceiptProblem,
): Payment | null {
  const { id, paid, cents, currency, paidAt, qrId } = transaction;
  if (!paid || allReceipts(payment).some((receipt) => receipt.id === id)) return null;

  const known = payment.charges.find(
    (charge) =>
      (qrId !== undefined && charge.qr?.id === qrId) ||
      charge.notices.some((notice) => notice.id === id) ||
      charge.id === transaction.charge,
  );
  const charge = known ?? payment.charges.at(-1);
  if (!charge) return null;

  const agrees =
    known !== undefined &&
    (transaction.folio ?? payment.folio) === payment.folio &&
    (transaction.charge ?? charge.id) === charge.id &&
    (qrId ?? charge.qr?.id) === charge.qr?.id;
  const problem: ReceiptProblem | undefined =
    doubt ??
    (!agrees
      ? 'cobro'
      : currency !== CURRENCY
        ? 'moneda'
        : cents !== charge.cents
          ? 'monto'
          : !isBefore(new Date(paidAt), charge.expiresAt, SETTLE_MS)
            ? 'tarde'
            : allReceipts(payment).some((receipt) => !receipt.problem)
              ? 'repetido'
              : undefined);
  const receipt: Receipt = { id, cents, currency, paidAt, ...(problem && { problem }) };
  return withCharge(payment, charge.id, (current) => ({
    ...current,
    receipts: [...current.receipts, receipt],
  }));
}

export function toPaymentView(payment: Payment, now: Date): PaymentView {
  const { folio, rev, confirmation } = payment;
  const last = payment.charges.at(-1);
  return {
    folio,
    rev,
    confirmation,
    status: paymentStatus(payment, now),
    blocked: blockedBy(payment, now),
    charge: last?.qr ? { token: last.token, cents: last.cents, expiresAt: last.expiresAt } : null,
    receipts: allReceipts(payment),
  };
}

/** The notice that can still be paid, if any. */
export const liveNotice = ({ notices }: Charge, now: Date) =>
  notices.find(({ expiresAt }) => isBefore(now, expiresAt));

export function toPublicCharge(payment: Payment, charge: Charge, now: Date): PublicCharge {
  const paid = allReceipts(payment).length > 0;
  const status = paid ? paymentStatus(payment, now)! : chargeStatus(charge, now);
  const open = status === 'pendiente';
  const notice = open ? liveNotice(charge, now) : undefined;
  return {
    folio: payment.folio,
    cents: charge.cents,
    status,
    expiresAt: charge.expiresAt,
    watch: !paid && isBefore(now, charge.expiresAt, 2 * SETTLE_MS),
    ...(open && { qr: charge.qr?.text }),
    ...(notice && { noticeUntil: notice.expiresAt }),
    canNotify:
      open &&
      !notice &&
      charge.notices.length < MAX_NOTICES &&
      // Otherwise the notice would outlive the charge.
      isBefore(now, charge.expiresAt, -NOTICE_MS),
  };
}
