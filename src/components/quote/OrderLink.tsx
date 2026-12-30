import { useQuote } from '../../context/quote-store';
import { buildWhatsappHref, orderWhatsappMessage } from '../../lib/whatsapp';
import { WhatsAppIcon } from '../icons/SocialIcons';
import { ButtonAnchor, type ButtonSize } from '../ui/Button';

/** Sends the list, saves it for the store and remembers it for "Pedir de nuevo". */
export function OrderLink({ size, className }: { size?: ButtonSize; className?: string }) {
  const { lines, details, placeOrder } = useQuote();
  return (
    <ButtonAnchor
      href={buildWhatsappHref(orderWhatsappMessage(lines, details))}
      target="_blank"
      rel="noopener noreferrer"
      size={size}
      onClick={placeOrder}
      className={className}
    >
      <WhatsAppIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
      Pedir por WhatsApp
    </ButtonAnchor>
  );
}
