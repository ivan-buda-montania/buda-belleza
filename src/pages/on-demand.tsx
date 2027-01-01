import { lazy, Suspense, useState, type ComponentType } from 'react';
import type { PageName } from '../App';
import { HomePage } from './HomePage';

function onDemand(load: () => Promise<ComponentType>) {
  let loaded: ComponentType | undefined;
  const bring = async () => (loaded ??= await load());
  const Lazy = lazy(async () => ({ default: await bring() }));
  function Page() {
    // Decided once: changing it later would throw away what the page remembers.
    const [Chosen] = useState<ComponentType>(() => loaded ?? Lazy);
    return <Chosen />;
  }
  return Object.assign(Page, { load: bring });
}

// Home ships in the initial bundle; every other page loads when it is needed.
export const pages: Record<PageName, ComponentType & { load: () => Promise<unknown> }> = {
  HomePage: Object.assign(HomePage, { load: async () => {} }),
  CatalogPage: onDemand(() => import('./CatalogPage').then((m) => m.CatalogPage)),
  CategoryPage: onDemand(() => import('./CategoryPage').then((m) => m.CategoryPage)),
  ProductPage: onDemand(() => import('./ProductPage').then((m) => m.ProductPage)),
  ShadesPage: onDemand(() => import('./ShadesPage').then((m) => m.ShadesPage)),
  BrandsPage: onDemand(() => import('./BrandsPage').then((m) => m.BrandsPage)),
  BrandPage: onDemand(() => import('./BrandPage').then((m) => m.BrandPage)),
  GuidePage: onDemand(() => import('./GuidePage').then((m) => m.GuidePage)),
  SharedListPage: onDemand(() => import('./SharedListPage').then((m) => m.SharedListPage)),
  PayPage: onDemand(() => import('./PayPage').then((m) => m.PayPage)),
  ClientsPage: onDemand(() => import('./ClientsPage').then((m) => m.ClientsPage)),
  ContactPage: onDemand(() => import('./ContactPage').then((m) => m.ContactPage)),
  LegalPage: onDemand(() => import('./LegalPage').then((m) => m.LegalPage)),
  NotFoundPage: onDemand(() => import('./NotFoundPage').then((m) => m.NotFoundPage)),
};

const Admin = lazy(() => import('../admin/AdminApp').then((m) => ({ default: m.AdminApp })));

export const AdminApp = () => (
  <Suspense fallback={null}>
    <Admin />
  </Suspense>
);
