import { showsPrices } from '../../data/products';
import { cn } from '../../lib/cn';
import { formatPrice } from '../../lib/format';
import type { Product } from '../../types/product';

/** Nothing at all until the store has prices, so cards don't all repeat the same notice. */
export function ProductPrice({ product, className }: { product: Product; className?: string }) {
  if (product.price !== undefined) {
    return (
      <p className={cn('text-ink-900 font-semibold tabular-nums', className)}>
        {formatPrice(product.price)}
      </p>
    );
  }
  return showsPrices ? <p className="text-ink-600 text-xs">Precio por WhatsApp</p> : null;
}
