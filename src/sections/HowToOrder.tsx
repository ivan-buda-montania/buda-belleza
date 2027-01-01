import { FileText, Store } from 'lucide-react';
import { YEARS_IN_BUSINESS } from '../data/business';
import { orderSteps } from '../data/institutional';

const facts = [
  { icon: FileText, label: 'Factura CFDI' },
  { icon: Store, label: `${YEARS_IN_BUSINESS} años en el negocio` },
];

export function HowToOrder() {
  return (
    <section aria-labelledby="pedir-title" className="shell">
      <div className="bg-ink-950 rounded-panel px-5 py-8 sm:px-10 sm:py-12">
        <h2 id="pedir-title" className="font-display text-display-md font-medium text-white">
          Así de fácil es pedir
        </h2>
        <ol className="mt-6 grid gap-5 md:grid-cols-3 md:gap-8">
          {orderSteps.map((step, index) => (
            <li key={step.title} className="flex gap-4">
              <span
                aria-hidden="true"
                className="bg-gold-400 text-ink-900 grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold"
              >
                {index + 1}
              </span>
              <div>
                <h3 className="font-semibold text-white">{step.title}</h3>
                <p className="text-ink-300 mt-1 text-sm leading-relaxed">{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
        <ul className="mt-7 flex flex-wrap gap-x-8 gap-y-3 border-t border-white/10 pt-6">
          {facts.map((fact) => (
            <li key={fact.label} className="text-ink-100 flex items-center gap-2.5 text-sm">
              <fact.icon aria-hidden="true" className="text-gold-300 h-4 w-4 shrink-0" />
              {fact.label}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
