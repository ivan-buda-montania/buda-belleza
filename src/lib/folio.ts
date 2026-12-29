/** Order numbers, shared by the site and the backend. No imports, so both can load it. */

/** Without 0, O, 1 and I, which get mixed up when read aloud. */
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const FOLIO_PATTERN = /^BB-(\d{6})-[2-9A-HJ-NP-Z]{5}$/;

/** YYYY-MM-DD at the store, whatever the phone's or the server's time zone. */
export function storeDate(date: Date) {
  return date.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
}

/**
 * "BB-261229-K7Q4M": sorts by day. Made on the phone, so WhatsApp opens without waiting for
 * the server; five random letters make a repeat within a day very unlikely.
 */
export function createFolio(now = new Date()) {
  const random = crypto.getRandomValues(new Uint8Array(5));
  const code = [...random].map((byte) => LETTERS[byte % LETTERS.length]).join('');
  return `BB-${storeDate(now).replace(/-/g, '').slice(2)}-${code}`;
}
