import type { PastOrder } from '../../context/quote-store';
import { formatDate, formatProductCount } from '../../lib/format';
import { Button } from '../ui/Button';

interface OrderRowProps {
  order: PastOrder;
  onRepeat: () => void;
}

/** A list already sent, with the button to order it again. */
export function OrderRow({ order, onRepeat }: OrderRowProps) {
  const summary = `${formatDate(order.at)} · ${formatProductCount(order.lines.length)}`;
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 text-sm">
        <p className="text-ink-800 font-medium">{summary}</p>
        <p className="text-ink-500 truncate text-xs">
          {order.lines.map((line) => line.product.title).join(', ')}
        </p>
      </div>
      <Button
        variant="outline"
        className="shrink-0 px-4!"
        aria-label={`Pedir de nuevo lo del ${summary}`}
        onClick={onRepeat}
      >
        Pedir de nuevo
      </Button>
    </div>
  );
}
