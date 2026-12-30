import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { resolveLines } from '../data/products';
import {
  DELIVERY_METHODS,
  DETAILS_STORAGE_KEY,
  EMPTY_DETAILS,
  MAX_ORDERS,
  MAX_QUANTITY,
  ORDERS_STORAGE_KEY,
  QUOTE_STORAGE_KEY,
  QuoteContext,
  type OrderDetails,
  type PastOrder,
  type QuoteLine,
} from './quote-store';
import { createFolio } from '../lib/folio';
import { saveOrder, savesOrders, track } from '../lib/track';
import type { Product } from '../types/product';

const SAME_ORDER_MS = 60 * 60 * 1000;

interface StoredLine {
  id: string;
  quantity: number;
}

function readStorage<T>(key: string, parse: (value: unknown) => T, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? parse(JSON.parse(raw)) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable (private mode): the list just won't persist */
  }
}

const toStored = (lines: QuoteLine[]): StoredLine[] =>
  lines.map(({ product, quantity }) => ({ id: product.id, quantity }));

const parseLines = (value: unknown) => resolveLines(value as StoredLine[]);

const parseOrders = (value: unknown): PastOrder[] =>
  (value as { at: string; lines: StoredLine[] }[])
    .map(({ at, lines }) => ({ at, lines: resolveLines(lines) }))
    .filter((order) => order.lines.length > 0);

/** Same products and quantities, in any order. */
const signature = (lines: QuoteLine[]) =>
  toStored(lines)
    .map(({ id, quantity }) => `${id}:${quantity}`)
    .sort()
    .join();

function parseDetails(value: unknown): OrderDetails {
  const stored = value as Partial<OrderDetails>;
  return {
    name: typeof stored.name === 'string' ? stored.name : '',
    city: typeof stored.city === 'string' ? stored.city : '',
    delivery: DELIVERY_METHODS.includes(stored.delivery) ? (stored.delivery ?? '') : '',
  };
}

/**
 * The shopper's list. It is a request, not a checkout: it lives in this browser and
 * reaches the store as a WhatsApp message.
 */
export function QuoteProvider({ children }: { children: ReactNode }) {
  // Empty at first, as the server writes it; what this browser remembers arrives right after.
  const [lines, setLines] = useState<QuoteLine[]>([]);
  const [details, setAllDetails] = useState<OrderDetails>(EMPTY_DETAILS);
  const [sent, setSent] = useState<PastOrder[]>([]);
  const [isRestored, setIsRestored] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  // Before the browser paints, so the list never appears to be empty.
  useLayoutEffect(() => {
    setLines(readStorage(QUOTE_STORAGE_KEY, parseLines, []));
    setAllDetails(readStorage(DETAILS_STORAGE_KEY, parseDetails, EMPTY_DETAILS));
    setSent(readStorage(ORDERS_STORAGE_KEY, parseOrders, []));
    setIsRestored(true);
  }, []);

  useEffect(() => {
    if (isRestored) writeStorage(QUOTE_STORAGE_KEY, toStored(lines));
  }, [isRestored, lines]);

  useEffect(() => {
    if (isRestored) writeStorage(DETAILS_STORAGE_KEY, details);
  }, [isRestored, details]);

  const add = useCallback((product: Product) => {
    track({ type: 'add' });
    setLines((current) =>
      current.some((line) => line.product.id === product.id)
        ? current
        : [...current, { product, quantity: 1 }],
    );
  }, []);

  const addLines = useCallback((added: QuoteLine[]) => {
    track({ type: 'add' });
    setLines((current) => {
      const next = new Map(current.map((line) => [line.product.id, line]));
      for (const line of added) next.set(line.product.id, line);
      return [...next.values()];
    });
  }, []);

  const placed = useRef<{ key: string; at: number; folio: string }>(undefined);
  const placeOrder = useCallback(() => {
    const now = new Date();
    if (savesOrders) {
      // Tapping again, e.g. after coming back from WhatsApp, is still the same order.
      const key = JSON.stringify([signature(lines), details]);
      const last = placed.current;
      const again = last?.key === key && now.getTime() - last.at < SAME_ORDER_MS;
      const folio = again ? last.folio : createFolio(now);
      placed.current = { key, at: now.getTime(), folio };
      saveOrder(folio, lines, details);
    }

    const order: PastOrder = { at: now.toISOString(), lines };
    const others = sent.filter((past) => signature(past.lines) !== signature(lines));
    const next = [order, ...others].slice(0, MAX_ORDERS);
    setSent(next);
    // Written here, not in an effect: the browser may leave for WhatsApp right after the tap.
    writeStorage(
      ORDERS_STORAGE_KEY,
      next.map((past) => ({ at: past.at, lines: toStored(past.lines) })),
    );
  }, [lines, details, sent]);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setLines((current) =>
      quantity <= 0
        ? current.filter((line) => line.product.id !== productId)
        : current.map((line) =>
            line.product.id === productId
              ? { ...line, quantity: Math.min(MAX_QUANTITY, quantity) }
              : line,
          ),
    );
  }, []);

  const setDetails = useCallback(
    (changes: Partial<OrderDetails>) => setAllDetails((current) => ({ ...current, ...changes })),
    [],
  );
  const clear = useCallback(() => setLines([]), []);
  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  const value = useMemo(
    () => ({
      lines,
      itemCount: lines.length,
      totalUnits: lines.reduce((sum, line) => sum + line.quantity, 0),
      details,
      isOpen,
      orders: sent.filter((past) => signature(past.lines) !== signature(lines)),
      lastOrder: isRestored ? (sent[0] ?? null) : undefined,
      add,
      addLines,
      placeOrder,
      setQuantity,
      setDetails,
      clear,
      open,
      close,
    }),
    [
      lines,
      details,
      sent,
      isRestored,
      isOpen,
      add,
      addLines,
      placeOrder,
      setQuantity,
      setDetails,
      clear,
      open,
      close,
    ],
  );

  return <QuoteContext.Provider value={value}>{children}</QuoteContext.Provider>;
}
