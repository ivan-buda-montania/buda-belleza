import { ArrowLeft, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { Activity, Order } from '../../backend/src/orders';
import type { PaymentsState, PaymentView } from '../../backend/src/payments';
import { Button } from '../components/ui/Button';
import { formatInteger, formatPrice, formatProductCount } from '../lib/format';
import { deleteOrder, fetchActivity, fetchPayments } from './api';
import { Dialog, ErrorNote, errorMessage } from './Dialog';
import { STATUS } from './payment-status';
import { PaymentPanel } from './PaymentPanel';

/** While someone may be paying. */
const REFRESH_MS = 10_000;

const dateTime = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});
const DELIVERY = {
  pickup: 'Recoge en sucursal',
  local: 'Entrega local',
  shipping: 'Envío a domicilio',
} as const;

function orderTotal(order: Order) {
  const cents = order.lines.reduce(
    (sum, line) => sum + Math.round((line.price ?? 0) * 100) * line.quantity,
    0,
  );
  return cents / 100;
}

const matches = (order: Order, query: string) =>
  [order.folio, order.name, order.city]
    .join(' ')
    .toLowerCase()
    .includes(query.trim().toLowerCase());

function Summary({ days, searches }: Pick<Activity, 'days' | 'searches'>) {
  const sum = (key: 'searches' | 'adds' | 'whatsapp') =>
    days.reduce((total, day) => total + day[key], 0);
  const missed = searches.filter((search) => search.misses > 0);
  const lists = [
    { title: 'Lo más buscado', items: searches.map((s) => ({ term: s.term, count: s.count })) },
    {
      title: 'Buscado sin encontrar',
      items: missed.map((s) => ({ term: s.term, count: s.misses })),
    },
  ];

  return (
    <section aria-labelledby="actividad" className="mt-8">
      <h2 id="actividad" className="text-ink-900 font-semibold">
        Actividad de los últimos 30 días
      </h2>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {(
          [
            ['Búsquedas', 'searches'],
            ['Añadidos', 'adds'],
            ['Toques a WhatsApp', 'whatsapp'],
          ] as const
        ).map(([label, key]) => (
          <div key={key} className="bg-surface ring-line flex flex-col rounded-2xl p-3 ring-1">
            <dt className="text-ink-600 order-2 text-xs">{label}</dt>
            <dd className="text-ink-900 text-xl font-semibold tabular-nums">
              {formatInteger(sum(key))}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {lists.map(({ title, items }) => (
          <div key={title}>
            <h3 className="text-ink-900 text-sm font-semibold">{title}</h3>
            {items.length === 0 ? (
              <p className="text-ink-600 mt-1 text-sm">Todavía nada.</p>
            ) : (
              <ol className="mt-1 text-sm">
                {items
                  .sort((a, b) => b.count - a.count)
                  .slice(0, 10)
                  .map(({ term, count }) => (
                    <li key={term} className="text-ink-700 flex justify-between gap-3 py-1">
                      <span className="min-w-0 wrap-anywhere">{term}</span>
                      <span className="tabular-nums">{formatInteger(count)}</span>
                    </li>
                  ))}
              </ol>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

interface OrdersViewProps {
  onBack: () => void;
  /** Ends the session if that is what the error means. */
  guard: (error: unknown) => unknown;
}

export function OrdersView({ onBack, guard }: OrdersViewProps) {
  const [activity, setActivity] = useState<Activity>();
  const [charges, setCharges] = useState<PaymentsState>();
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<Order>();
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    // The orders are useful even if the charges cannot be read.
    void fetchPayments().then(setCharges, () => {});
    try {
      setActivity(await fetchActivity());
    } catch (caught) {
      setError(errorMessage(guard(caught)));
    }
  }, [guard]);
  useEffect(() => void load(), [load]);

  const payments = charges?.enabled ? charges.payments : [];
  const waiting = payments.some(({ status }) => status === 'pendiente');
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(
      () => void fetchPayments().then(setCharges, () => {}),
      REFRESH_MS,
    );
    return () => window.clearInterval(timer);
  }, [waiting]);

  const showPayment = (payment: PaymentView) =>
    setCharges(
      (now) =>
        (now?.enabled && {
          ...now,
          payments: [...now.payments.filter(({ folio }) => folio !== payment.folio), payment],
        }) ||
        now,
    );

  const remove = async (order: Order) => {
    setBusy(true);
    setError('');
    try {
      await deleteOrder(order.folio);
      setActivity(
        (now) => now && { ...now, orders: now.orders.filter((o) => o.folio !== order.folio) },
      );
      setRemoving(undefined);
    } catch (caught) {
      setError(errorMessage(guard(caught)));
    } finally {
      setBusy(false);
    }
  };

  const orders = activity?.orders.filter((order) => matches(order, query)) ?? [];

  return (
    <div className="bg-canvas min-h-dvh pb-16">
      <header className="bg-surface border-line sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-16 max-w-4xl items-center gap-2 px-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver a productos"
            className="text-ink-700 hover:bg-ink-100 -ml-2 grid h-11 w-11 cursor-pointer place-items-center rounded-full"
          >
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <h1 className="text-ink-900 text-lg font-semibold">Pedidos</h1>
          <Button variant="outline" className="ml-auto px-4!" onClick={() => void load()}>
            Actualizar
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-4">
        {!removing && <ErrorNote>{error}</ErrorNote>}
        {!activity ? (
          !error && (
            <p role="status" className="text-ink-600 py-16 text-center">
              Cargando pedidos…
            </p>
          )
        ) : (
          <>
            <label className="bg-surface ring-line focus-within:ring-brand-500 flex h-12 items-center gap-2.5 rounded-full px-4 ring-1 focus-within:ring-2">
              <Search aria-hidden="true" className="text-ink-500 h-4 w-4 shrink-0" />
              <input
                type="search"
                aria-label="Buscar pedidos"
                placeholder="Folio, nombre o ciudad"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="placeholder:text-ink-500 h-full w-full min-w-0 bg-transparent text-base outline-none"
              />
            </label>
            <p className="text-ink-600 mt-3 text-sm">
              Los más recientes. Un pedido aparece cuando el cliente toca «Pedir por WhatsApp»,
              aunque no envíe el mensaje. Se borran solos a los 12 meses.
            </p>

            {orders.length === 0 ? (
              <p className="text-ink-600 py-12 text-center">
                {query ? 'Ningún pedido coincide.' : 'Todavía no hay pedidos.'}
              </p>
            ) : (
              <ul
                aria-label="Pedidos"
                className="divide-line bg-surface ring-line mt-3 divide-y overflow-hidden rounded-2xl ring-1"
              >
                {orders.map((order) => {
                  const total = orderTotal(order);
                  const payment = payments.find(({ folio }) => folio === order.folio);
                  return (
                    <li key={order.folio}>
                      <details className="group">
                        <summary className="hover:bg-ink-50 cursor-pointer px-4 py-3">
                          <span className="text-ink-900 text-sm font-semibold tabular-nums">
                            {order.folio}
                          </span>
                          <span className="text-ink-600 mt-0.5 block text-xs">
                            {[
                              dateTime.format(new Date(order.at)),
                              formatProductCount(order.lines.length),
                              total > 0 && formatPrice(total),
                              order.name,
                              order.city,
                              payment?.status && `Cobro: ${STATUS[payment.status].label}`,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </summary>
                        <div className="px-4 pb-4 text-sm">
                          <ul className="text-ink-800 flex flex-col gap-1">
                            {order.lines.map((line) => (
                              <li key={line.id} className="flex justify-between gap-3">
                                <span className="min-w-0 wrap-anywhere">
                                  {formatInteger(line.quantity)} × {line.name}{' '}
                                  <span className="text-ink-600 text-xs">({line.id})</span>
                                </span>
                                <span className="shrink-0 tabular-nums">
                                  {line.price === undefined
                                    ? 'Sin precio'
                                    : formatPrice(line.price * line.quantity)}
                                </span>
                              </li>
                            ))}
                          </ul>
                          {order.delivery && (
                            <p className="text-ink-600 mt-2">{DELIVERY[order.delivery]}</p>
                          )}
                          {charges?.enabled && (
                            <PaymentPanel
                              order={order}
                              payment={payment}
                              charges={charges}
                              onChange={showPayment}
                              guard={guard}
                            />
                          )}
                          <Button
                            variant="ghost"
                            className="text-danger-700! mt-2 -ml-4 px-4!"
                            aria-label={`Eliminar pedido ${order.folio}`}
                            onClick={() => {
                              setError('');
                              setRemoving(order);
                            }}
                          >
                            Eliminar pedido
                          </Button>
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
            <Summary days={activity.days} searches={activity.searches} />
          </>
        )}
      </main>

      {removing && (
        <Dialog title="Eliminar pedido" onClose={() => setRemoving(undefined)} busy={busy}>
          <p className="text-ink-700 text-sm leading-relaxed">
            Se borrará {removing.folio} con los datos del cliente. No se puede deshacer.
          </p>
          <div className="mt-4 empty:hidden">
            <ErrorNote>{error}</ErrorNote>
          </div>
          <Button
            size="lg"
            className="mt-5 w-full"
            disabled={busy}
            onClick={() => void remove(removing)}
          >
            {busy ? 'Eliminando…' : 'Eliminar'}
          </Button>
        </Dialog>
      )}
    </div>
  );
}
