import type { Category } from '../types/category';
import { categoryDefinitions } from './category-definitions';
import { getProductsByCategory } from './products';

/** Only categories with published products, counted from the catalog. */
export const categories: Category[] = categoryDefinitions
  .map((category) => ({ ...category, productCount: getProductsByCategory(category.slug).length }))
  .filter((category) => category.productCount > 0);

export function getCategoryBySlug(slug: string) {
  return categories.find((category) => category.slug === slug);
}
