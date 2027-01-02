import { ShoppingCart, Trash2, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuote } from '../../context/quote-store';
import { getBrandById } from '../../data/brands';
import { deliveryOptions } from '../../data/delivery';
import { cn } from '../../lib/cn';
import { lineTotal } from '../../lib/estimate';
import { formatPieceCount, formatPrice, formatProductCount } from '../../lib/format';
import { productPath } from '../../lib/links';
import { listLink } from '../../lib/list-link';
import { savesOrders } from '../../lib/track';
import { isWholesale, WHOLESALE_MIN } from '../../lib/wholesale';
import { FormField } from '../forms/FormField';
import { ProductThumb } from '../product/ProductThumb';
import { ButtonLink } from '../ui/Button';
import { ShareButton } from '../ui/ShareButton';
import { ListTotal } from './ListTotal';
import { OrderLink } from './OrderLink';
import { PastOrders } from './PastOrders';
import { QuantityStepper } from './QuantityStepper';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function OrderDetailsFields() {
  const { details, setDetails, close } = useQuote();
  const groupName = useId();

  return (
    <fieldset className="border-line border-t py-5">
      <legend className="sr-only">Datos para tu pedido, opcionales</legend>
      <p aria-hidden="true" className="text-ink-900 text-sm font-semibold">
        Datos para tu pedido <span className="text-ink-500 font-normal">(opcional)</span>
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <FormField
          id="pedido-nombre"
          name="nombre"
          label="Nombre"
          autoComplete="name"
          value={details.name}
          onChange={(event) => setDetails({ name: event.target.value })}
        />
        <FormField
          id="pedido-ciudad"
          name="ciudad"
          label="Ciudad"
          autoComplete="address-level2"
          value={details.city}
          onChange={(event) => setDetails({ city: event.target.value })}
        />
      </div>

      <div role="radiogroup" aria-label="Entrega" className="mt-3 flex flex-col gap-2">
        {deliveryOptions.map((option) => (
          <label
            key={option.value}
            className="border-line-strong has-checked:border-brand-600 has-checked:bg-brand-50 has-focus-visible:outline-brand-600 min-h-11 cursor-pointer rounded-xl border px-3.5 py-2 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
          >
            <input
              type="radio"
              name={groupName}
              value={option.value}
              checked={details.delivery === option.value}
              onChange={() => setDetails({ delivery: option.value })}
              className="peer sr-only"
            />
            <span className="text-ink-800 peer-checked:text-brand-700 block text-sm font-medium">
              {option.label}
            </span>
            <span className="text-ink-600 block text-xs">{option.detail}</span>
          </label>
        ))}
      </div>
      {savesOrders && (
        <p className="text-ink-600 mt-3 text-xs leading-relaxed">
          Al pedir guardamos tu lista y estos datos durante 12 meses.{' '}
          <Link to="/aviso-de-privacidad" onClick={close} className="text-brand-700 underline">
            Aviso de privacidad
          </Link>
        </p>
      )}
    </fieldset>
  );
}

