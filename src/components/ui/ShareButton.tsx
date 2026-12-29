import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from './Button';

interface ShareButtonProps {
  label: string;
  title: string;
  url: string;
  className?: string;
}

/** The phone's own share sheet, or a copied link where there is none. */
export function ShareButton({ label, title, url, className }: ShareButtonProps) {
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
      <Button variant="outline" onClick={() => void share()} className="w-full">
        <Share2 className="h-4 w-4" aria-hidden="true" />
        {label}
      </Button>
      <p role="status" className="text-ink-600 mt-1.5 text-center text-xs empty:hidden">
        {status}
      </p>
    </div>
  );
}
