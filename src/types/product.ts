// Explicit extension: this file is also type-checked from scripts/ under Node's resolution.
import type { CustomCategory } from './category.ts';

/** `bestseller` marks featured products; `new`, those added in the last 90 days. */
export type ProductTag = 'bestseller' | 'new';

/** One product of the published catalog. */
export interface CatalogProduct {
  /** Barcode or store code. */
  id: string;
  name: string;
  brandId?: string;
  categorySlug: string;
  tags?: ProductTag[];
  /** Date the product was added (YYYY-MM-DD). */
  firstSeen?: string;
  /** Position among featured products, from 1; only set on those. */
  salesRank?: number;
  /** Photo path, e.g. "/products/ab12cd34ef56.webp". Resolve it with `mediaUrl`. */
  image?: string;
  /** Written by staff, in one paragraph. */
  description?: string;
  /** Retail price in MXN; the store confirms it on WhatsApp. */
  price?: number;
  /** Per piece in MXN, from WHOLESALE_MIN pieces of this same product. */
  wholesalePrice?: number;
  soldOut?: boolean;
}

export interface CatalogFile {
  /** Only in catalogs built from the POS. */
  source?: { lastMovementAt: string };
  brands: { id: string; name: string }[];
  /** Only the ones staff added; the rest come with the site. */
  categories?: CustomCategory[];
  products: CatalogProduct[];
}

export interface Product extends CatalogProduct {
  /** The name written for shoppers. Orders and searches by staff use `name`, as in the till. */
  title: string;
  /** Code shown to buyers and sent in quote requests : the product id itself. */
  sku: string;
}