export function QuoteDrawer() {
  const { lines, itemCount, totalUnits, isOpen, setQuantity, clear, close } = useQuote();

  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Removing a line unmounts whatever button was clicked, so hand focus back
  // to the header rather than letting it fall out of the trapped panel.
  const focusClose = () => closeButtonRef.current?.focus();

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow, paddingRight } = document.body.style;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;

    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;

      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !panelRef.current.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panelRef.current.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      previouslyFocused?.focus();
    };
  }, [isOpen, close]);

  const changeQuantity = (productId: string, quantity: number) => {
    setQuantity(productId, quantity);
    if (quantity <= 0) focusClose();
  };

  return (
    <>
      <div
        aria-hidden="true"
        onClick={close}
        className={cn(
          'bg-ink-950/50 fixed inset-0 z-[60] backdrop-blur-sm transition-opacity duration-300 ease-[var(--ease-out-quint)]',
          isOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        inert={!isOpen}
        className={cn(
          'bg-surface fixed inset-y-0 right-0 z-[70] flex w-full max-w-md flex-col',
          'lg:rounded-l-panel',
          'transition-[translate] duration-[320ms] ease-[var(--ease-out-quint)]',
          isOpen ? 'translate-x-0 shadow-[var(--shadow-e4)]' : 'translate-x-full',
        )}
      >
        <div className="border-line flex items-start justify-between gap-4 border-b px-5 py-5 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-display-sm text-ink-900 font-medium">
              Mi lista
            </h2>
            <p className="text-ink-500 mt-1 text-xs">
              {itemCount === 0
                ? 'Sin productos todavía'
                : `${formatProductCount(itemCount)} · ${formatPieceCount(totalUnits)}`}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={close}
            aria-label="Cerrar mi lista"
            className="text-ink-500 hover:bg-ink-100 hover:text-ink-900 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-250 ease-[var(--ease-out-quint)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col overflow-y-auto overscroll-contain px-5 sm:px-6">
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-3 py-6 text-center">
              <span className="bg-brand-50 text-brand-600 flex h-16 w-16 items-center justify-center rounded-full">
                <ShoppingCart className="h-7 w-7" aria-hidden="true" />
              </span>
              <p className="font-display text-display-sm text-ink-900 font-medium">
                Tu lista está vacía
              </p>
              <p className="text-ink-500 max-w-xs text-sm leading-relaxed">
                Añade productos del catálogo y envíanos tu lista por WhatsApp para confirmar precio
                y existencias.
              </p>
              <ButtonLink
                to="/catalogo"
                variant="primary"
                size="md"
                onClick={close}
                className="mt-2"
              >
                Explorar el catálogo
              </ButtonLink>
            </div>
            <PastOrders />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6">
            <ul className="divide-line divide-y">
              {lines.map(({ product, quantity }) => {
                const total = lineTotal({ product, quantity });
                return (
                  <li key={product.id} className="relative flex gap-4 py-4">
                    <ProductThumb
                      product={product}
                      className="ring-ink-900/[0.06] h-18 w-18 shrink-0 rounded-[0.875rem] p-1.5 ring-1"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="eyebrow text-ink-500">{getBrandById(product.brandId)?.name}</p>
                      <p className="text-ink-900 mt-1 text-sm leading-snug font-semibold">
                        <Link
                          to={productPath(product)}
                          onClick={close}
                          className="hover:text-brand-700 after:absolute after:inset-x-0 after:top-0 after:h-20"
                        >
                          {product.title}
                        </Link>
                      </p>
                      <p className="text-ink-500 mt-0.5 text-xs tabular-nums">
                        Clave {product.sku}
                        {total !== null && ` · ${formatPrice(total)}`}
                      </p>
                      {product.wholesalePrice !== undefined && !product.soldOut && (
                        <p className="text-brand-700 mt-0.5 text-xs font-medium tabular-nums">
                          {isWholesale(product, quantity)
                            ? `Precio de mayoreo: ${formatPrice(product.wholesalePrice)} c/u`
                            : `Desde ${WHOLESALE_MIN} piezas: ${formatPrice(product.wholesalePrice)} c/u`}
                        </p>
                      )}
                      {product.soldOut && (
                        <p className="text-danger-700 mt-0.5 text-xs font-semibold">
                          Agotado por ahora
                        </p>
                      )}
                      <div className="relative mt-2 flex items-center justify-between">
                        <QuantityStepper
                          productName={product.title}
                          quantity={quantity}
                          onChange={(next) => changeQuantity(product.id, next)}
                          className="w-36"
                        />
                        <button
                          type="button"
                          onClick={() => changeQuantity(product.id, 0)}
                          aria-label={`Eliminar ${product.title} de mi lista`}
                          className="text-ink-500 hover:bg-danger-100 hover:text-danger-700 -mr-2 grid h-11 w-11 cursor-pointer place-items-center rounded-full transition-colors"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <OrderDetailsFields />
            <PastOrders />
          </div>
        )}

        {lines.length > 0 && (
          <div className="border-line bg-surface border-t px-5 pt-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-6">
            <ListTotal lines={lines} />
            <p className="text-ink-500 text-xs leading-relaxed">
              Te confirmamos precio, existencias y envío en el chat.
            </p>

            <OrderLink size="lg" className="mt-3 w-full px-4!" />

            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2">
              <button
                type="button"
                onClick={() => {
                  clear();
                  focusClose();
                }}
                className="text-ink-700 hover:bg-danger-100 hover:text-danger-700 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-xs font-semibold transition-colors duration-250 ease-[var(--ease-out-quint)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Vaciar lista
              </button>
              <ShareButton
                iconOnly
                label="Compartir mi lista"
                title="Mi lista de Buda Beauty"
                url={listLink(lines)}
                className="contents"
              />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
