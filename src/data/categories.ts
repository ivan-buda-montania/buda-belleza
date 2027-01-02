import type { Category } from '../types/category';
import { allCategories } from './category-definitions';
import { getProductsByCategory } from './products';
import { fromCatalog } from './source';

/** Only categories with published products, counted from the catalog. */
export let categories: Category[] = [];
fromCatalog((catalog) => {
  categories = allCategories(catalog.categories)
    .map((category) => ({ ...category, productCount: getProductsByCategory(category.slug).length }))
    .filter((category) => category.productCount > 0);
});

export function getCategoryBySlug(slug: string) {
  return categories.find((category) => category.slug === slug);
}
