import { Bike, Store, Truck } from 'lucide-react';
import { branch, branchHoursShort } from '../../data/business';
import { deliveryOptions } from '../../data/delivery';

const icons = { pickup: Store, local: Bike, shipping: Truck };

/** How the order arrives, before asking for it. */
export function DeliveryInfo() {
  return (
    <section aria-labelledby="entrega-title" className="border-line mt-4 max-w-md border-t pt-4">
      <h2 id="entrega-title" className="text-ink-900 text-sm font-semibold">
        Cómo lo recibes
      </h2>
      <ul className="mt-3 flex flex-col gap-3">
        {deliveryOptions.map(({ value, label, detail }) => {
          const Icon = icons[value];
          return (
            <li key={value} className="flex gap-3 text-sm">
              <Icon aria-hidden="true" className="text-brand-600 mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <span className="text-ink-900 block font-medium">{label}</span>
                <span className="text-ink-600 block">{detail}</span>
                {value === 'pickup' && (
                  <span className="text-ink-600 block">
                    {branch.street}. {branchHoursShort}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
