import { ShoppingCart } from 'lucide-react';
import { useQuote } from '../../context/quote-store';
import type { Product } from '../../types/product';
import { Button } from '../ui/Button';
import { AddToListControl } from './AddToListControl';

/**
 * On phones and tablets, the product's own button never leaves the screen. `sticky` rather than
 * `fixed`: at the end of the page it settles below the footer instead of covering it.
 */
export function ProductBar({ product }: { product: Product }) {
  const { itemCount, open } = useQuote();
  return (
    <section
      aria-label={`Pedir ${product.title}`}
      className="border-line bg-surface sticky bottom-0 z-40 border-t px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-e4)] lg:hidden"
    >
      <div className="mx-auto flex max-w-xl items-center gap-2">
        <p
          aria-hidden="true"
          className="text-ink-900 line-clamp-2 min-w-0 flex-1 text-xs font-semibold"
        >
          {product.title}
        </p>
        <div className="w-40 shrink-0">
          <AddToListControl product={product} />
        </div>
        {itemCount > 0 && (
          <Button
            variant="outline"
            onClick={open}
            aria-label={`Ver mi lista (${itemCount})`}
            className="shrink-0 px-3!"
          >
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            {itemCount}
          </Button>
        )}
      </div>
    </section>
  );
}
