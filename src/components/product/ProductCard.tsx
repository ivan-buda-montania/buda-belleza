import { Link } from 'react-router-dom';
import { getBrandById } from '../../data/brands';
import { cn } from '../../lib/cn';
import { productPath } from '../../lib/links';
import type { Product, ProductTag } from '../../types/product';
import { Badge, type BadgeTone } from '../ui/Badge';
import { AddToListControl } from './AddToListControl';
import { ProductPrice } from './ProductPrice';
import { ProductThumb } from './ProductThumb';

interface ProductCardProps {
  product: Product;
  /** For cards on the first screen: their photo should not wait. */
  eager?: boolean;
  className?: string;
}

const tagStyles: Record<ProductTag, { label: string; tone: BadgeTone }> = {
  bestseller: { label: 'Destacado', tone: 'brand' },
  new: { label: 'Nuevo', tone: 'gold' },
};

export function ProductCard({ product, eager, className }: ProductCardProps) {
  const brand = getBrandById(product.brandId);
  const tag = product.tags?.[0];

  return (
    <article
      className={cn(
        'bg-surface rounded-card ring-ink-900/[0.06] relative flex h-full flex-col overflow-hidden shadow-[var(--shadow-e1)] ring-1',
        className,
      )}
    >
      {/* The name below is the same link, so this one is only for touch and mouse. */}
      <Link to={productPath(product)} tabIndex={-1} aria-hidden="true">
        <ProductThumb
          product={product}
          eager={eager}
          sizes="(min-width: 640px) 240px, 160px"
          className="aspect-[3/2] w-full p-3 sm:aspect-[4/3]"
          iconClassName="h-9 w-9"
        />
      </Link>

      {tag && (
        <Badge tone={tagStyles[tag].tone} className="absolute top-2.5 left-2.5">
          {tagStyles[tag].label}
        </Badge>
      )}

      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        {brand && <p className="eyebrow text-ink-500">{brand.name}</p>}
        <h3 className="text-ink-900 line-clamp-3 text-sm leading-snug font-semibold wrap-anywhere">
          <Link to={productPath(product)} className="hover:text-brand-700">
            {product.title}
          </Link>
        </h3>
        <p className="text-ink-500 text-xs wrap-anywhere tabular-nums">Clave {product.sku}</p>
        <ProductPrice product={product} />
        <div className="mt-auto pt-2.5">
          <AddToListControl product={product} />
        </div>
      </div>
    </article>
  );
}
