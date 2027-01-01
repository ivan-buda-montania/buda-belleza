import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from './Button';

interface ShareButtonProps {
  label: string;
  title: string;
  url: string;
  /** Shows only the icon; the label stays for screen readers and as a tooltip. */
  iconOnly?: boolean;
  className?: string;
}

/** The phone's own share sheet, or a copied link where there is none. */
export function ShareButton({ label, title, url, iconOnly = false, className }: ShareButtonProps) {
  const [status, setStatus] = useState('');

  const share = async () => {
    setStatus('');
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus('Enlace copiado');
    } catch {
      setStatus('No se pudo copiar el enlace');
    }
  };

  return (
    <div className={className}>
      <Button
        variant={iconOnly ? 'ghost' : 'outline'}
        onClick={() => void share()}
        aria-label={iconOnly ? label : undefined}
        title={iconOnly ? label : undefined}
        className={iconOnly ? 'w-11 px-0!' : 'w-full'}
      >
        <Share2 className="h-4 w-4" aria-hidden="true" />
        {!iconOnly && label}
      </Button>
      <p role="status" className="text-ink-600 mt-1.5 w-full text-center text-xs empty:hidden">
        {status}
      </p>
    </div>
  );
}
