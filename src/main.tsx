import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { loadCatalog } from './data/source';
import './styles/theme.css';

/**
 * The app reads the catalog synchronously, so it is imported only once that is loaded.
 * vite.config.ts preloads both, which keeps this from costing extra round trips.
 * Not a top-level await: Root shares chunks with this entry and would wait for it forever.
 */
async function start() {
  await loadCatalog();
  const { Root } = await import('./Root');
  createRoot(document.getElementById('root')!).render(createElement(Root));
}

void start();
