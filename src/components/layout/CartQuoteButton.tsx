import { ShoppingCart } from 'lucide-react';
import { useQuote } from '../../context/quote-store';
import { cn } from '../../lib/cn';

interface CartQuoteButtonProps {
  className?: string;
}

export function CartQuoteButton({ className }: CartQuoteButtonProps) {
  const { itemCount, open } = useQuote();

  const label =
    itemCount === 0
      ? 'Abrir mi lista, sin productos'
      : `Abrir mi lista, ${itemCount} ${itemCount === 1 ? 'producto' : 'productos'}`;

  return (
    <button
      type="button"
      onClick={open}
      aria-label={label}
      className={cn(
        'bg-ink-900 hover:bg-ink-800 relative flex h-11 cursor-pointer items-center gap-2 rounded-full px-3.5 text-sm font-semibold text-white shadow-[var(--shadow-e2)] transition-[background-color,transform,translate,scale,rotate] duration-250 ease-[var(--ease-out-quint)] active:translate-y-px lg:px-5',
        className,
      )}
    >
      <ShoppingCart className="h-[1.15rem] w-[1.15rem] shrink-0" aria-hidden="true" />
      <span className="hidden lg:inline">Mi lista</span>
      {itemCount > 0 && (
        <span
          aria-hidden="true"
          className="bg-brand-600 ring-canvas absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[0.6875rem] leading-none font-bold text-white tabular-nums ring-2"
        >
          {itemCount}
        </span>
      )}
    </button>
  );
}
