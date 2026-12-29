import { formatInteger } from '../lib/format';
import { products } from '../data/products';

export function HomeHero() {
  return (
    <div className="shell pt-5 sm:pt-10">
      <h1 className="font-display text-display-lg text-ink-900 max-w-3xl font-medium">
        Belleza profesional, <em className="text-brand-600">a un WhatsApp de distancia</em>
      </h1>
      <p className="text-ink-600 mt-2 max-w-2xl text-sm leading-relaxed sm:mt-3 sm:text-base">
        {formatInteger(products.length)} productos para salones y para tu casa.
        <span className="hidden sm:inline"> Arma tu lista y pídela por WhatsApp.</span>
      </p>
    </div>
  );
}
