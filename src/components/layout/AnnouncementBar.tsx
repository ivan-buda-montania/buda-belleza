import { Phone } from 'lucide-react';
import { LOCAL_DELIVERY, PHONE } from '../../data/business';

export function AnnouncementBar() {
  return (
    <aside aria-label="Avisos" className="bg-ink-950">
      <div className="shell text-ink-100 flex h-9 items-center justify-center gap-6 text-xs font-medium lg:justify-between">
        <p>
          Entrega en {LOCAL_DELIVERY}
          <span className="hidden sm:inline"> · Factura CFDI</span>
        </p>
        <a
          href={PHONE.href}
          className="text-gold-200 hover:text-gold-100 hidden items-center gap-2 tabular-nums lg:inline-flex"
        >
          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
          {PHONE.label}
        </a>
      </div>
    </aside>
  );
}
