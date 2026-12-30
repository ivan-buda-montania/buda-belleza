import { MAX_QUANTITY, type QuoteLine } from '../context/quote-store';
import { displayName } from '../lib/display-name';
import type { CategorySlug } from '../types/category';
import type { CatalogFile, Product } from '../types/product';
import { fromCatalog } from './source';

export let catalogBrands: CatalogFile['brands'] = [];
export let products: Product[] = [];
/** Prices appear in the store as staff add them. */
export let showsPrices = false;
let byId = new Map<string, Product>();

fromCatalog((catalog) => {
  catalogBrands = catalog.brands;
  products = catalog.products.map((product) => ({
    ...product,
    sku: product.id,
    title: displayName(product),
  }));
  showsPrices = products.some((product) => product.price !== undefined);
  byId = new Map(products.map((product) => [product.id, product]));
});

export const getProductById = (id: string) => byId.get(id);

/** Turns saved or shared codes into lines, skipping products that are no longer published. */
export function resolveLines(items: { id: string; quantity: number }[]): QuoteLine[] {
  const lines = new Map<string, QuoteLine>();
  for (const { id, quantity } of items) {
    const product = byId.get(id);
    if (!product) continue;
    const pieces = Math.min(MAX_QUANTITY, Math.max(1, Math.trunc(quantity) || 1));
    lines.set(id, { product, quantity: pieces });
  }
  return [...lines.values()];
}

/** In the order chosen for the home page. */
export function getFeatured() {
  return products
    .filter((product) => product.salesRank !== undefined)
    .sort((a, b) => (a.salesRank ?? 0) - (b.salesRank ?? 0));
}

/** Most recent first. */
export function getNewArrivals() {
  return products
    .filter((product) => product.tags?.includes('new'))
    .sort((a, b) => (b.firstSeen ?? '').localeCompare(a.firstSeen ?? ''));
}

export function getProductsByCategory(categorySlug: CategorySlug) {
  return products.filter((product) => product.categorySlug === categorySlug);
}
