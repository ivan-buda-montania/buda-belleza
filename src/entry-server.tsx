/** Writes the store's pages on the server, with the same components the browser uses. */
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import App, { type PageName } from './App';
import { QuoteProvider } from './context/QuoteProvider';
import { setCatalog } from './data/source';
import { BrandPage } from './pages/BrandPage';
import { BrandsPage } from './pages/BrandsPage';
import { CatalogPage } from './pages/CatalogPage';
import { CategoryPage } from './pages/CategoryPage';
import { ClientsPage } from './pages/ClientsPage';
import { ContactPage } from './pages/ContactPage';
import { GuidePage } from './pages/GuidePage';
import { HomePage } from './pages/HomePage';
import { LegalPage } from './pages/LegalPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PayPage } from './pages/PayPage';
import { ProductPage } from './pages/ProductPage';
import { ShadesPage } from './pages/ShadesPage';
import { SharedListPage } from './pages/SharedListPage';
import type { CatalogFile } from './types/product';

const pages: Record<PageName, React.ComponentType> = {
  BrandPage,
  BrandsPage,
  CatalogPage,
  CategoryPage,
  ClientsPage,
  ContactPage,
  GuidePage,
  HomePage,
  LegalPage,
  NotFoundPage,
  PayPage,
  ProductPage,
  ShadesPage,
  SharedListPage,
};

/** `url` is a path of this site with its query. Synchronous: one page at a time. */
export function render(url: string, catalog: CatalogFile) {
  setCatalog(catalog);
  return renderToString(
    <StrictMode>
      <StaticRouter location={url}>
        <QuoteProvider>
          <App pages={pages} />
        </QuoteProvider>
      </StaticRouter>
    </StrictMode>,
  );
}
