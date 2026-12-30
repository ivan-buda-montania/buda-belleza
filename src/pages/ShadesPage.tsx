import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuote } from '../context/quote-store';
import { brands } from '../data/brands';
import { getProductsByCategory } from '../data/products';
import { cn } from '../lib/cn';
import { groupShades, parseShade, type ShadeGroup } from '../lib/shades';

const dyes = getProductsByCategory('tintes').filter((product) => parseShade(product));
const lines = brands.filter((brand) => dyes.some((product) => product.brandId === brand.id));

function ShadeButton({
  shade: { product, label, level },
}: {
  shade: ShadeGroup['shades'][number];
}) {
  const quote = useQuote();
  const quantity = quote.lines.find((line) => line.product.id === product.id)?.quantity ?? 0;
  // Numbers as printed on the box; colours as in the product's name: "azul metálico".
  const text = level ? label : product.title.split(' ').slice(2).join(' ');
  const listed = quantity > 0 ? `, ${quantity} en tu lista` : '';

  return (
    <button
      type="button"
      disabled={product.soldOut}
      aria-label={
        product.soldOut
          ? `${product.title}, agotado`
          : `Añadir ${product.title} a mi lista${listed}`
      }
      onClick={() =>
        quantity > 0 ? quote.setQuantity(product.id, quantity + 1) : quote.add(product)
      }
      className={cn(
        'flex min-h-11 min-w-14 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-semibold tabular-nums transition-colors',
        'disabled:bg-ink-100 disabled:text-ink-600 disabled:cursor-default disabled:line-through',
        quantity > 0
          ? 'border-brand-600 bg-brand-50 text-brand-700'
          : 'border-line-strong bg-surface text-ink-900 enabled:hover:border-brand-600',
      )}
    >
      <span className="first-letter:uppercase">{text}</span>
      {quantity > 0 && (
        <span className="bg-brand-600 rounded-full px-1.5 py-0.5 text-xs text-white">
          {quantity}
        </span>
      )}
    </button>
  );
}

/** For salons: a whole colour order in a few taps. */
export function ShadesPage() {
  const [params, setParams] = useSearchParams();
  const brand = lines.find(({ id }) => id === params.get('marca')) ?? lines[0];
  const groups = useMemo(
    () => groupShades(dyes.filter((product) => product.brandId === brand?.id)),
    [brand],
  );

  return (
    <div className="shell pt-4 pb-10 sm:pt-8">
      <h1 className="font-display text-display-lg text-ink-900 font-medium">Elige tu tono</h1>
      <p className="text-ink-600 mt-1 text-sm">
        Cada toque añade una pieza. Para quitar o cambiar cantidades, abre tu lista.
      </p>

      <div role="group" aria-label="Marca" className="mt-4 flex flex-wrap gap-2">
        {lines.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === brand?.id}
            onClick={() => setParams({ marca: id }, { replace: true })}
            className={cn(
              'h-11 cursor-pointer rounded-full border px-5 text-sm font-semibold',
              id === brand?.id
                ? 'border-ink-900 bg-ink-900 text-white'
                : 'border-line-strong bg-surface text-ink-700 hover:border-ink-900',
            )}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-6">
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h2 className="text-ink-900 text-sm font-semibold">{group.title}</h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {group.shades.map((shade) => (
                <li key={shade.product.id}>
                  <ShadeButton shade={shade} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
