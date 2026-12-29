import type { CatalogFile } from '../types/product';

/**
 * Where the backend lives: its CloudFront URL, or "/" when it serves this site too.
 * Unset, the site uses the catalog bundled with it and /admin is off.
 */
const configured = import.meta.env.VITE_BACKEND_URL as string | undefined;
export const backendUrl = configured?.replace(/\/$/, '');

const TIMEOUT_MS = 5000;

let catalog: CatalogFile | undefined;

async function fetchPublished(url: string): Promise<CatalogFile> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Catalog: HTTP ${response.status}`);
  const published: CatalogFile = await response.json();
  if (!published.products?.length) throw new Error('Catalog: empty');
  return published;
}

/** Must finish before any module that reads the catalog is imported (see main.tsx). */
export async function loadCatalog() {
  if (backendUrl !== undefined) {
    try {
      catalog = await fetchPublished(`${backendUrl}/catalog/catalog.json`);
      return;
    } catch (error) {
      // An older catalog beats an empty store: prices are confirmed on WhatsApp anyway.
      console.error(error);
    }
  }
  catalog = (await import('./catalog.json')).default as CatalogFile;
}

export function getCatalog() {
  if (!catalog) throw new Error('loadCatalog() must finish first');
  return catalog;
}

/** Photos added in the panel live in the backend; the bundled ones are in both places. */
export function mediaUrl(path: string) {
  return `${backendUrl ?? ''}${path}`;
}
