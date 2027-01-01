import { createContext, useContext } from 'react';
import type { Product } from '../types/product';

export interface QuoteLine {
  product: Product;
  quantity: number;
}

export type DeliveryMethod = 'pickup' | 'local' | 'shipping';
export const DELIVERY_METHODS: readonly unknown[] = ['pickup', 'local', 'shipping'];

/** Optional details the shopper can add to the WhatsApp message. */
export interface OrderDetails {
  name: string;
  city: string;
  delivery: DeliveryMethod | '';
}

/** A list already sent on WhatsApp. */
export interface PastOrder {
  /** ISO instant; also identifies the order. */
  at: string;
  lines: QuoteLine[];
}

export interface QuoteState {
  lines: QuoteLine[];
  itemCount: number;
  totalUnits: number;
  details: OrderDetails;
  isOpen: boolean;
  /** Most recent first, without the one that matches the current list. */
  orders: PastOrder[];
  /** Undefined until this browser's memory is read; null if it has never ordered. */
  lastOrder: PastOrder | null | undefined;
  add: (product: Product) => void;
  /** Adds several products at once; the ones already listed take the new quantity. */
  addLines: (lines: QuoteLine[]) => void;
  /** Call when the list is sent. Saves the order, if this site has a server. */
  placeOrder: () => void;
  /** Zero or less removes the line. */
  setQuantity: (productId: string, quantity: number) => void;
  setDetails: (changes: Partial<OrderDetails>) => void;
  clear: () => void;
  open: () => void;
  close: () => void;
}

export const QuoteContext = createContext<QuoteState | null>(null);

export function useQuote(): QuoteState {
  const context = useContext(QuoteContext);
  if (!context) {
    throw new Error('useQuote debe usarse dentro de <QuoteProvider>');
  }
  return context;
}

export const EMPTY_DETAILS: OrderDetails = { name: '', city: '', delivery: '' };
export const MAX_QUANTITY = 9999;

// v2: product ids became POS codes, so v1 lines no longer resolve.
export const QUOTE_STORAGE_KEY = 'buda-belleza:quote:v2';
export const MAX_ORDERS = 5;
export const ORDERS_STORAGE_KEY = 'buda-belleza:orders:v1';
export const DETAILS_STORAGE_KEY = 'buda-belleza:order-details:v1';
