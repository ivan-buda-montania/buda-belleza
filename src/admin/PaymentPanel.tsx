import { useState, type FormEvent } from 'react';
import type { Order } from '../../backend/src/orders';
import type { PaymentsState, PaymentView } from '../../backend/src/payments';
import { FormField } from '../components/forms/FormField';
import { Badge } from '../components/ui/Badge';
import { Button, ButtonAnchor } from '../components/ui/Button';
import { formatPrice, formatTime } from '../lib/format';
import { chargeWhatsappHref } from '../lib/whatsapp';
import { confirmOrder, createCharge } from './api';
import { Dialog, ErrorNote, errorMessage } from './Dialog';
import { PROBLEMS, STATUS } from './payment-status';

type Charges = Extract<PaymentsState, { enabled: true }>;

interface PaymentPanelProps {
  order: Order;
  payment?: PaymentView;
  charges: Charges;
  onChange: (payment: PaymentView) => void;
  /** Ends the session if that is what the error means. */
  guard: (error: unknown) => unknown;
}

/** An empty or unreadable amount becomes NaN, which the server refuses. */
const toNumber = (value: string) => {
  const clean = value.trim().replace(/,/g, '');
  return clean ? Number(clean) : NaN;
};

interface ConfirmDialogProps {
  order: Order;
  payment?: PaymentView;
  samplePrices?: Charges['samplePrices'];
  onSaved: (payment: PaymentView) => void;
  onClose: () => void;
  guard: PaymentPanelProps['guard'];
}

function ConfirmDialog({
  order,
  payment,
  samplePrices,
  onSaved,
  onClose,
  guard,
}: ConfirmDialogProps) {
  const [lines, setLines] = useState(() =>
    order.lines.map((line) => {
      const before = payment?.confirmation.lines.find(({ id }) => id === line.id);
      const sample = samplePrices?.[line.id];
      const price =
        before !== undefined
          ? before.priceCents / 100
          : (line.price ?? (sample === undefined ? undefined : sample / 100));
      return {
        id: line.id,
        name: line.name,
        // Left out of an earlier confirmation: it was not in stock.
        quantity: String(before?.quantity ?? (payment ? 0 : line.quantity)),
        price: price === undefined ? '' : String(price),
      };
    }),
  );
  const [shipping, setShipping] = useState(
    String((payment?.confirmation.shippingCents ?? 0) / 100),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const edit = (id: string, change: { quantity?: string; price?: string }) =>
    setLines((now) => now.map((line) => (line.id === id ? { ...line, ...change } : line)));

  // Only to show it: the server adds it up again.
  const total = lines.reduce(
    (sum, { quantity, price }) => {
      const pieces = toNumber(quantity);
      return pieces === 0 ? sum : sum + pieces * Math.round(toNumber(price) * 100);
    },
    Math.round(toNumber(shipping || '0') * 100),
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const saved = await confirmOrder({
        folio: order.folio,
        rev: payment?.rev ?? 0,
        lines: lines.map(({ id, quantity, price }) => ({
          id,
          quantity: toNumber(quantity),
          price: toNumber(price),
        })),
        shipping: toNumber(shipping || '0'),
      });
      onSaved(saved);
      onClose();
    } catch (caught) {
      setError(errorMessage(guard(caught)));
      setBusy(false);
    }
  };

  return (
    <Dialog title={`Confirmar ${order.folio}`} onClose={onClose} busy={busy}>
      <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
        <p className="text-ink-700 text-sm leading-relaxed">
          Revisa existencias y precios. Pon 0 en lo que no hay. El pedido original no cambia.
        </p>
        {samplePrices && (
          <p className="bg-gold-100 text-gold-900 rounded-xl px-4 py-3 text-sm">
            Prueba local: los precios que faltaban son inventados.
          </p>
        )}
        {lines.map((line) => (
          <fieldset key={line.id}>
            <legend className="text-ink-900 text-sm font-semibold wrap-anywhere">
              {line.name}
            </legend>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <FormField
                id={`cantidad-${line.id}`}
                name="cantidad"
                label="Cantidad"
                inputMode="numeric"
                value={line.quantity}
                onChange={(event) => edit(line.id, { quantity: event.target.value })}
              />
              <FormField
                id={`precio-${line.id}`}
                name="precio"
                label="Precio (MXN)"
                inputMode="decimal"
                value={line.price}
                onChange={(event) => edit(line.id, { price: event.target.value })}
              />
            </div>
          </fieldset>
        ))}
        <FormField
          id="envio"
          name="envio"
          label="Envío (MXN)"
          inputMode="decimal"
          value={shipping}
          onChange={(event) => setShipping(event.target.value)}
        />
        <p className="text-ink-900 flex justify-between font-semibold">
          Total
          <span className="tabular-nums">
            {Number.isFinite(total) ? formatPrice(total / 100) : '—'}
          </span>
        </p>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Guardando…' : 'Confirmar pedido'}
        </Button>
      </form>
    </Dialog>
  );
}

