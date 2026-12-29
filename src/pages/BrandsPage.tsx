import { ArrowRight } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BrandWordmark } from '../components/ui/BrandWordmark';
import { brands } from '../data/brands';
import { formatProductCount } from '../lib/format';

export function BrandsPage() {
  useEffect(() => {
    document.title = 'Marcas — Buda Belleza';
  }, []);

  return (
    <section aria-labelledby="marcas-title" className="shell pt-6 pb-10 sm:pt-12">
      <h1 id="marcas-title" className="font-display text-display-lg text-ink-900 font-medium">
        Nuestras marcas
      </h1>
      <p className="text-ink-600 mt-2">Elige una para ver todos sus productos.</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {brands.map((brand) => (
          <li key={brand.id}>
            <Link
              to={`/catalogo?marca=${brand.id}`}
              className="group bg-surface rounded-panel ring-ink-900/[0.06] hover:ring-brand-300 flex items-center justify-between gap-4 p-6 shadow-[var(--shadow-e1)] ring-1 transition-shadow duration-250 sm:p-8"
            >
              <span>
                <BrandWordmark brand={brand} className="text-ink-900 block" />
                <span className="text-ink-500 mt-2 block text-sm tabular-nums">
                  {formatProductCount(brand.productCount)}
                </span>
              </span>
              <ArrowRight
                aria-hidden="true"
                className="text-ink-500 group-hover:text-brand-600 h-5 w-5 shrink-0 transition-colors"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
