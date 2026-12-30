import { useEffect, useRef } from 'react';
import { useQuote } from '../../context/quote-store';
import type { Product } from '../../types/product';
import { QuantityStepper } from '../quote/QuantityStepper';
import { Button } from '../ui/Button';

/** The card's single action: "Añadir" until the product is listed, then − quantity +. */
export function AddToListControl({ product }: { product: Product }) {
  const { lines, add, setQuantity } = useQuote();
  const quantity = lines.find((line) => line.product.id === product.id)?.quantity ?? 0;

  const addRef = useRef<HTMLDivElement>(null);
  const plusRef = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);

  // The pressed button unmounts when the control swaps, so hand focus to its replacement.
  const listed = quantity > 0;
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    if (listed) plusRef.current?.focus({ preventScroll: true });
    else addRef.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [listed]);

  if (listed) {
    return (
      <QuantityStepper
        productName={product.title}
        quantity={quantity}
        plusRef={plusRef}
        onChange={(next) => {
          moveFocus.current = next <= 0;
          setQuantity(product.id, next);
        }}
        className="w-full"
      />
    );
  }

  if (product.soldOut) {
    return (
      <p className="bg-ink-100 text-ink-600 grid h-11 place-items-center rounded-full text-sm font-semibold">
        Agotado
      </p>
    );
  }

  return (
    <div ref={addRef}>
      <Button
        className="w-full px-3!"
        aria-label={`Añadir ${product.title} a mi lista`}
        onClick={() => {
          moveFocus.current = true;
          add(product);
        }}
      >
        Añadir
      </Button>
    </div>
  );
}
