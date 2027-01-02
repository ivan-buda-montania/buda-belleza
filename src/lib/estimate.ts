import type { QuoteLine } from '../context/quote-store';
import { unitPrice } from './wholesale';

/** Null when the price is unknown or the product is sold out: neither can be added up. */
export function lineTotal({ product, quantity }: QuoteLine) {
  const price = unitPrice(product, quantity);
  if (price === undefined || product.soldOut) return null;
  return Math.round(price * 100 * quantity) / 100;
}

export interface Estimate {
  total: number;
  /** Lines the total leaves out. */
  excluded: number;
}

/** Null while nothing on the list has a price. */
export function estimateTotal(lines: QuoteLine[]): Estimate | null {
  const totals = lines.map(lineTotal).filter((total) => total !== null);
  if (totals.length === 0) return null;
  const cents = totals.reduce((sum, total) => sum + Math.round(total * 100), 0);
  return { total: cents / 100, excluded: lines.length - totals.length };
}

export function excludedNote(excluded: number) {
  return `No incluye ${excluded} ${excluded === 1 ? 'producto sin precio o agotado' : 'productos sin precio o agotados'}`;
}
