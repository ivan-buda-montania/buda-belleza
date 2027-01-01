import { cn } from '../../lib/cn';
import { unsplashSrcSet, unsplashUrl } from '../../lib/images';

interface SmartImageProps {
  /** Unsplash photo id (see `lib/images`). */
  id: string;
  alt: string;
  width: number;
  height?: number;
  className?: string;
  /** Wrapper class — controls aspect ratio and rounding. */
  wrapperClassName?: string;
  sizes?: string;
  priority?: boolean;
  faces?: boolean;
}

/**
 * Image with reserved space over a tinted placeholder, so nothing moves or flashes grey while it
 * loads. It never waits for JavaScript to be visible.
 */
export function SmartImage({
  id,
  alt,
  width,
  height,
  className,
  wrapperClassName,
  sizes,
  priority = false,
  faces = false,
}: SmartImageProps) {
  return (
    <div className={cn('bg-ink-100 relative overflow-hidden', wrapperClassName)}>
      <div
        aria-hidden="true"
        className="from-ink-100 via-ink-50 to-brand-50/60 absolute inset-0 bg-gradient-to-br"
      />
      <img
        src={unsplashUrl(id, { width, height, faces })}
        srcSet={unsplashSrcSet(id, width, height, faces)}
        sizes={sizes ?? `${width}px`}
        alt={alt}
        width={width}
        height={height ?? width}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : 'auto'}
        className={cn('relative h-full w-full object-cover', className)}
      />
    </div>
  );
}
