/** In-memory store with the same rules as DynamoDB, for the local server and tests. */
import type { CatalogFile } from '../../src/types/product.ts';
import { ConflictError, type Store } from './api.ts';
import { fromPublishedCatalog, type AdminCatalog } from './catalog.ts';
import type { DayCounts, Order, SearchCount } from './orders.ts';
import type { Payment } from './payments.ts';
import { storeDate } from '../../src/lib/folio.ts';

/** Orders and what was charged for them, to keep between restarts. */
export interface SavedPayments {
  orders: Order[];
  payments: Payment[];
  webhooks: string[];
}

export function createMemoryStore(
  seed: CatalogFile,
  saved?: AdminCatalog,
  savedPayments?: SavedPayments,
) {
  const now = new Date();
  const catalog: AdminCatalog = saved ?? {
    products: fromPublishedCatalog(seed, now),
    brands: seed.brands,
    published: { at: now.toISOString(), by: 'carga inicial', count: seed.products.length },
  };
  const products = new Map(catalog.products.map((product) => [product.id, product]));
  const brands = new Map(catalog.brands.map((brand) => [brand.id, brand]));
  let published = catalog.published;
  const orders = new Map(savedPayments?.orders.map((order) => [order.folio, order]));
  const payments = new Map(savedPayments?.payments.map((payment) => [payment.folio, payment]));
  const webhooks = new Set(savedPayments?.webhooks);
  const hits = new Map<string, { window: number; count: number }>();
  const days = new Map<string, DayCounts>();
  const searches = new Map<string, SearchCount>();

  const snapshot = (): AdminCatalog => ({
    products: [...products.values()],
    brands: [...brands.values()],
    published,
  });

  const store: Store = {
    readCatalog: async () => snapshot(),
    readBrands: async () => [...brands.values()],
    readProducts: async (ids) => ids.flatMap((id) => products.get(id) ?? []),
    async writeProducts(next) {
      const lost = next.filter((item) => (products.get(item.id)?.rev ?? 0) !== item.rev - 1);
      if (lost.length > 0) throw new ConflictError(lost.map((item) => item.id));
      for (const item of next) products.set(item.id, item);
    },
    async addBrand(brand) {
      if (brands.has(brand.id)) throw new ConflictError([brand.id]);
      brands.set(brand.id, brand);
    },
    async writePublication(next) {
      published = next;
    },
    async addOrder(order) {
      if (!orders.has(order.folio)) orders.set(order.folio, order);
    },
    async deleteOrder(folio) {
      orders.delete(folio);
    },
    readOrder: async (folio) => orders.get(folio),
    readPayment: async (folio) => structuredClone(payments.get(folio)),
    readPayments: async () => structuredClone([...payments.values()]),
    async writePayment(payment) {
      if ((payments.get(payment.folio)?.rev ?? 0) !== payment.rev - 1) {
        throw new ConflictError([payment.folio]);
      }
      payments.set(payment.folio, structuredClone(payment));
    },
    findFolio: async (token) =>
      [...payments.values()].find(({ charges }) => charges.some((c) => c.token === token))?.folio,
    async hit(key, windowSeconds, now) {
      const window = Math.floor(now.getTime() / 1000 / windowSeconds);
      const known = hits.get(key);
      const count = known?.window === window ? known.count + 1 : 1;
      hits.set(key, { window, count });
      return count;
    },
    sawWebhook: async (id) => webhooks.has(id),
    rememberWebhook: async (id) => void webhooks.add(id),
    async count(event, now) {
      const date = storeDate(now);
      const day = days.get(date) ?? { date, searches: 0, adds: 0, whatsapp: 0 };
      days.set(date, day);
      if (event.type === 'add') day.adds += 1;
      if (event.type === 'whatsapp') day.whatsapp += 1;
      if (event.type !== 'search') return;
      day.searches += 1;
      if (!event.term) return;
      const search = searches.get(event.term) ?? { term: event.term, count: 0, misses: 0 };
      searches.set(event.term, search);
      search.count += 1;
      if (!event.found) search.misses += 1;
    },
    readActivity: async () => ({
      orders: [...orders.values()].sort((a, b) => b.at.localeCompare(a.at)),
      days: [...days.values()],
      searches: [...searches.values()].sort((a, b) => b.count - a.count),
    }),
  };
  const paymentsSnapshot = (): SavedPayments => ({
    orders: [...orders.values()],
    payments: [...payments.values()],
    webhooks: [...webhooks],
  });
  return { store, snapshot, paymentsSnapshot };
}
