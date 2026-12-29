import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ListTotal } from '../components/quote/ListTotal';
import { ProductThumb } from '../components/product/ProductThumb';
import { Button, ButtonLink } from '../components/ui/Button';
import { useQuote } from '../context/quote-store';
import { resolveLines } from '../data/products';
import { formatInteger, formatProductCount } from '../lib/format';
import { productPath } from '../lib/links';
import { parseListLink } from '../lib/list-link';

/** A list someone shared. Nothing is added until the visitor asks for it. */
export function SharedListPage() {
  const [params] = useSearchParams();
  const { addLines, open } = useQuote();
  const encoded = params.get('p');
  const requested = useMemo(() => parseListLink(encoded), [encoded]);
  const lines = useMemo(() => resolveLines(requested), [requested]);
  const missing = requested.length - lines.length;

  useEffect(() => {
    document.title = 'Lista compartida — Buda Belleza';
  }, []);

  return (
    <div className="shell max-w-2xl pt-4 pb-10 sm:pt-8">
      <h1 className="font-display text-display-lg text-ink-900 font-medium">Lista compartida</h1>
      {lines.length === 0 ? (
        <>
          <p className="text-ink-600 mt-3">Este enlace no tiene productos de la tienda.</p>
          <ButtonLink to="/catalogo" className="mt-6">
            Ver el catálogo
          </ButtonLink>
        </>
      ) : (
        <>
          <p className="text-ink-600 mt-1 text-sm">
            {formatProductCount(lines.length)}
            {missing > 0 && ` · ${formatInteger(missing)} ya no están en la tienda`}
          </p>
          <ul className="divide-line mt-4 divide-y">
            {lines.map(({ product, quantity }) => (
              <li key={product.id} className="flex items-center gap-4 py-3">
                <ProductThumb
                  product={product}
                  className="ring-ink-900/[0.06] h-14 w-14 shrink-0 rounded-xl p-1 ring-1"
                />
                <Link
                  to={productPath(product)}
                  className="text-ink-900 hover:text-brand-700 min-w-0 flex-1 text-sm font-semibold wrap-anywhere"
                >
                  {product.name}
                </Link>
                <span className="text-ink-700 shrink-0 text-sm tabular-nums">
                  {product.soldOut ? 'Agotado' : `× ${formatInteger(quantity)}`}
                </span>
              </li>
            ))}
          </ul>
          <ListTotal lines={lines} />
          <Button
            size="lg"
            className="mt-4 w-full"
            onClick={() => {
              addLines(lines);
              open();
            }}
          >
            Añadir todo a mi lista
          </Button>
        </>
      )}
    </div>
  );
}
