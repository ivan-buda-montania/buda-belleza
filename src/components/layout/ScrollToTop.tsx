import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/** Restores the top of the document on navigation — unless the URL targets an anchor. */
export function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const isFirst = useRef(true);

  useEffect(() => {
    const first = isFirst.current;
    isFirst.current = false;
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ block: 'start' });
        return;
      }
    }
    // The page the shopper arrived at may already be scrolled: the server wrote it.
    if (first) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, hash]);

  return null;
}
