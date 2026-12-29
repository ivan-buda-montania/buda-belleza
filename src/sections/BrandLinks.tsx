import { Link } from 'react-router-dom';
import { BrandWordmark } from '../components/ui/BrandWordmark';
import { brands } from '../data/brands';

export function BrandLinks() {
  return (
    <section aria-labelledby="marcas-title" className="shell">
      <h2 id="marcas-title" className="font-display text-display-md text-ink-900 font-medium">
        Compra por marca
      </h2>
      <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-6 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
        {brands.map((brand) => (
          <li key={brand.id}>
            <Link
              to={`/catalogo?marca=${brand.id}`}
              className="bg-surface rounded-card text-ink-800 ring-ink-900/[0.06] hover:text-brand-700 hover:ring-brand-300 grid h-16 place-items-center px-3 shadow-[var(--shadow-e1)] ring-1 transition-[box-shadow,color] duration-250"
            >
              <BrandWordmark brand={brand} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
