import { ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Breadcrumbs } from '../components/layout/Breadcrumbs';
import { AddToListControl } from '../components/product/AddToListControl';
import { useQuote } from '../context/quote-store';
import { brands } from '../data/brands';
import { getProductsByCategory } from '../data/products';
import { fromCatalog } from '../data/source';
import { cn } from '../lib/cn';
import { productPath } from '../lib/links';
import { describeLevels, groupShades, parseShade, type ShadeGroup } from '../lib/shades';
import type { Product } from '../types/product';
import { NotFoundPage } from './NotFoundPage';

interface DyeLine {
  id: string;
  name: string;
  shades: Product[];
}

let lines: DyeLine[] = [];
fromCatalog(() => {
  const dyes = getProductsByCategory('tintes').filter((product) => parseShade(product));
  lines = brands
    .map(({ id, name }) => ({ id, name, shades: dyes.filter(({ brandId }) => brandId === id) }))
    .filter(({ shades }) => shades.length > 0);
});

function ShadeButton({
  shade: { product, label, level },
  onAdd,
}: {
  shade: ShadeGroup['shades'][number];
  onAdd: () => void;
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
      onClick={() => {
        if (quantity > 0) quote.setQuantity(product.id, quantity + 1);
        else quote.add(product);
        onAdd();
      }}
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

/** The dye lines, each with its own page. */
function LineList() {
  return (
    <div className="shell pt-6 pb-10 sm:pt-12">
      <h1 className="font-display text-display-lg text-ink-900 font-medium">Elige tu tono</h1>
      <p className="text-ink-600 mt-2">¿De qué marca es tu tinte?</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-3 sm:gap-5">
        {lines.map(({ id, name, shades }) => (
          <li key={id}>
            <Link
              to={`/tonos/${id}`}
              className="bg-surface rounded-panel ring-ink-900/[0.06] hover:ring-brand-300 flex min-h-20 items-center justify-between gap-4 p-5 shadow-[var(--shadow-e1)] ring-1"
            >
              <span>
                <span className="text-ink-900 block text-lg font-semibold">{name}</span>
                <span className="text-ink-600 text-sm">
                  {shades.length} tonos, {describeLevels(shades)}
                </span>
              </span>
              <ArrowRight aria-hidden="true" className="text-ink-500 h-5 w-5 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Line({ line }: { line: DyeLine }) {
  const groups = useMemo(() => groupShades(line.shades), [line]);
  const [last, setLast] = useState<Product>();

  return (
    <div className="shell pt-4 pb-10 sm:pt-8">
      <Breadcrumbs />
      <h1 className="font-display text-display-lg text-ink-900 font-medium">Tintes {line.name}</h1>
      <p className="text-ink-600 mt-1 max-w-2xl text-sm">
        {line.shades.length} tonos, {describeLevels(line.shades)}. El primer número es el nivel:
        mientras más alto, más claro. Cada toque añade una pieza a tu lista.
      </p>

      <nav aria-label="Marca" className="mt-4 flex flex-wrap gap-2">
        {lines.map(({ id, name }) => (
          <Link
            key={id}
            to={`/tonos/${id}`}
            aria-current={id === line.id ? 'page' : undefined}
            className={cn(
              'flex h-11 items-center rounded-full border px-5 text-sm font-semibold',
              id === line.id
                ? 'border-ink-900 bg-ink-900 text-white'
                : 'border-line-strong bg-surface text-ink-700 hover:border-ink-900',
            )}
          >
            {name}
          </Link>
        ))}
      </nav>

      <div className="mt-6 flex flex-col gap-6">
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h2 className="text-ink-900 text-sm font-semibold">{group.title}</h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {group.shades.map((shade) => (
                <li key={shade.product.id}>
                  <ShadeButton shade={shade} onAdd={() => setLast(shade.product)} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {/* Its own strip, so correcting a quantity never moves the shades under the finger. */}
      {last && (
        <section
          aria-label="Último tono"
          className="border-line bg-surface rounded-card sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 mt-6 flex items-center gap-3 border p-2 pl-4 shadow-[var(--shadow-e4)] lg:bottom-4 lg:max-w-md"
        >
          <Link
            to={productPath(last)}
            className="text-ink-900 flex min-h-11 min-w-0 flex-1 items-center text-sm font-semibold"
          >
            <span className="line-clamp-2">{last.title}</span>
          </Link>
          <div className="w-36 shrink-0">
            <AddToListControl product={last} />
          </div>
        </section>
      )}
    </div>
  );
}

/** For salons: a whole colour order in a few taps. */
export function ShadesPage() {
  const { brandId } = useParams<{ brandId: string }>();
  const [params] = useSearchParams();
  // The address these pages had before each line got its own.
  const former = lines.find(({ id }) => id === params.get('marca'));
  if (!brandId) return former ? <Navigate to={`/tonos/${former.id}`} replace /> : <LineList />;

  const line = lines.find(({ id }) => id === brandId);
  // Keyed: the strip belongs to the line on screen.
  return line ? <Line key={line.id} line={line} /> : <NotFoundPage />;
}
