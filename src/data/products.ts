import type { CategorySlug } from '../types/category';
import type { Product } from '../types/product';
import { getCatalog } from './source';

const catalog = getCatalog();

export const catalogBrands = catalog.brands;

export const products: Product[] = catalog.products.map((product) => ({
  ...product,
  sku: product.id,
}));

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
