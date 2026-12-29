/** Public addresses, shared by the site and the backend. No imports, so both can load it. */

/** Where search engines and shared links should land, whichever copy of the site is open. */
export const SITE_URL = 'https://buda.beauty';

export function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

/** Only the id identifies the product; the name is there for people and search engines. */
export function productPath(product: { id: string; name: string }) {
  return `/producto/${encodeURIComponent(product.id)}/${slugify(product.name)}`;
}
