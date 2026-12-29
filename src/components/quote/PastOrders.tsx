import { useQuote } from '../../context/quote-store';
import { formatDate, formatProductCount } from '../../lib/format';
import { Button } from '../ui/Button';

/** Lists already sent from this browser. */
export function PastOrders() {
  const { orders, addLines } = useQuote();
  if (orders.length === 0) return null;

  return (
    <section aria-labelledby="pedidos-anteriores" className="border-line border-t py-5 text-left">
      <h3 id="pedidos-anteriores" className="text-ink-900 text-sm font-semibold">
        Pedidos anteriores
      </h3>
      <ul className="mt-2 flex flex-col gap-2">
        {orders.map((order) => (
          <li key={order.at} className="flex items-center justify-between gap-3">
            <div className="min-w-0 text-sm">
              <p className="text-ink-800 font-medium">
                {formatDate(order.at)} · {formatProductCount(order.lines.length)}
              </p>
              {order.folio && (
                <p className="text-ink-600 text-xs tabular-nums">Folio {order.folio}</p>
              )}
              <p className="text-ink-500 truncate text-xs">
                {order.lines.map((line) => line.product.name).join(', ')}
              </p>
            </div>
            <Button
              variant="outline"
              className="shrink-0 px-4!"
              aria-label={`Pedir de nuevo lo del ${formatDate(order.at)}, ${formatProductCount(order.lines.length)}`}
              onClick={() => addLines(order.lines)}
            >
              Pedir de nuevo
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
