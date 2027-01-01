import type { CatalogFile } from '../types/product';

/**
 * Where the backend lives: its CloudFront URL, or "/" when it serves this site too.
 * Unset, the site uses the catalog bundled with it and /admin is off.
 */
const configured = import.meta.env.VITE_BACKEND_URL as string | undefined;
export const backendUrl = configured?.replace(/\/$/, '');

let catalog: CatalogFile | undefined;
const derived: ((catalog: CatalogFile) => void)[] = [];

/** Must run before the first render. The server calls it again when staff publish changes. */
export function setCatalog(next: CatalogFile) {
  if (next === catalog) return;
  catalog = next;
  for (const update of derived) update(next);
}

/** Computes something from the catalog, and again if it changes, in the order modules load. */
export function fromCatalog(update: (catalog: CatalogFile) => void) {
  derived.push(update);
  if (catalog) update(catalog);
}

export function getCatalog() {
  if (!catalog) throw new Error('setCatalog() must run first');
  return catalog;
}

/** Photos added in the panel live in the backend; the bundled ones are in both places. */
export function mediaUrl(path: string) {
  return `${backendUrl ?? ''}${path}`;
}
