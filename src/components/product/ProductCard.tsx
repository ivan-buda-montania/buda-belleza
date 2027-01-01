import { Link } from 'react-router-dom';
import { getBrandById } from '../../data/brands';
import { cn } from '../../lib/cn';
import { productPath } from '../../lib/links';
import type { Product } from '../../types/product';
import { Badge } from '../ui/Badge';
import { AddToListControl } from './AddToListControl';
import { ProductPrice } from './ProductPrice';
import { ProductThumb } from './ProductThumb';

interface ProductCardProps {
  product: Product;
  /** For cards on the first screen: their photo should not wait. */
  eager?: boolean;
  className?: string;
}

export function ProductCard({ product, eager, className }: ProductCardProps) {
  const brand = getBrandById(product.brandId);

  return (
    <article
      className={cn(
        'bg-surface rounded-card ring-ink-900/[0.06] relative flex h-full flex-col overflow-hidden shadow-[var(--shadow-e1)] ring-1',
        className,
      )}
    >
      {/* The name's link covers all of this: the photo and every line of text. */}
      <div className="relative">
        <ProductThumb
          product={product}
          eager={eager}
          sizes="(min-width: 640px) 240px, 160px"
          className="aspect-[3/2] w-full p-3 sm:aspect-[4/3]"
          iconClassName="h-9 w-9"
        />
        <div className="flex flex-col gap-1 px-2.5 pt-2.5 sm:px-4 sm:pt-4">
          <p className="eyebrow text-ink-500 flex flex-wrap items-center gap-x-2 gap-y-1 empty:hidden">
            {brand?.name}
            {product.tags?.includes('new') && <Badge tone="gold">Nuevo</Badge>}
          </p>
          <h3 className="text-ink-900 line-clamp-3 text-sm leading-snug font-semibold wrap-anywhere">
            <Link
              to={productPath(product)}
              className="hover:text-brand-700 after:absolute after:inset-0"
            >
              {product.title}
            </Link>
          </h3>
          <p className="text-ink-500 text-xs wrap-anywhere tabular-nums">Clave {product.sku}</p>
          <ProductPrice product={product} />
        </div>
      </div>
      <div className="mt-auto p-2.5 sm:px-4 sm:pb-4">
        <AddToListControl product={product} />
      </div>
    </article>
  );
}
