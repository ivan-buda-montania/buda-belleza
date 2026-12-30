import type { Product } from '../types/product';
import { sortByRelevance } from './catalog-search';

export type SortKey = 'relevancia' | 'mas-vendidos' | 'novedades' | 'nombre';

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'relevancia', label: 'Relevancia' },
  { value: 'mas-vendidos', label: 'Destacados' },
  { value: 'novedades', label: 'Novedades' },
  { value: 'nombre', label: 'Nombre A-Z' },
];

export function isSortKey(value: string | null): value is SortKey {
  return SORT_OPTIONS.some((option) => option.value === value);
}

export function sortProducts(list: Product[], sort: SortKey, query = '') {
  switch (sort) {
    case 'mas-vendidos':
      // Unranked products keep their relative order after the ranked ones.
      return [...list].sort(
        (a, b) =>
          (a.salesRank ?? Number.MAX_SAFE_INTEGER) - (b.salesRank ?? Number.MAX_SAFE_INTEGER),
      );
    case 'novedades':
      return [...list].sort((a, b) => (b.firstSeen ?? '').localeCompare(a.firstSeen ?? ''));
    case 'nombre':
      return [...list].sort((a, b) => a.title.localeCompare(b.title, 'es-MX', { numeric: true }));
    default:
      return sortByRelevance(list, query);
  }
}
