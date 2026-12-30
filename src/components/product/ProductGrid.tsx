import { SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import type { Product } from '../../types/product';
import { ProductCard } from './ProductCard';

interface ProductGridProps {
  products: Product[];
  className?: string;
  /** Columns from `lg` up. Below that the grid is always 2 → 3. */
  columns?: 3 | 4;
  /** How many cards show on the first screen of a phone. */
  eager?: number;
  emptyMessage?: string;
  /** What to do next when there is nothing to show. */
  emptyAction?: ReactNode;
}

const columnStyles = {
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-4',
} as const;

export function ProductGrid({
  products,
  className,
  columns = 4,
  eager = 0,
  emptyMessage = 'No encontramos productos con estos filtros.',
  emptyAction,
}: ProductGridProps) {
  if (products.length === 0) {
    return (
      <div
        className={cn(
          'border-line-strong rounded-panel bg-surface/60 flex w-full flex-col items-center gap-4 border border-dashed px-6 py-12 text-center',
          className,
        )}
      >
        <span className="bg-ink-100 text-ink-400 grid h-14 w-14 place-items-center rounded-full">
          <SearchX className="h-6 w-6" aria-hidden="true" />
        </span>
        <p className="font-display text-display-sm text-ink-900 font-medium">{emptyMessage}</p>
        <p className="text-ink-500 max-w-md text-sm leading-relaxed">
          Prueba con menos palabras o busca por marca. También puedes preguntarnos por WhatsApp.
        </p>
        {emptyAction}
      </div>
    );
  }

  return (
    <ul
      className={cn(
        'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5',
        columnStyles[columns],
        className,
      )}
    >
      {products.map((product, index) => (
        <li key={product.id} className="min-w-0">
          <ProductCard product={product} eager={index < eager} />
        </li>
      ))}
    </ul>
  );
}
