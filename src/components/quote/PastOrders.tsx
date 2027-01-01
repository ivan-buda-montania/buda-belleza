import { useQuote } from '../../context/quote-store';
import { OrderRow } from './OrderRow';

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
          <li key={order.at}>
            <OrderRow order={order} onRepeat={() => addLines(order.lines)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
