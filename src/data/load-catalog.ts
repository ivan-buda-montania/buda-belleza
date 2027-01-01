import type { CatalogFile } from '../types/product';
import { backendUrl, setCatalog } from './source';

const TIMEOUT_MS = 5000;

async function fetchPublished(url: string): Promise<CatalogFile> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Catalog: HTTP ${response.status}`);
  const published: CatalogFile = await response.json();
  if (!published.products?.length) throw new Error('Catalog: empty');
  return published;
}

export async function loadCatalog() {
  // The server wrote the page with this one: reading another would not match what is on screen.
  const written = document.getElementById('catalog')?.textContent;
  if (written) return setCatalog(JSON.parse(written));
  if (backendUrl !== undefined) {
    try {
      return setCatalog(await fetchPublished(`${backendUrl}/catalog/catalog.json`));
    } catch (error) {
      // An older catalog beats an empty store: prices are confirmed on WhatsApp anyway.
      console.error(error);
    }
  }
  setCatalog((await import('./catalog.json')).default as CatalogFile);
}
