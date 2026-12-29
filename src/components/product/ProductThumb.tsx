import { getCategoryBySlug } from '../../data/categories';
import { mediaUrl } from '../../data/source';
import { cn } from '../../lib/cn';
import type { Product } from '../../types/product';
import { categoryIconMap } from '../icons/categoryIconMap';

interface ProductThumbProps {
  product: Product;
  className?: string;
  iconClassName?: string;
  /** Omit when the product name is already written next to the picture. */
  alt?: string;
  /** For the picture a page is about, which should not wait. */
  eager?: boolean;
}

/** Product photo, or its category icon while there is no official photo. */
export function ProductThumb({
  product,
  className,
  iconClassName,
  alt = '',
  eager = false,
}: ProductThumbProps) {
  if (product.image) {
    return (
      <span className={cn('block overflow-hidden bg-white', className)}>
        <img
          src={mediaUrl(product.image)}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  const category = getCategoryBySlug(product.categorySlug);
  const Icon = category && categoryIconMap[category.icon as keyof typeof categoryIconMap];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'from-brand-50 to-gold-50 text-brand-600 grid place-items-center bg-gradient-to-br',
        className,
      )}
    >
      {Icon && <Icon className={cn('h-6 w-6', iconClassName)} />}
    </span>
  );
}
