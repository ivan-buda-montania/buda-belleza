import { useQuote } from '../../context/quote-store';
import { buildWhatsappHref, orderWhatsappMessage } from '../../lib/whatsapp';
import { WhatsAppIcon } from '../icons/SocialIcons';
import { Button, ButtonAnchor } from '../ui/Button';

/**
 * Phone and tablet shortcut to the list. `sticky` rather than `fixed`: at the end of the
 * page it settles below the footer instead of covering it.
 */
export function OrderBar() {
  const { lines, itemCount, details, open } = useQuote();
  if (itemCount === 0) return null;

  return (
    <section
      aria-label="Mi lista"
      className="border-line bg-surface sticky bottom-0 z-40 border-t px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-e4)] lg:hidden"
    >
      <div className="mx-auto flex max-w-xl gap-2">
        <Button variant="outline" onClick={open} className="flex-1 px-2!">
          Ver mi lista ({itemCount})
        </Button>
        <ButtonAnchor
          href={buildWhatsappHref(orderWhatsappMessage(lines, details))}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-[1.25] px-2!"
        >
          <WhatsAppIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          Pedir por WhatsApp
        </ButtonAnchor>
      </div>
    </section>
  );
}
