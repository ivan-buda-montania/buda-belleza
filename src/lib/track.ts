import type { ShopperEvent } from '../../backend/src/orders';
import type { OrderDetails, QuoteLine } from '../context/quote-store';
import { backendUrl } from '../data/source';

/** Only the site with a server saves orders; elsewhere WhatsApp works the same, without folio. */
export const savesOrders = backendUrl !== undefined;

/** Never delays or breaks what the shopper is doing. Sent as text to skip the CORS preflight. */
function send(path: string, body: object) {
  if (!savesOrders) return;
  void fetch(`${backendUrl}/api/${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    // Survives the jump to WhatsApp.
    keepalive: true,
  }).catch(() => {});
}

export function saveOrder(folio: string, lines: QuoteLine[], details: OrderDetails) {
  send('orders', {
    folio,
    lines: lines.map(({ product, quantity }) => ({ id: product.id, quantity })),
    ...details,
  });
}

/** Anonymous: no visitor id, cookie or address travels with it. */
export const track = (event: ShopperEvent) => send('events', event);

const searched = new Set<string>();

/** Once per visit and term, so going back to the results doesn't count again. */
export function trackSearch(term: string, found: boolean) {
  const key = term.trim().toLowerCase();
  if (!key || searched.has(key)) return;
  searched.add(key);
  track({ type: 'search', term: key, found });
}
