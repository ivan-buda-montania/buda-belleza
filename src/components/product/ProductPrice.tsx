import { showsPrices } from '../../data/products';
import { cn } from '../../lib/cn';
import { formatPrice } from '../../lib/format';
import { WHOLESALE_MIN } from '../../lib/wholesale';
import type { Product } from '../../types/product';

/** Nothing at all until the store has prices, so cards don't all repeat the same notice. */
export function ProductPrice({ product, className }: { product: Product; className?: string }) {
  if (!showsPrices) return null;
  return (
    <>
      {product.price === undefined ? (
        <p className="text-ink-600 text-xs">Precio por WhatsApp</p>
      ) : (
        <p className={cn('text-ink-900 font-semibold tabular-nums', className)}>
          {formatPrice(product.price)}
        </p>
      )}
      {product.wholesalePrice !== undefined && (
        <p className="text-ink-700 text-xs tabular-nums">
          Mayoreo{' '}
          <span className="text-brand-700 font-semibold">
            {formatPrice(product.wholesalePrice)}
          </span>{' '}
          c/u desde {WHOLESALE_MIN} piezas
        </p>
      )}
    </>
  );
}
