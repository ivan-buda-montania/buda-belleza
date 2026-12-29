import { Minus, Plus } from 'lucide-react';
import { useState, type Ref } from 'react';
import { cn } from '../../lib/cn';

interface QuantityStepperProps {
  productName: string;
  quantity: number;
  /** Receives 0 when the last piece is taken away. */
  onChange: (quantity: number) => void;
  plusRef?: Ref<HTMLButtonElement>;
  className?: string;
}

const buttonClass =
  'text-ink-700 hover:bg-brand-50 hover:text-brand-700 grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-200';

/** − quantity +. The number is editable, so large quantities don't take dozens of taps. */
export function QuantityStepper({
  productName,
  quantity,
  onChange,
  plusRef,
  className,
}: QuantityStepperProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const commitDraft = () => {
    if (draft === null) return;
    const parsed = Number.parseInt(draft, 10);
    setDraft(null);
    // An emptied or invalid field keeps the previous quantity instead of dropping the product.
    if (parsed > 0) onChange(parsed);
  };

  return (
    <div
      role="group"
      aria-label={`Cantidad de ${productName}`}
      className={cn(
        'bg-surface ring-brand-200 inline-flex h-11 items-center rounded-full ring-1 ring-inset',
        className,
      )}
    >
      <button
        type="button"
        onClick={() => onChange(quantity - 1)}
        aria-label={
          quantity === 1
            ? `Quitar ${productName} de la lista`
            : `Quitar una pieza de ${productName}`
        }
        className={buttonClass}
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={draft ?? quantity}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, '').slice(0, 4))}
        onFocus={(event) => event.target.select()}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
        aria-label={`Piezas de ${productName}`}
        className="text-ink-900 h-11 w-10 min-w-0 flex-1 bg-transparent text-center text-base font-semibold tabular-nums sm:text-sm"
      />
      <button
        ref={plusRef}
        type="button"
        onClick={() => onChange(quantity + 1)}
        aria-label={`Agregar una pieza de ${productName}`}
        className={buttonClass}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
