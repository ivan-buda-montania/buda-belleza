import { Link } from 'react-router-dom';
import { formatProductCount } from '../../lib/format';
import type { Category } from '../../types/category';
import { SmartImage } from '../ui/SmartImage';

export function CategoryLinkCard({ category }: { category: Category }) {
  return (
    <Link
      to={`/categoria/${category.slug}`}
      className="group bg-surface rounded-card ring-ink-900/[0.06] hover:ring-brand-300 flex h-full items-center gap-2.5 p-2 shadow-[var(--shadow-e1)] ring-1 transition-shadow duration-250 sm:gap-3 sm:p-3"
    >
      <SmartImage
        id={category.imageId}
        alt=""
        width={128}
        height={128}
        sizes="56px"
        wrapperClassName="h-10 w-10 shrink-0 rounded-xl sm:h-14 sm:w-14"
      />
      <span className="min-w-0 flex-1">
        <span className="text-ink-900 group-hover:text-brand-700 block text-sm leading-tight font-semibold transition-colors">
          {category.name}
        </span>
        <span className="text-ink-500 mt-0.5 hidden text-xs tabular-nums sm:block">
          {formatProductCount(category.productCount)}
        </span>
      </span>
    </Link>
  );
}
