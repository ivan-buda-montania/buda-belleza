import type { QuoteLine } from '../context/quote-store';
import { SITE_URL } from './links';

/** Product codes never contain ":" or ",", so the link stays short and readable. */
export function listLink(lines: QuoteLine[]) {
  const items = lines.map(({ product, quantity }) => `${product.id}:${quantity}`).join(',');
  return `${SITE_URL}/lista?p=${items}`;
}

export function parseListLink(value: string | null) {
  return (value ?? '')
    .split(',')
    .filter(Boolean)
    .map((item) => {
      const [id, quantity] = item.split(':');
      return { id, quantity: Number(quantity) };
    });
}
