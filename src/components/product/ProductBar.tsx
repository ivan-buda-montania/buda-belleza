import { ShoppingCart } from 'lucide-react';
import { useQuote } from '../../context/quote-store';
import type { Product } from '../../types/product';
import { BottomBar } from '../ui/BottomBar';
import { Button } from '../ui/Button';
import { AddToListControl } from './AddToListControl';

/** On phones and tablets, the product's own button never leaves the screen. */
export function ProductBar({ product }: { product: Product }) {
  const { itemCount, open } = useQuote();
  return (
    <BottomBar label={`Pedir ${product.title}`}>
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
    </BottomBar>
  );
}
