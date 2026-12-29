import { useEffect } from 'react';
import { track } from '../../lib/track';

/** Counts taps on any WhatsApp link of the store. */
export function WhatsappTaps() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.('a[href^="https://wa.me/"]')) track({ type: 'whatsapp' });
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  return null;
}
