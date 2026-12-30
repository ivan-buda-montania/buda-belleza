import { House, LayoutGrid, Palette, ShoppingCart, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuote } from '../../context/quote-store';
import { categories } from '../../data/categories';
import { cn } from '../../lib/cn';
import { formatProductCount } from '../../lib/format';
import { categoryIconMap } from '../icons/categoryIconMap';

const itemClass =
  'relative flex h-14 w-full cursor-pointer flex-col items-center justify-center gap-1 text-xs font-medium transition-colors';

function Content({
  icon: Icon,
  label,
  count = 0,
}: {
  icon: LucideIcon;
  label: string;
  count?: number;
}) {
  return (
    <>
      <span className="relative">
        <Icon className="h-5 w-5" aria-hidden="true" />
        {count > 0 && (
          <span className="bg-brand-600 absolute -top-2 left-3 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[0.6875rem] leading-none font-bold text-white tabular-nums">
            {count}
          </span>
        )}
      </span>
      {label}
    </>
  );
}

function CategorySheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Native modal: the browser handles focus, Escape and the inert background. Closing it, rather
  // than removing it, is what returns the focus to the button that opened it.
  const close = () => ref.current?.close();

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      // The dialog has no padding of its own, so only a tap on the backdrop lands on it.
      onClick={(event) => event.target === ref.current && close()}
      className="bg-surface backdrop:bg-ink-950/50 m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl shadow-[var(--shadow-e4)]"
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mb-2 flex items-center justify-between gap-4">
          <h2 id={titleId} className="font-display text-display-sm text-ink-900 font-medium">
            Categorías
          </h2>
          <button
            type="button"
            onClick={close}
            className="text-ink-700 -mr-2 h-11 cursor-pointer px-2 text-sm font-semibold"
          >
            Cerrar
          </button>
        </div>
        <ul>
          {categories.map((category) => {
            const Icon = categoryIconMap[category.icon as keyof typeof categoryIconMap];
            return (
              <li key={category.slug}>
                <Link
                  to={`/categoria/${category.slug}`}
                  onClick={close}
                  className="border-line text-ink-900 flex min-h-13 items-center gap-3 border-b text-[0.9375rem] font-medium"
                >
                  <span className="bg-brand-50 text-brand-600 grid h-9 w-9 shrink-0 place-items-center rounded-xl">
                    {Icon && <Icon className="h-4.5 w-4.5" aria-hidden="true" />}
                  </span>
                  <span className="flex-1">{category.name}</span>
                  <span className="text-ink-500 text-xs font-normal tabular-nums">
                    {formatProductCount(category.productCount)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="text-brand-700 mt-2 grid grid-cols-2 gap-x-4 text-sm font-semibold">
          {[
            ['/catalogo', 'Todo el catálogo'],
            ['/marcas', 'Marcas'],
            ['/mayoristas', 'Precio de mayoreo'],
            ['/contacto', 'Contacto y sucursal'],
          ].map(([to, label]) => (
            <Link key={to} to={to} onClick={close} className="flex min-h-11 items-center">
              {label}
            </Link>
          ))}
        </div>
      </div>
    </dialog>
  );
}

/** The main ways around the store, within reach of the thumb on phones and tablets. */
export function BottomNav() {
  const { pathname } = useLocation();
  const { itemCount, open } = useQuote();
  const [showsCategories, setShowsCategories] = useState(false);
  const inCategories = /^\/(categoria|catalogo)\b/.test(pathname);
  const tone = (active: boolean) => (active ? 'text-brand-700' : 'text-ink-700');

  return (
    <>
      <nav
        aria-label="Accesos rápidos"
        className="border-line bg-surface sticky bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-e4)] lg:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-4">
          <li>
            <Link
              to="/"
              aria-current={pathname === '/' ? 'page' : undefined}
              className={cn(itemClass, tone(pathname === '/'))}
            >
              <Content icon={House} label="Inicio" />
            </Link>
          </li>
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setShowsCategories(true)}
              className={cn(itemClass, tone(inCategories))}
            >
              <Content icon={LayoutGrid} label="Categorías" />
            </button>
          </li>
          <li>
            <Link
              to="/tonos"
              aria-current={pathname === '/tonos' ? 'page' : undefined}
              className={cn(itemClass, tone(pathname.startsWith('/tonos')))}
            >
              <Content icon={Palette} label="Tonos" />
            </Link>
          </li>
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={itemCount > 0 ? `Mi lista (${itemCount})` : 'Mi lista'}
              onClick={open}
              className={cn(itemClass, tone(itemCount > 0), itemCount > 0 && 'bg-brand-50')}
            >
              <Content icon={ShoppingCart} label="Mi lista" count={itemCount} />
            </button>
          </li>
        </ul>
      </nav>
      {showsCategories && <CategorySheet onClose={() => setShowsCategories(false)} />}
    </>
  );
}
