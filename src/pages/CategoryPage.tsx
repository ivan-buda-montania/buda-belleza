import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { CategoryLinkCard } from '../components/catalog/CategoryLinkCard';
import { FilteredGrid } from '../components/catalog/FilteredGrid';
import { WhatsAppIcon } from '../components/icons/SocialIcons';
import { Breadcrumbs } from '../components/layout/Breadcrumbs';
import { ButtonAnchor, ButtonLink } from '../components/ui/Button';
import { categories, getCategoryBySlug } from '../data/categories';
import { publishedGuides } from '../data/guide-pages';
import { getProductsByCategory } from '../data/products';
import { buildWhatsappHref, categoryWhatsappMessage } from '../lib/whatsapp';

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
  const products = useMemo(
    () => (category ? getProductsByCategory(category.slug) : []),
    [category],
  );

  if (!category) return <CategoryNotFound />;

  const guides = publishedGuides().filter((guide) => guide.category === category.slug);

  return (
    <div className="shell flex flex-col gap-12 pt-4 pb-10 sm:pt-8">
      <section aria-labelledby="categoria-title">
        <Breadcrumbs />

        <div className="mt-1 mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h1
              id="categoria-title"
              className="font-display text-display-lg text-ink-900 font-medium"
            >
              {category.name}
            </h1>
            <p className="text-ink-600 mt-1 text-sm">{category.tagline}</p>
          </div>
          {category.slug === 'tintes' && (
            <ButtonLink to="/tonos" variant="ink">
              Elegir por tono
            </ButtonLink>
          )}
        </div>

        <FilteredGrid products={products} id={category.slug} />
      </section>

      {/* Categories added in the panel have no guide. */}
      {category.guide.length + guides.length > 0 && (
        <section aria-labelledby="guia-title" className="max-w-prose">
          <h2 id="guia-title" className="font-display text-display-md text-ink-900 font-medium">
            Cómo elegir en {category.name}
          </h2>
          {category.guide.map((paragraph) => (
            <p key={paragraph} className="text-ink-700 mt-3 leading-relaxed">
              {paragraph}
            </p>
          ))}
          <div className="mt-4 flex flex-wrap gap-2.5 empty:hidden">
            {guides.map((guide) => (
              <ButtonLink key={guide.slug} to={`/guias/${guide.slug}`} variant="outline">
                {guide.title}
              </ButtonLink>
            ))}
          </div>
        </section>
      )}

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
