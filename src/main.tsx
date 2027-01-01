import { createElement, startTransition } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { loadCatalog } from './data/load-catalog';
import { replay, stopKeeping } from './lib/early';
import './styles/theme.css';

/**
 * vite.config.ts preloads Root and, unless the server wrote it in the page, the catalog.
 * Not a top-level await: Root shares chunks with this entry and would wait for it forever.
 */
async function start() {
  const root = document.getElementById('root')!;
  const [{ Root, loadPage }] = await Promise.all([import('./Root'), loadCatalog()]);
  if (!root.hasChildNodes()) {
    stopKeeping();
    createRoot(root).render(createElement(Root));
    return;
  }
  // Already written by the server: the shopper keeps reading while the app takes over.
  await loadPage(window.location.pathname);
  // In small steps, so a tap or a scroll never waits for it to finish.
  startTransition(() => {
    hydrateRoot(root, createElement(Root));
  });
  replay(stopKeeping());
}

void start();
