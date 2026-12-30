import { OrderRow } from '../components/quote/OrderRow';
import { useQuote } from '../context/quote-store';
import { cn } from '../lib/cn';

/** The last list sent from this browser: one tap to have it again, another to send it. */
export function LastOrder() {
  const { lastOrder, addLines, open } = useQuote();
  if (lastOrder === null) return null;

  return (
    // index.html marks the browsers that have ordered, so the space is there from the start.
    <section
      aria-labelledby="ultimo-pedido"
      className={cn('shell mt-4', !lastOrder && 'hidden in-data-ordered:block')}
    >
      <div className="bg-surface ring-line min-h-28 rounded-2xl p-4 ring-1">
        <h2 id="ultimo-pedido" className="text-ink-900 mb-1 text-sm font-semibold">
          Tu último pedido
        </h2>
        {lastOrder && (
          <OrderRow
            order={lastOrder}
            onRepeat={() => {
              addLines(lastOrder.lines);
              open();
            }}
          />
        )}
      </div>
    </section>
  );
}
