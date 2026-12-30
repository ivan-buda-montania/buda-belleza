import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { FilteredGrid } from '../components/catalog/FilteredGrid';
import { Breadcrumbs } from '../components/layout/Breadcrumbs';
import { ButtonLink } from '../components/ui/Button';
import { getBrandById } from '../data/brands';
import { products } from '../data/products';
import { describeKinds } from '../lib/facets';
import { parseShade } from '../lib/shades';
import { NotFoundPage } from './NotFoundPage';

export function BrandPage() {
  const { brandId } = useParams<{ brandId: string }>();
  const brand = getBrandById(brandId);
  const own = useMemo(() => products.filter((product) => product.brandId === brandId), [brandId]);
  if (!brand) return <NotFoundPage />;

  const kinds = describeKinds(own);
  return (
    <section aria-labelledby="marca-title" className="shell pt-4 pb-10 sm:pt-8">
      <Breadcrumbs />
      <h1 id="marca-title" className="font-display text-display-lg text-ink-900 font-medium">
        Productos {brand.name}
      </h1>
      <p className="text-ink-600 mt-1 mb-4 max-w-2xl text-sm">
        {kinds && `En ${brand.name} encuentras ${kinds}. `}
        Arma tu lista, pídela por WhatsApp y recógela en Ciudad Madero.
      </p>
      {own.some(parseShade) && (
        <ButtonLink to={`/tonos/${brand.id}`} variant="ink" className="mb-4">
          Elegir tinte por tono
        </ButtonLink>
      )}
      <FilteredGrid products={own} id={brand.id} />
    </section>
  );
}
