/** Orders sent on WhatsApp and anonymous counters. The only things shoppers can write. */
import { FOLIO_PATTERN, storeDate } from '../../src/lib/folio.ts';
import { unitPrice } from '../../src/lib/wholesale.ts';
import type { CatalogFile } from '../../src/types/product.ts';
import { ID_PATTERN } from './catalog.ts';

export interface OrderLine {
  id: string;
  name: string;
  quantity: number;
  /** Per piece, published when the order was sent; the wholesale one if it applied. */
  price?: number;
}

export interface Order {
  folio: string;
  /** ISO instant, from the server's clock. */
  at: string;
  lines: OrderLine[];
  name?: string;
  city?: string;
  delivery?: 'pickup' | 'local' | 'shipping';
}

export interface DayCounts {
  /** YYYY-MM-DD at the store. */
  date: string;
  searches: number;
  adds: number;
  whatsapp: number;
}

export interface SearchCount {
  term: string;
  count: number;
  /** Times it returned nothing. */
  misses: number;
}

export interface Activity {
  /** Most recent first. */
  orders: Order[];
  days: DayCounts[];
  searches: SearchCount[];
}

export type ShopperEvent =
  | { type: 'add' }
  | { type: 'whatsapp' }
  /** Without a term when it could identify someone. */
  | { type: 'search'; term?: string; found: boolean };

export const MAX_ORDER_BYTES = 30_000;
export const KEEP_MONTHS = 12;
const MAX_LINES = 300;
const MAX_TEXT = 80;

/** This month and the previous one, so the first days of a month are not empty. */
export function searchMonths(now: Date) {
  const month = storeDate(now).slice(0, 7);
  const lastDayBefore = new Date(Date.parse(`${month}-01T00:00:00Z`) - 86_400_000);
  return [month, lastDayBefore.toISOString().slice(0, 7)];
}

export function mergeSearches(lists: SearchCount[][]): SearchCount[] {
  const merged = new Map<string, SearchCount>();
  for (const { term, count, misses } of lists.flat()) {
    const known = merged.get(term) ?? { term, count: 0, misses: 0 };
    merged.set(term, { term, count: known.count + count, misses: known.misses + misses });
  }
  return [...merged.values()].sort((a, b) => b.count - a.count).slice(0, 500);
}

/** Seconds since 1970, as DynamoDB expects. */
export function expiresAt(now: Date) {
  const date = new Date(now);
  date.setUTCMonth(date.getUTCMonth() + KEEP_MONTHS);
  return Math.floor(date.getTime() / 1000);
}

const text = (value: unknown) =>
  typeof value === 'string'
    ? value
        .replace(/[\s\u0000-\u001f\u007f]+/g, ' ')
        .trim()
        .slice(0, MAX_TEXT)
    : '';

/** Names and prices come from the published catalog, never from the shopper's browser. */
export function parseOrder(
  body: Record<string, unknown>,
  catalog: CatalogFile,
  now: Date,
): Order | null {
  const { folio, lines, delivery } = body;
  const day = typeof folio === 'string' ? FOLIO_PATTERN.exec(folio)?.[1] : undefined;
  // The phone's clock may be a day off; anything else is made up.
  const near = [-1, 0, 1].map((days) =>
    storeDate(new Date(now.getTime() + days * 86_400_000))
      .replace(/-/g, '')
      .slice(2),
  );
  if (!day || !near.includes(day)) return null;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > MAX_LINES) return null;

  const products = new Map(catalog.products.map((product) => [product.id, product]));
  const clean = new Map<string, OrderLine>();
  for (const line of lines as { id?: unknown; quantity?: unknown }[]) {
    const id = line?.id;
    const quantity = line?.quantity;
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) return null;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity)) return null;
    if (quantity < 1 || quantity > 9999) return null;
    const product = products.get(id);
    if (!product) continue;
    const price = product.soldOut ? undefined : unitPrice(product, quantity);
    clean.set(id, {
      id,
      name: product.name,
      quantity,
      ...(price !== undefined && { price }),
    });
  }
  if (clean.size === 0) return null;

  const name = text(body.name);
  const city = text(body.city);
  return {
    folio: folio as string,
    at: now.toISOString(),
    lines: [...clean.values()],
    ...(name && { name }),
    ...(city && { city }),
    ...((delivery === 'pickup' || delivery === 'local' || delivery === 'shipping') && { delivery }),
  };
}

export function parseEvent(body: Record<string, unknown>): ShopperEvent | null {
  if (body.type === 'add' || body.type === 'whatsapp') return { type: body.type };
  if (body.type !== 'search' || typeof body.found !== 'boolean') return null;
  const term = text(body.term).toLowerCase().replace(/\s+/g, ' ').slice(0, 40);
  // Emails and phone numbers typed by mistake count as a search, but are not kept.
  const personal = /@/.test(term) || term.replace(/\D/g, '').length >= 8;
  return { type: 'search', found: body.found, ...(term && !personal && { term }) };
}
