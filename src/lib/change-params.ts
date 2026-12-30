import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Changes what the address says after "?", without a new step for the back button.
 * Starts from the address itself: what the page remembers of it can be a tap behind, because on a
 * slow phone the page is still being written when the next tap arrives.
 */
export function useChangeParams() {
  const [, setParams] = useSearchParams();
  return useCallback(
    (change: (params: URLSearchParams) => void) => {
      const next = new URLSearchParams(window.location.search);
      change(next);
      setParams(next, { replace: true });
    },
    [setParams],
  );
}
