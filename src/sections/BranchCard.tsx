import { MapPin, Navigation, Phone } from 'lucide-react';
import { ButtonAnchor } from '../components/ui/Button';
import { branch, PHONE, SHOP_NAME, STORE_NAME } from '../data/business';

const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
  `${SHOP_NAME}, ${branch.address}`,
)}`;

export function BranchCard() {
  return (
    <section aria-labelledby="sucursal-title" className="shell">
      <div className="bg-surface rounded-panel ring-ink-900/[0.06] grid gap-6 p-5 shadow-[var(--shadow-e1)] ring-1 sm:p-8 md:grid-cols-2 md:gap-12">
        <div>
          <h2 id="sucursal-title" className="font-display text-display-md text-ink-900 font-medium">
            Visítanos en {branch.city}
          </h2>
          <p className="text-ink-600 mt-2 text-sm leading-relaxed">
            {STORE_NAME} es la tienda en línea de{' '}
            <strong className="text-ink-900 font-semibold">{SHOP_NAME}</strong>.
          </p>
          <address className="text-ink-700 mt-4 flex flex-col gap-1 text-sm not-italic">
            <span className="flex items-start gap-3 py-1.5">
              <MapPin aria-hidden="true" className="text-brand-600 mt-0.5 h-4 w-4 shrink-0" />
              {branch.address}
            </span>
            <a
              href={PHONE.href}
              className="hover:text-brand-700 flex min-h-11 items-center gap-3 font-medium tabular-nums"
            >
              <Phone aria-hidden="true" className="text-brand-600 h-4 w-4 shrink-0" />
              {PHONE.label}
            </a>
          </address>
          <ButtonAnchor
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            variant="outline"
            className="mt-3"
          >
            <Navigation aria-hidden="true" className="h-4 w-4" />
            Cómo llegar
          </ButtonAnchor>
        </div>
        <dl className="divide-line divide-y self-center text-sm">
          {branch.hours.map((entry) => (
            <div key={entry.days} className="flex justify-between gap-4 py-3">
              <dt className="text-ink-600">{entry.days}</dt>
              <dd className="text-ink-900 font-semibold tabular-nums">{entry.time}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
