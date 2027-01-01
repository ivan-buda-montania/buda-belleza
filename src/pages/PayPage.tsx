import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import type { ChargeStatus, PublicCharge } from '../../backend/src/payments';
import { FormField } from '../components/forms/FormField';
import { Button, ButtonAnchor } from '../components/ui/Button';
import { QrCode } from '../components/ui/QrCode';
import { fetchCharge, NoChargeError, sendToPhone } from '../lib/charge';
import { formatPrice, formatTime } from '../lib/format';
import { buildWhatsappHref, paymentHelpMessage } from '../lib/whatsapp';

const REFRESH_MS = 5000;

const TITLES: Record<ChargeStatus, string> = {
  pendiente: 'Paga tu pedido',
  pagado: 'Recibimos tu pago',
  vencido: 'Este cobro venció',
  revisar: 'Estamos revisando tu pago',
};

const STATUS_TEXT: Record<ChargeStatus, string> = {
  pendiente: 'Pendiente de pago',
  pagado: 'Pagado',
  vencido: 'Vencido',
  revisar: 'En revisión',
};

const EXPLANATIONS: Partial<Record<ChargeStatus, string>> = {
  pagado: 'Gracias. Ya no tienes que hacer nada más en esta página.',
  vencido: 'Ya no lo pagues. Escríbenos por WhatsApp y te mandamos uno nuevo.',
  revisar:
    'Recibimos un pago que tenemos que revisar. No pagues otra vez; escríbenos por WhatsApp.',
};

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Algo falló. Inténtalo de nuevo.';

function HelpLink({ folio }: { folio?: string }) {
  return (
    <ButtonAnchor
      variant="outline"
      href={buildWhatsappHref(paymentHelpMessage(folio))}
      target="_blank"
      rel="noopener"
    >
      Pedir ayuda por WhatsApp
    </ButtonAnchor>
  );
}

interface PhoneFormProps {
  token: string;
  charge: PublicCharge;
  onSent: (charge: PublicCharge) => void;
}

function PhoneForm({ token, charge, onSent }: PhoneFormProps) {
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sent = useRef<HTMLParagraphElement>(null);
  const justSent = useRef(false);

  // The form gives way to the message: the focus goes with it.
  useEffect(() => {
    if (!charge.noticeUntil || !justSent.current) return;
    justSent.current = false;
    sent.current?.focus();
  }, [charge.noticeUntil]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const digits = phone.replace(/\D/g, '').replace(/^52(?=\d{10}$)/, '');
    if (digits.length !== 10) {
      setError('Escribe los 10 dígitos de tu teléfono.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const next = await sendToPhone(token, digits);
      justSent.current = true;
      setPhone('');
      onSent(next);
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  };

  if (charge.noticeUntil) {
    return (
      <div className="text-ink-700 flex flex-col gap-3 text-sm leading-relaxed">
        <p ref={sent} tabIndex={-1} className="text-ink-900 text-base font-semibold">
          Enviamos el cobro a tu banco. Tienes hasta las {formatTime(charge.noticeUntil)} para
          aceptarlo.
        </p>
        <p>Debe llegarte una notificación de la app de tu banco. Si no aparece:</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Abre la app de tu banco y busca CoDi o tus notificaciones.</li>
          <li>Revisa que tengas CoDi activado con ese número.</li>
          <li>O paga con el código QR, pero solo por uno de los dos medios.</li>
        </ul>
      </div>
    );
  }
  if (!charge.canNotify) {
    return (
      <p className="text-ink-700 text-sm leading-relaxed">
        Ya no se puede enviar este cobro a un teléfono. Paga con el código QR.
      </p>
    );
  }
  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
      <p className="text-ink-700 text-sm leading-relaxed">
        Te llegará una notificación de la app de tu banco para aceptar el pago. Necesitas tener CoDi
        activado.
      </p>
      <FormField
        id="telefono"
        name="telefono"
        label="Teléfono registrado en tu banco"
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        required
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        error={error}
        hint="10 dígitos. Solo se usa para enviar el cobro, por medio de pey y Banxico. No lo guardamos."
      />
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? 'Enviando…' : 'Enviar cobro a mi banco'}
      </Button>
    </form>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="bg-surface ring-line rounded-panel p-5 ring-1">
      <h2 className="text-ink-900 mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** What the link of a charge opens. It says nothing about who ordered. */
export function PayPage() {
  const { token = '' } = useParams();
  const [charge, setCharge] = useState<PublicCharge>();
  const [error, setError] = useState('');

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const load = async () => {
      let watch = true;
      if (!document.hidden) {
        try {
          const next = await fetchCharge(token);
          if (stopped) return;
          setCharge(next);
          setError('');
          watch = next.watch;
        } catch (caught) {
          // With the charge on screen, a failed refresh is not worth a message.
          if (!stopped) setError(messageOf(caught));
          watch = !(caught instanceof NoChargeError);
        }
      }
      if (!stopped && watch) timer = window.setTimeout(() => void load(), REFRESH_MS);
    };
    void load();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [token]);

  if (!charge) {
    return (
      <div className="shell max-w-2xl pt-4 pb-10 sm:pt-8">
        <h1 className="font-display text-display-lg text-ink-900 font-medium">Paga tu pedido</h1>
        {error ? (
          <div className="mt-4 flex flex-col items-start gap-5">
            <p role="alert" className="text-ink-700">
              {error}
            </p>
            <HelpLink />
          </div>
        ) : (
          <p role="status" className="text-ink-600 mt-4">
            Cargando cobro…
          </p>
        )}
      </div>
    );
  }

  const { folio, cents, status, expiresAt, qr } = charge;
  const total = formatPrice(cents / 100);
  return (
    <div className="shell max-w-4xl pt-4 pb-10 sm:pt-8">
      <h1 className="font-display text-display-lg text-ink-900 font-medium">{TITLES[status]}</h1>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
        {[
          ['Total', total],
          ['Estado', STATUS_TEXT[status]],
          ['Pedido', folio],
          ['Vence', formatTime(expiresAt)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-ink-600">{label}</dt>
            <dd className="text-ink-900 text-base font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p role="status" className="text-ink-700 mt-4 empty:hidden">
        {EXPLANATIONS[status]}
      </p>

      {status === 'pendiente' && (
        <div className="mt-6 grid items-start gap-4 sm:grid-cols-2">
          <Panel title="En tu teléfono">
            <PhoneForm token={token} charge={charge} onSent={setCharge} />
          </Panel>
          {qr && (
            <Panel title="Con código QR">
              <p className="text-ink-700 mb-3 text-sm leading-relaxed">
                Escanéalo con CoDi desde la app de tu banco, en otro teléfono. Págalo una sola vez.
              </p>
              <QrCode text={qr} label={`Código QR de CoDi para pagar ${total}`} />
            </Panel>
          )}
        </div>
      )}
      <div className="mt-6">
        <HelpLink folio={folio} />
      </div>
    </div>
  );
}
