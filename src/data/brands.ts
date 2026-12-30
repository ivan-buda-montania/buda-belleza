import type { Brand, WordmarkStyle } from '../types/brand';
import { catalogBrands, products } from './products';
import { fromCatalog } from './source';

/** Typographic treatments rotate so neighbouring wordmarks don't read as one repeated label. */
const WORDMARKS: WordmarkStyle[] = ['serif', 'spaced', 'italic', 'condensed', 'sans'];

/** The brand lines published in the catalog, with their real product counts. */
export let brands: Brand[] = [];
fromCatalog(() => {
  brands = catalogBrands
    .map((brand, index) => ({
      ...brand,
      wordmark: WORDMARKS[index % WORDMARKS.length],
      productCount: products.filter((product) => product.brandId === brand.id).length,
    }))
    // Staff can add a brand before it has products.
    .filter((brand) => brand.productCount > 0);
});

export function getBrandById(id: string | undefined) {
  return id ? brands.find((brand) => brand.id === id) : undefined;
}
