/** Who moves the money. Anything that fits this interface can replace pey, e.g. BBVA CoDi Plus. */
import { Webhook } from 'standardwebhooks';
import type { Transaction } from './payments.ts';
import { readPeyWebhook } from './pey.ts';

export interface ChargeRequest {
  cents: number;
  folio: string;
  /** Our id, to recognise the payment later. */
  charge: string;
  /** Seven digits at most. */
  reference: string;
  /** What the payer reads: 40 characters at most. */
  concept: string;
  seconds: number;
}

/** A notice that a payment arrived. It is only a hint: the payment itself is asked for. */
export interface WebhookEvent {
  id: string;
  transactionId: string;
  cents: number;
  folio?: string;
  charge?: string;
  qrId?: string;
}

export interface PaymentSearch {
  qrId: string;
  noticeIds: string[];
  charge: string;
  /** A notice was asked for and never answered. */
  hasUnknownNotice: boolean;
}

export interface PaymentProvider {
  name: string;
  createQr(charge: ChargeRequest): Promise<{ id: string; text: string }>;
  /** The phone is used here and nowhere else. */
  notify(charge: ChargeRequest, phone: string): Promise<{ id: string }>;
  getPayment(id: string): Promise<Transaction | null>;
  findPayments(search: PaymentSearch): Promise<Transaction[]>;
  /** Throws unless the provider signed it. Missing when there is no secret to check it with. */
  readWebhook?(body: string, headers: Record<string, string | undefined>): WebhookEvent | null;
}

/**
 * `rejected`: it said no. `unavailable`: it did nothing, try later. `unknown`: it may have done it.
 * Carries a code and never the provider's words, which could repeat a phone number.
 */
export class ProviderError extends Error {
  readonly kind: 'rejected' | 'unavailable' | 'unknown';
  readonly code: string;
  readonly status?: number;
  constructor(kind: ProviderError['kind'], code: string, status?: number) {
    super(`${kind}: ${code}`);
    this.kind = kind;
    this.code = code;
    this.status = status;
  }
}

/** Phones the simulator says have no CoDi. */
export const UNREGISTERED_PHONE = /^00/;

/** A pretend pey that moves no money, for this computer and the tests. */
export function createSimulator(now = () => new Date()) {
  const secret = `whsec_${btoa(crypto.randomUUID())}`;
  const signer = new Webhook(secret);
  const requests = new Map<string, { charge: ChargeRequest; kind: 'qr' | 'pn' }>();
  const payments: Transaction[] = [];
  const control = {
    /** Simulates that it does not answer. */
    offline: false,
    /** Phones are not kept: only how many notices went out. */
    notices: 0,
  };

  const answer = () => {
    if (control.offline) throw new ProviderError('unknown', 'NO_RESPONSE');
  };
  const open = (kind: 'qr' | 'pn', charge: ChargeRequest) => {
    const id = crypto.randomUUID();
    requests.set(id, { charge, kind });
    return id;
  };

  const provider: PaymentProvider = {
    name: 'simulado',
    async createQr(charge) {
      answer();
      const id = open('qr', charge);
      return { id, text: `SIMULADO: este codigo no cobra nada. ${id}` };
    },
    async notify(charge, phone) {
      answer();
      if (UNREGISTERED_PHONE.test(phone)) {
        throw new ProviderError('rejected', 'CREATE_CODI_PN_ERROR', 400);
      }
      control.notices += 1;
      return { id: open('pn', charge) };
    },
    async getPayment(id) {
      answer();
      return payments.find((payment) => payment.id === id) ?? null;
    },
    async findPayments({ qrId, noticeIds, charge, hasUnknownNotice }) {
      answer();
      return payments.filter(
        (payment) =>
          payment.qrId === qrId ||
          noticeIds.includes(payment.id) ||
          (hasUnknownNotice && payment.charge === charge),
      );
    },
    readWebhook: (body, headers) => readPeyWebhook(secret, body, headers),
  };

  return {
    provider,
    control,
    secret,
    /** What could be paid now, oldest first. */
    requests: () => [...requests].map(([id, request]) => ({ id, ...request })),
    /** Pays a QR or a notice and returns the webhook pey would send. */
    pay(id: string, changes: Partial<Pick<Transaction, 'cents' | 'currency' | 'paidAt'>> = {}) {
      const { charge, kind } = requests.get(id)!;
      const payment: Transaction = {
        id: kind === 'pn' ? id : crypto.randomUUID(),
        paid: true,
        cents: charge.cents,
        currency: 'MXN',
        paidAt: now().toISOString(),
        folio: charge.folio,
        charge: charge.charge,
        ...(kind === 'qr' && { qrId: id }),
        ...changes,
      };
      payments.push(payment);
      const body = JSON.stringify({
        type: `codi.${kind}.payment_received`,
        transactionId: payment.id,
        amount: payment.cents / 100,
        concept: charge.concept,
        numRef: charge.reference,
        datePaid: Date.parse(payment.paidAt) / 1000,
        ...(kind === 'qr' && { codiQrId: id }),
        metadata: {
          clabe: '000000000000000000',
          externalMetadata: { folio: charge.folio, cobro: charge.charge },
        },
      });
      // By the real clock, which is the one its signature is checked against.
      return { body, headers: signWebhook(signer, body, new Date()) };
    },
  };
}

export type Simulator = ReturnType<typeof createSimulator>;

/** The headers pey would sign a body with. */
export function signWebhook(
  signer: Webhook,
  body: string,
  at: Date,
  id: string = crypto.randomUUID(),
) {
  return {
    'webhook-id': id,
    'webhook-timestamp': String(Math.floor(at.getTime() / 1000)),
    'webhook-signature': signer.sign(id, at, body),
  };
}
