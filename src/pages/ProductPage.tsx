import { ChevronRight } from 'lucide-react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { WhatsAppIcon } from '../components/icons/SocialIcons';
import { AddToListControl } from '../components/product/AddToListControl';
import { DeliveryInfo } from '../components/product/DeliveryInfo';
import { ProductGrid } from '../components/product/ProductGrid';
import { ProductPrice } from '../components/product/ProductPrice';
import { ProductThumb } from '../components/product/ProductThumb';
import { ButtonAnchor, ButtonLink } from '../components/ui/Button';
import { ShareButton } from '../components/ui/ShareButton';
import { getBrandById } from '../data/brands';
import { getCategoryBySlug } from '../data/categories';
import { getProductById, getProductsByCategory } from '../data/products';
import { sortByRelevance } from '../lib/catalog-search';
import { productPath, SITE_URL } from '../lib/links';
import { parseShade } from '../lib/shades';
import { buildWhatsappHref, productWhatsappMessage } from '../lib/whatsapp';
import type { Product } from '../types/product';

const RELATED = 4;

/** Same brand first, then the rest of the category. */
function getRelated(product: Product) {
  const others = sortByRelevance(
    getProductsByCategory(product.categorySlug).filter(({ id }) => id !== product.id),
  );
  const sameBrand = others.filter(({ brandId }) => brandId === product.brandId);
  return [...new Set([...sameBrand, ...others])].slice(0, RELATED);
}

export function ProductPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { pathname } = useLocation();
  const product = getProductById(id);

  if (!product) {
    return (
      <section aria-labelledby="producto-404-title" className="shell py-12">
        <h1
          id="producto-404-title"
          className="font-display text-display-lg text-ink-900 font-medium"
        >
          Este producto ya no está en la tienda
        </h1>
        <p className="text-ink-600 mt-3">Búscalo por nombre o pregúntanos por WhatsApp.</p>
        <ButtonLink to="/catalogo" className="mt-6">
          Ver el catálogo
        </ButtonLink>
      </section>
    );
  }

  // Links shared before a product was renamed still work, under one address.
  const path = productPath(product);
  if (pathname !== path) return <Navigate to={path} replace />;

  const brand = getBrandById(product.brandId);
  const category = getCategoryBySlug(product.categorySlug);

  return (
    <div className="shell flex flex-col gap-12 pt-4 pb-10 sm:pt-8">
      <article aria-labelledby="producto-title">
        <nav aria-label="Ruta de navegación">
          <ol className="text-ink-500 flex items-center gap-1.5 text-xs font-medium">
            <li>
              <Link to="/catalogo" className="hover:text-ink-900 inline-block py-1.5">
                Catálogo
              </Link>
            </li>
            {category && (
              <>
                <li aria-hidden="true">
                  <ChevronRight className="h-3.5 w-3.5" />
                </li>
                <li>
                  <Link
                    to={`/categoria/${category.slug}`}
                    className="hover:text-ink-900 inline-block py-1.5"
                  >
                    {category.name}
                  </Link>
                </li>
              </>
            )}
          </ol>
        </nav>

        <div className="mt-2 grid gap-6 md:grid-cols-2 md:gap-10">
          <ProductThumb
            product={product}
            alt={product.title}
            eager
            fetchPriority="high"
            sizes="(min-width: 768px) 480px, 80vw"
            className="rounded-panel ring-ink-900/[0.06] aspect-[4/3] w-full p-5 ring-1 md:aspect-square"
            iconClassName="h-14 w-14"
          />
          <div className="flex flex-col gap-2">
            {brand && <p className="eyebrow text-ink-500">{brand.name}</p>}
            <h1
              id="producto-title"
              className="font-display text-display-md text-ink-900 font-medium wrap-anywhere"
            >
              {product.title}
            </h1>
            <p className="text-ink-500 text-sm tabular-nums">Clave {product.sku}</p>
            <ProductPrice product={product} className="text-2xl" />
            <p className="text-ink-600 text-sm">
              {product.soldOut
                ? 'Agotado por ahora. Pregúntanos cuándo vuelve.'
                : 'Te confirmamos precio y existencias por WhatsApp.'}
            </p>
            <div className="mt-3 flex max-w-sm flex-col gap-2.5">
              {/* Smaller screens have it in ProductBar, always in view. */}
              {!product.soldOut && (
                <div className="hidden lg:block">
                  <AddToListControl product={product} />
                </div>
              )}
              <ButtonAnchor
                href={buildWhatsappHref(productWhatsappMessage(product))}
                target="_blank"
                rel="noopener noreferrer"
                variant={product.soldOut ? 'primary' : 'outline'}
              >
                <WhatsAppIcon className="h-4 w-4" aria-hidden="true" />
                Preguntar por WhatsApp
              </ButtonAnchor>
              <ShareButton label="Compartir" title={product.title} url={SITE_URL + path} />
              {parseShade(product) && (
                <ButtonLink to={`/tonos?marca=${product.brandId}`} variant="ghost">
                  Ver todos los tonos {brand?.name}
                </ButtonLink>
              )}
            </div>
            <DeliveryInfo />
          </div>
        </div>
      </article>

      <section aria-labelledby="relacionados-title">
        <h2
          id="relacionados-title"
          className="font-display text-display-md text-ink-900 mb-5 font-medium"
        >
          También te puede interesar
        </h2>
        <ProductGrid products={getRelated(product)} />
      </section>
    </div>
  );
}
