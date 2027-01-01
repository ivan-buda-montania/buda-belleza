import { getCategoryBySlug } from '../../data/categories';
import { mediaUrl } from '../../data/source';
import { cn } from '../../lib/cn';
import { smallPhoto } from '../../lib/photos';
import type { Product } from '../../types/product';
import { categoryIconMap } from '../icons/categoryIconMap';

interface ProductThumbProps {
  product: Product;
  className?: string;
  iconClassName?: string;
  /** Omit when the product name is already written next to the picture. */
  alt?: string;
  /** For pictures on the first screen, which should not wait. */
  eager?: boolean;
  /** For the picture a page is about. */
  fetchPriority?: 'high';
  /** Width on screen, so the browser picks the lightest file that looks sharp. */
  sizes?: string;
}

/** Product photo, or its category icon while there is no official photo. */
export function ProductThumb({
  product,
  className,
  iconClassName,
  alt = '',
  eager = false,
  fetchPriority,
  sizes = '160px',
}: ProductThumbProps) {
  if (product.image) {
    const small = smallPhoto(product.image);
    return (
      <span className={cn('block overflow-hidden bg-white', className)}>
        <img
          src={mediaUrl(product.image)}
          srcSet={small && `${mediaUrl(small)} 480w, ${mediaUrl(product.image)} 800w`}
          sizes={small && sizes}
          width={480}
          height={480}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={fetchPriority}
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
