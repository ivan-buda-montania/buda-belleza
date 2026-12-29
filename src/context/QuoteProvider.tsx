import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { products } from '../data/products';
import {
  DETAILS_STORAGE_KEY,
  EMPTY_DETAILS,
  MAX_QUANTITY,
  QUOTE_STORAGE_KEY,
  QuoteContext,
  type OrderDetails,
  type QuoteLine,
} from './quote-store';
import type { Product } from '../types/product';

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

const parseLines = (value: unknown): QuoteLine[] =>
  (value as StoredLine[]).flatMap((line) => {
    const product = products.find((candidate) => candidate.id === line.id);
    const quantity = Math.min(MAX_QUANTITY, Math.max(1, Math.trunc(line.quantity) || 1));
    return product ? [{ product, quantity }] : [];
  });

function parseDetails(value: unknown): OrderDetails {
  const stored = value as Partial<OrderDetails>;
  return {
    name: typeof stored.name === 'string' ? stored.name : '',
    city: typeof stored.city === 'string' ? stored.city : '',
    delivery: stored.delivery === 'pickup' || stored.delivery === 'shipping' ? stored.delivery : '',
  };
}

/**
 * The shopper's list. It is a request, not a checkout: it lives in this browser and
 * reaches the store as a WhatsApp message.
 */
export function QuoteProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<QuoteLine[]>(() =>
    readStorage(QUOTE_STORAGE_KEY, parseLines, []),
  );
  const [details, setAllDetails] = useState<OrderDetails>(() =>
    readStorage(DETAILS_STORAGE_KEY, parseDetails, EMPTY_DETAILS),
  );
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const stored: StoredLine[] = lines.map(({ product, quantity }) => ({
      id: product.id,
      quantity,
    }));
    writeStorage(QUOTE_STORAGE_KEY, stored);
  }, [lines]);

  useEffect(() => writeStorage(DETAILS_STORAGE_KEY, details), [details]);

  const add = useCallback((product: Product) => {
    setLines((current) =>
      current.some((line) => line.product.id === product.id)
        ? current
        : [...current, { product, quantity: 1 }],
    );
  }, []);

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
      add,
      setQuantity,
      setDetails,
      clear,
      open,
      close,
    }),
    [lines, details, isOpen, add, setQuantity, setDetails, clear, open, close],
  );

  return <QuoteContext.Provider value={value}>{children}</QuoteContext.Provider>;
}
