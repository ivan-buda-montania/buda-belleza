import { getBrandById } from '../../data/brands';
import { cn } from '../../lib/cn';
import type { Product, ProductTag } from '../../types/product';
import { Badge, type BadgeTone } from '../ui/Badge';
import { AddToListControl } from './AddToListControl';
import { ProductThumb } from './ProductThumb';

interface ProductCardProps {
  product: Product;
  className?: string;
}

const tagStyles: Record<ProductTag, { label: string; tone: BadgeTone }> = {
  bestseller: { label: 'Más vendido', tone: 'brand' },
  new: { label: 'Nuevo', tone: 'gold' },
};

export function ProductCard({ product, className }: ProductCardProps) {
  const brand = getBrandById(product.brandId);
  const tag = product.tags?.[0];

  return (
    <article
      className={cn(
        'bg-surface rounded-card ring-ink-900/[0.06] relative flex h-full flex-col overflow-hidden shadow-[var(--shadow-e1)] ring-1',
        className,
      )}
    >
      <ProductThumb
        product={product}
        alt={product.name}
        className="aspect-[3/2] w-full p-3 sm:aspect-[4/3]"
        iconClassName="h-9 w-9"
      />

      {tag && (
        <Badge tone={tagStyles[tag].tone} className="absolute top-2.5 left-2.5">
          {tagStyles[tag].label}
        </Badge>
      )}

      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        {brand && <p className="eyebrow text-ink-500">{brand.name}</p>}
        <h3 className="text-ink-900 line-clamp-3 text-sm leading-snug font-semibold wrap-anywhere">
          {product.name}
        </h3>
        <p className="text-ink-500 text-xs wrap-anywhere tabular-nums">Clave {product.sku}</p>
        <div className="mt-auto pt-2.5">
          <AddToListControl product={product} />
        </div>
      </div>
    </article>
  );
}
