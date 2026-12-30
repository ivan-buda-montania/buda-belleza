import { useState } from 'react';
import { ProductGrid } from '../components/product/ProductGrid';
import { ButtonLink } from '../components/ui/Button';
import { getFeatured, getNewArrivals } from '../data/products';
import {
  QUICK_FILTER_PANEL_ID,
  QuickFilterButtons,
  quickFilterTabId,
  type QuickFilter,
} from './QuickFilterButtons';

const VISIBLE = 8;

const collections = { bestseller: getFeatured(), new: getNewArrivals() };
const moreHref: Record<QuickFilter, string> = {
  bestseller: '/catalogo?orden=mas-vendidos',
  new: '/catalogo?tag=new&orden=novedades',
};

export function FeaturedProducts() {
  const [active, setActive] = useState<QuickFilter>('bestseller');

  return (
    <section aria-labelledby="destacados-title" className="shell pt-6 sm:pt-12">
      <h2 id="destacados-title" className="sr-only">
        Productos destacados
      </h2>
      <QuickFilterButtons active={active} onChange={setActive} />
      <div
        id={QUICK_FILTER_PANEL_ID}
        role="tabpanel"
        aria-labelledby={quickFilterTabId(active)}
        className="mt-4 sm:mt-6"
      >
        <ProductGrid
          products={collections[active].slice(0, VISIBLE)}
          eager={2}
          emptyMessage="Pronto habrá productos nuevos aquí."
        />
      </div>
      <div className="mt-6 flex justify-center">
        <ButtonLink to={moreHref[active]} variant="outline" size="lg">
          {active === 'bestseller' ? 'Ver todo el catálogo' : 'Ver todos los nuevos'}
        </ButtonLink>
      </div>
    </section>
  );
}
