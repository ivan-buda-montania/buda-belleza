import { Suspense } from 'react';
import { Outlet, useMatch } from 'react-router-dom';
import { categories } from '../../data/categories';
import { getProductById } from '../../data/products';
import { socialLinks } from '../../data/social-links';
import { ProductBar } from '../product/ProductBar';
import { OrderBar } from '../quote/OrderBar';
import { QuoteDrawer } from '../quote/QuoteDrawer';
import { AnnouncementBar } from './AnnouncementBar';
import { Footer } from './Footer';
import { Head } from './Head';
import { Navbar } from './Navbar';
import { RouteFallback } from './RouteFallback';
import { ScrollToTop } from './ScrollToTop';
import { WhatsappTaps } from './WhatsappTaps';

export function Layout() {
  const product = getProductById(useMatch('/producto/:id/:slug?')?.params.id ?? '');

  return (
    <div className="bg-canvas flex min-h-screen flex-col">
      <a
        href="#contenido"
        className="focus:bg-brand-600 sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-100 focus:inline-flex focus:h-11 focus:items-center focus:rounded-full focus:px-5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-[var(--shadow-e3)]"
      >
        Saltar al contenido
      </a>

      <Head />
      <ScrollToTop />
      <WhatsappTaps />
      <AnnouncementBar />
      <Navbar />

      <main id="contenido" className="flex-1">
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
      </main>

      <Footer categories={categories} socialLinks={socialLinks} />
      {product && !product.soldOut ? <ProductBar product={product} /> : <OrderBar />}
      <QuoteDrawer />
    </div>
  );
}
