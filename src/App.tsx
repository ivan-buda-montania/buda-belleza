import { createElement, type ComponentType, type ReactNode } from 'react';
import { matchPath, Route, Routes } from 'react-router-dom';
import { Layout } from './components/layout/Layout';

const PAGES = [
  ['/', 'HomePage'],
  ['/catalogo', 'CatalogPage'],
  ['/categoria/:slug', 'CategoryPage'],
  ['/producto/:id/:slug?', 'ProductPage'],
  ['/tonos/:brandId?', 'ShadesPage'],
  ['/marcas', 'BrandsPage'],
  ['/marca/:brandId', 'BrandPage'],
  ['/guias/:slug', 'GuidePage'],
  ['/lista', 'SharedListPage'],
  ['/pagar/:token', 'PayPage'],
  ['/mayoristas', 'ClientsPage'],
  ['/contacto', 'ContactPage'],
  ['/aviso-de-privacidad', 'LegalPage'],
  ['/terminos-de-venta', 'LegalPage'],
  ['/politica-de-envios', 'LegalPage'],
  ['*', 'NotFoundPage'],
] as const;

export type PageName = (typeof PAGES)[number][1];

export const pageAt = (pathname: string): PageName =>
  PAGES.find(([path]) => matchPath(path, pathname))?.[1] ?? 'NotFoundPage';

interface AppProps {
  /** The browser brings each page when it is needed; the server has them all. */
  pages: Record<PageName, ComponentType>;
  /** Only in the browser. */
  admin?: ReactNode;
}

function App({ pages, admin }: AppProps) {
  return (
    <Routes>
      <Route path="/admin" element={admin} />
      <Route element={<Layout />}>
        {PAGES.map(([path, name]) => (
          <Route key={path} path={path} element={createElement(pages[name])} />
        ))}
      </Route>
    </Routes>
  );
}

export default App;
