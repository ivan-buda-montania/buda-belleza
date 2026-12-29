import { useEffect, useRef } from 'react';
import { WhatsAppIcon } from '../icons/SocialIcons';
import { Button, ButtonAnchor } from '../ui/Button';

interface WhatsappHandoffProps {
  href: string;
  onEdit: () => void;
}

/** Shown after submitting: the message still has to be sent from WhatsApp. */
export function WhatsappHandoff({ href, onEdit }: WhatsappHandoffProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="status"
      className="bg-surface rounded-panel ring-ink-900/[0.06] flex flex-col items-center gap-4 p-7 text-center shadow-[var(--shadow-e1)] ring-1 sm:p-10"
    >
      <span className="bg-success-100 text-success-700 grid h-14 w-14 place-items-center rounded-full">
        <WhatsAppIcon className="h-7 w-7" aria-hidden="true" />
      </span>
      <h2 className="font-display text-display-sm text-ink-900 font-medium">
        Falta un paso: envía el mensaje en WhatsApp
      </h2>
      <p className="text-ink-600 max-w-md text-sm leading-relaxed">
        Tu mensaje ya está escrito. Toca enviar en WhatsApp para que nos llegue. Si no se abrió, usa
        este botón.
      </p>
      <ButtonAnchor href={href} target="_blank" rel="noopener noreferrer" size="lg">
        <WhatsAppIcon className="h-5 w-5" aria-hidden="true" />
        Abrir WhatsApp
      </ButtonAnchor>
      <Button variant="ghost" onClick={onEdit}>
        Corregir mis datos
      </Button>
    </div>
  );
}
