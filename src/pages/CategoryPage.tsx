import { ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CategoryFilters } from '../components/catalog/CategoryFilters';
import { CategoryLinkCard } from '../components/catalog/CategoryLinkCard';
import { PagedProductGrid } from '../components/catalog/PagedProductGrid';
import { SortSelect } from '../components/catalog/SortSelect';
import { WhatsAppIcon } from '../components/icons/SocialIcons';
import { Button, ButtonAnchor, ButtonLink } from '../components/ui/Button';
import { brands } from '../data/brands';
import { categories, getCategoryBySlug } from '../data/categories';
import { getProductsByCategory } from '../data/products';
import { FACETS, filterByFacets, offeredFacets, type Selection } from '../lib/facets';
import { formatProductCount } from '../lib/format';
import { isSortKey, sortProducts, type SortKey } from '../lib/sort';
import { buildWhatsappHref, categoryWhatsappMessage } from '../lib/whatsapp';

/** With fewer products than this, looking is faster than filtering. */
const WORTH_FILTERING = 12;

function CategoryList({ exclude }: { exclude?: string }) {
  return (
    <ul className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {categories
        .filter((category) => category.slug !== exclude)
        .map((category) => (
          <li key={category.slug}>
            <CategoryLinkCard category={category} />
          </li>
        ))}
    </ul>
  );
}

function CategoryNotFound() {
  return (
    <section aria-labelledby="categoria-404-title" className="shell py-12">
      <h1
        id="categoria-404-title"
        className="font-display text-display-lg text-ink-900 font-medium"
      >
        Esa categoría no está en el catálogo
      </h1>
      <p className="text-ink-600 mt-3">Estas son las que tenemos publicadas:</p>
      <CategoryList />
      <ButtonLink to="/catalogo" variant="outline" className="mt-8">
        Ver el catálogo completo
      </ButtonLink>
    </section>
  );
}

export function CategoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const category = slug ? getCategoryBySlug(slug) : undefined;
  const [params, setParams] = useSearchParams();
  const sortParam = params.get('orden');
  const sort: SortKey = isSortKey(sortParam) ? sortParam : 'relevancia';
  const choices = params.toString();

  const { sorted, facets, selection } = useMemo(() => {
    const all = category ? getProductsByCategory(category.slug) : [];
    const chosen = new URLSearchParams(choices);
    const selection: Selection = {};
    for (const { key, read } of FACETS) {
      // An address with a value nobody has is read as if it were not there.
      const value = chosen.get(key);
      if (value && all.some((product) => read(product).includes(value))) selection[key] = value;
    }
    return {
      selection,
      facets: all.length > WORTH_FILTERING ? offeredFacets(all, selection, brands) : [],
      sorted: sortProducts(filterByFacets(all, selection), sort),
    };
  }, [category, choices, sort]);

  // Filters live in the address: they survive going back from a product and can be shared.
  const choose = (key: string, value?: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const clear = () => setParams(sort === 'relevancia' ? {} : { orden: sort }, { replace: true });
  const isFiltered = Object.keys(selection).length > 0;

  if (!category) return <CategoryNotFound />;

  return (
    <div className="shell flex flex-col gap-12 pt-4 pb-10 sm:pt-8">
      <section aria-labelledby="categoria-title">
        <nav aria-label="Ruta de navegación">
          <ol className="text-ink-500 flex items-center gap-1.5 text-xs font-medium">
            <li>
              <Link to="/catalogo" className="hover:text-ink-900 inline-block py-1.5">
                Catálogo
              </Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight className="h-3.5 w-3.5" />
            </li>
            <li aria-current="page" className="text-ink-900">
              {category.name}
            </li>
          </ol>
        </nav>

        <div className="mt-1 mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h1
              id="categoria-title"
              className="font-display text-display-lg text-ink-900 font-medium"
            >
              {category.name}
            </h1>
            <p className="text-ink-600 mt-1 text-sm">
              {category.tagline} · {formatProductCount(category.productCount)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {category.slug === 'tintes' && (
              <ButtonLink to="/tonos" variant="ink">
                Elegir por tono
              </ButtonLink>
            )}
            <SortSelect
              value={sort}
              onChange={(value) => choose('orden', value === 'relevancia' ? undefined : value)}
            />
          </div>
        </div>

        {facets.length > 0 && (
          <CategoryFilters facets={facets} selection={selection} onChoose={choose} />
        )}
        {/* Always present, so screen readers announce the change. */}
        <div className={isFiltered ? 'mb-3 flex items-center justify-between gap-3' : undefined}>
          <p aria-live="polite" className="text-ink-600 text-sm tabular-nums">
            {isFiltered && formatProductCount(sorted.length)}
          </p>
          {isFiltered && (
            <Button variant="ghost" onClick={clear} className="-mr-2">
              Quitar filtros
            </Button>
          )}
        </div>

        <PagedProductGrid
          products={sorted}
          resetKey={`${category.slug}?${choices}`}
          columns={4}
          emptyMessage="No hay productos con esa combinación."
          emptyAction={
            <Button variant="outline" onClick={clear}>
              Quitar filtros
            </Button>
          }
        />
      </section>

      <section
        aria-labelledby="ayuda-title"
        className="bg-brand-50 rounded-panel flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8"
      >
        <div>
          <h2 id="ayuda-title" className="text-ink-900 font-semibold">
            ¿No encuentras lo que buscas?
          </h2>
          <p className="text-ink-600 mt-1 text-sm">Pregúntanos y te ayudamos a encontrarlo.</p>
        </div>
        <ButtonAnchor
          href={buildWhatsappHref(categoryWhatsappMessage(category.name))}
          target="_blank"
          rel="noopener noreferrer"
          variant="outline"
        >
          <WhatsAppIcon className="h-4 w-4" aria-hidden="true" />
          Preguntar por WhatsApp
        </ButtonAnchor>
      </section>

      <section aria-labelledby="otras-title">
        <h2 id="otras-title" className="font-display text-display-md text-ink-900 font-medium">
          Otras categorías
        </h2>
        <CategoryList exclude={category.slug} />
      </section>
    </div>
  );
}
