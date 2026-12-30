import { getBrandById } from '../data/brands';
import { categories, getCategoryBySlug } from '../data/categories';
import { products } from '../data/products';
import { fromCatalog } from '../data/source';
import type { Product } from '../types/product';
import { createSearch, tokenize } from './search';

const createIndex = () =>
  createSearch(
    products.map((product) => ({
      id: product.id,
      // Both spellings: "perox 20v" and "peróxido 20 vol", "8.1" and "rubio claro".
      name: `${product.name} ${product.title}`,
      sku: product.sku,
      brand: getBrandById(product.brandId)?.name,
      category: getCategoryBySlug(product.categorySlug)?.name,
    })),
  );

let index: ReturnType<typeof createSearch> | undefined;
fromCatalog(() => {
  index = undefined;
});

/** One index shared by the search bar, the catalog and its facet counts, made on first use. */
export const searchCatalog = (query: string) => (index ??= createIndex())(query);

export function productMatches(product: Product, query: string) {
  return query.trim() === '' || searchCatalog(query).scores.has(product.id);
}

function popularity(product: Product) {
  if (product.salesRank !== undefined) return 2 - product.salesRank / 100;
  return product.tags?.includes('new') ? 1 : 0;
}

/** Best match first; featured products, then new arrivals, break ties. */
export function sortByRelevance(list: Product[], query = '') {
  const scores = query.trim() ? searchCatalog(query).scores : undefined;
  const score = (product: Product) => (scores?.get(product.id) ?? 0) * 10 + popularity(product);
  return [...list].sort((a, b) => score(b) - score(a));
}

export function findCategories(query: string) {
  const words = tokenize(query);
  if (words.length === 0) return [];
  return categories.filter((category) => {
    const names = tokenize(category.name);
    return words.every((word) => names.some((name) => name.startsWith(word)));
  });
}