export function PaymentPanel({ order, payment, charges, onChange, guard }: PaymentPanelProps) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const { status, blocked, charge, confirmation } = payment ?? {};
  const cents = confirmation?.totalCents ?? 0;
  const link = charge && `${window.location.origin}/pagar/${charge.token}`;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await action();
    } catch (caught) {
      setError(errorMessage(guard(caught)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label={`Cobro de ${order.folio}`}
      className="border-line mt-4 flex flex-col gap-3 border-t pt-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-ink-900 font-semibold">Cobro CoDi</h2>
        {charges.provider === 'simulado' && <Badge tone="outline">Simulado</Badge>}
        {status && <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>}
        {confirmation && (
          <span className="text-ink-900 ml-auto font-semibold tabular-nums">
            {formatPrice(cents / 100)}
          </span>
        )}
      </div>

      {status === 'pendiente' && charge && (
        <>
          <p className="text-ink-600">
            No se puede cancelar. Vence a las {formatTime(charge.expiresAt)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await navigator.clipboard.writeText(link!);
                  setMessage('Enlace copiado.');
                })
              }
            >
              Copiar enlace
            </Button>
            <ButtonAnchor
              variant="outline"
              target="_blank"
              rel="noopener"
              href={chargeWhatsappHref(
                order.folio,
                charge.cents / 100,
                formatTime(charge.expiresAt),
                link!,
              )}
            >
              Enviar por WhatsApp
            </ButtonAnchor>
          </div>
        </>
      )}

      {payment?.receipts.map((receipt) => (
        <p key={receipt.id} className="text-ink-700">
          {formatPrice(receipt.cents / 100)} recibido a las {formatTime(receipt.paidAt)}
          {receipt.problem && (
            <strong className="text-danger-700"> — {PROBLEMS[receipt.problem]}</strong>
          )}
        </p>
      ))}

      {!blocked && (
        <>
          {cents > charges.maxCents && (
            <p className="text-danger-700">
              El total pasa del límite por cobro: {formatPrice(charges.maxCents / 100)}.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {payment && (
              <Button
                disabled={busy || cents > charges.maxCents}
                onClick={() => void run(async () => onChange(await createCharge(order.folio)))}
              >
                {busy ? 'Generando…' : 'Generar cobro'}
              </Button>
            )}
            <Button
              variant={payment ? 'outline' : 'primary'}
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              {payment ? 'Cambiar' : 'Confirmar'}
            </Button>
          </div>
        </>
      )}

      <p role="status" className="text-ink-700 empty:hidden">
        {message}
      </p>
      <ErrorNote>{error}</ErrorNote>

      {confirming && (
        <ConfirmDialog
          order={order}
          payment={payment}
          samplePrices={charges.samplePrices}
          onSaved={onChange}
          onClose={() => setConfirming(false)}
          guard={guard}
        />
      )}
    </section>
  );
}
