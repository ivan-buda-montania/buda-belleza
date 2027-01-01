/** pey's API (https://docs.pey.mx, version 2026-10-20). Runs on the server only: it has the key. */
import { Webhook } from 'standardwebhooks';
import { ProviderError, type PaymentProvider, type WebhookEvent } from './payment-provider.ts';
import { toCents, type Transaction } from './payments.ts';

const BASE_URL = 'https://api.pey.mx';

type Json = Record<string, unknown>;

const object = (value: unknown): Json =>
  typeof value === 'object' && value !== null ? (value as Json) : {};
const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

/** `externalMetadata` is ours; beside it comes the payer's account, which goes no further. */
function ours(metadata: unknown) {
  const { folio, cobro } = object(object(metadata).externalMetadata);
  return { folio: text(folio), charge: text(cobro) };
}

/** Never rounds: $0.014 is not $0.01. Never NaN either: DynamoDB refuses to store it. */
const received = (amount: unknown) =>
  toCents(amount) ?? (typeof amount === 'number' && Number.isFinite(amount) ? amount * 100 : 0);

function toTransaction(value: unknown, qrId?: string): Transaction {
  const item = object(value);
  const paidAt = item.datePaid ?? item.dateCreated;
  const id = text(item.id);
  if (!id || typeof paidAt !== 'number') throw new ProviderError('unknown', 'INVALID_RESPONSE');
  return {
    id,
    paid: item.status === 'PAID',
    cents: received(item.amount),
    currency: text(item.currency) ?? '',
    paidAt: new Date(paidAt * 1000).toISOString(),
    ...ours(item.metadata),
    ...(qrId && { qrId }),
  };
}

/**
 * Checks the signature over the body exactly as it came, and only then reads it. Throws if it is
 * not pey's or is older than five minutes; null if it is about something else.
 */
export function readPeyWebhook(
  secret: string,
  body: string,
  headers: Record<string, string | undefined>,
): WebhookEvent | null {
  const signed = {
    'webhook-id': headers['webhook-id'] ?? '',
    'webhook-timestamp': headers['webhook-timestamp'] ?? '',
    'webhook-signature': headers['webhook-signature'] ?? '',
  };
  new Webhook(secret).verify(body, signed);

  const event = object(JSON.parse(body));
  if (event.type !== 'codi.qr.payment_received' && event.type !== 'codi.pn.payment_received') {
    return null;
  }
  const transactionId = text(event.transactionId);
  if (!transactionId) return null;
  return {
    id: signed['webhook-id'],
    transactionId,
    cents: received(event.amount),
    qrId: text(event.codiQrId),
    ...ours(event.metadata),
  };
}

interface PeyOptions {
  apiKey: string;
  /** Without it, payments are only found by asking. */
  webhookSecret?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function createPeyProvider({
  apiKey,
  webhookSecret,
  fetch: send = fetch,
  timeoutMs = 10_000,
}: PeyOptions): PaymentProvider {
  async function call(method: 'GET' | 'POST', path: string, body?: Json): Promise<Json> {
    let response: Response;
    let result: Json;
    try {
      response = await send(BASE_URL + path, {
        method,
        headers: {
          authorization: `Bearer ${apiKey}`,
          ...(body && { 'content-type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      result = object(await response.json());
    } catch {
      // The original error is left out on purpose: nothing of the request may reach the logs.
      throw new ProviderError('unknown', 'NO_RESPONSE');
    }
    if (response.ok) return result;
    const code = text(object(result.error).type) ?? `HTTP_${response.status}`;
    if (response.status === 429 || response.status === 503) {
      throw new ProviderError('unavailable', code);
    }
    throw new ProviderError(response.status < 500 ? 'rejected' : 'unknown', code, response.status);
  }

  const payload = ({ cents, concept, reference, seconds, folio, charge }: ChargePayload) => ({
    amount: cents / 100,
    concept,
    expiration: seconds,
    numRef: reference,
    metadata: { folio, cobro: charge },
  });

  async function getPayment(id: string) {
    try {
      return toTransaction(await call('GET', `/transaction/${encodeURIComponent(id)}`));
    } catch (error) {
      if (error instanceof ProviderError && error.status === 404) return null;
      throw error;
    }
  }

  return {
    name: 'pey',
    async createQr(charge) {
      const result = await call('POST', '/codi/qr', payload(charge));
      const [id, qr] = [text(result.id), text(result.qrString)];
      if (!id || !qr) throw new ProviderError('unknown', 'INVALID_RESPONSE');
      return { id, text: qr };
    },
    async notify(charge, phone) {
      const result = await call('POST', '/codi/pn', { ...payload(charge), phoneNumber: phone });
      const id = text(result.transactionId);
      if (!id) throw new ProviderError('unknown', 'INVALID_RESPONSE');
      return { id };
    },
    getPayment,
    async findPayments({ qrId, noticeIds, charge, hasUnknownNotice }) {
      const qr = async () => {
        const found: Transaction[] = [];
        let next: string | undefined;
        do {
          const query = next ? `?nextToken=${encodeURIComponent(next)}` : '';
          const page = await call(
            'GET',
            `/transaction/codi/qr/${encodeURIComponent(qrId)}${query}`,
          );
          for (const item of Array.isArray(page.items) ? page.items : []) {
            found.push(toTransaction(item, qrId));
          }
          next = text(page.nextToken);
        } while (next && found.length < 200);
        return found;
      };
      // A notice whose id never reached us can only be recognised by what we attached to it.
      const unknown = async () => {
        const { items } = await call('GET', '/transaction/api-key');
        return (Array.isArray(items) ? items : [])
          .map((item) => toTransaction(item))
          .filter((transaction) => transaction.charge === charge);
      };
      const lists = await Promise.all([
        qr(),
        Promise.all(noticeIds.map(getPayment)),
        hasUnknownNotice ? unknown() : [],
      ]);
      // The same payment can come twice: the first one knows its QR.
      const byId = new Map<string, Transaction>();
      for (const found of lists.flat()) if (found && !byId.has(found.id)) byId.set(found.id, found);
      return [...byId.values()];
    },
    readWebhook: webhookSecret
      ? (body, headers) => readPeyWebhook(webhookSecret, body, headers)
      : undefined,
  };
}

type ChargePayload = Parameters<PaymentProvider['createQr']>[0];
