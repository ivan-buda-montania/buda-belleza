import type { CatalogProduct } from '../types/product.ts';

/** Pieces of the same product from which its wholesale price applies. */
export const WHOLESALE_MIN = 6;

type Prices = Pick<CatalogProduct, 'price' | 'wholesalePrice'>;

export const isWholesale = (product: Prices, quantity: number) =>
  product.wholesalePrice !== undefined && quantity >= WHOLESALE_MIN;

/** What each piece costs when buying this many; undefined if the store has not set it. */
export const unitPrice = (product: Prices, quantity: number) =>
  isWholesale(product, quantity) ? product.wholesalePrice : product.price;
