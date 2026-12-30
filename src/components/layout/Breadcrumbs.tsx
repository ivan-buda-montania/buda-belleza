import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getCatalog } from '../../data/source';
import { describePage } from '../../lib/page-head';

/** The way back up, the same one search engines read (see lib/page-head.ts). */
export function Breadcrumbs() {
  const { pathname } = useLocation();
  const { trail = [] } = describePage(pathname, getCatalog());
  if (trail.length < 2) return null;
  return (
    <nav aria-label="Ruta de navegación">
      {/* The page itself is the title right below. */}
      <ol className="text-ink-600 flex flex-wrap items-center gap-x-1.5 text-xs font-medium">
        {trail.slice(0, -1).map(({ name, path }, index) => (
          <Fragment key={path}>
            {index > 0 && (
              <li aria-hidden="true">
                <ChevronRight className="h-3.5 w-3.5" />
              </li>
            )}
            <li>
              <Link to={path} className="hover:text-ink-900 flex min-h-11 min-w-11 items-center">
                {name}
              </Link>
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
