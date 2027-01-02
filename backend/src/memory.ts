/** In-memory store with the same rules as DynamoDB, for the local server and tests. */
import type { CatalogFile } from '../../src/types/product.ts';
import { ConflictError, type Store } from './api.ts';
import { fromPublishedCatalog, type AdminCatalog } from './catalog.ts';
import type { DayCounts, Order, SearchCount } from './orders.ts';
import { storeDate } from '../../src/lib/folio.ts';

export function createMemoryStore(seed: CatalogFile, saved?: AdminCatalog) {
  const now = new Date();
  const catalog: AdminCatalog = saved ?? {
    products: fromPublishedCatalog(seed, now),
    brands: seed.brands,
    categories: seed.categories ?? [],
    published: { at: now.toISOString(), by: 'carga inicial', count: seed.products.length },
  };
  const products = new Map(catalog.products.map((product) => [product.id, product]));
  const brands = new Map(catalog.brands.map((brand) => [brand.id, brand]));
  // Data saved on this computer before categories could be added lacks them.
  const categories = new Map((catalog.categories ?? []).map((item) => [item.slug, item]));
  let published = catalog.published;
  const orders = new Map<string, Order>();
  const days = new Map<string, DayCounts>();
  const searches = new Map<string, SearchCount>();

  const snapshot = (): AdminCatalog => ({
    products: [...products.values()],
    brands: [...brands.values()],
    categories: [...categories.values()],
    published,
  });

  const store: Store = {
    readCatalog: async () => snapshot(),
    readBrands: async () => [...brands.values()],
    readCategories: async () => [...categories.values()],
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
    async addCategory(category) {
      if (categories.has(category.slug)) throw new ConflictError([category.slug]);
      categories.set(category.slug, category);
    },
    async writePublication(next) {
      if (!published || published.at < next.at) published = next;
    },
    async addOrder(order) {
      if (!orders.has(order.folio)) orders.set(order.folio, order);
    },
    async deleteOrder(folio) {
      orders.delete(folio);
    },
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
  return { store, snapshot };
}
