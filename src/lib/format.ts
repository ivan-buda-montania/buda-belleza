const currencyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  // $6,000 but $129.50, never $129.5.
  trailingZeroDisplay: 'stripIfInteger',
});

const dateFormatter = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' });

/** "29 de diciembre". */
export function formatDate(iso: string) {
  return dateFormatter.format(new Date(iso));
}

const timeFormatter = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' });

/** "5:30 p.m." */
export function formatTime(iso: string) {
  return timeFormatter.format(new Date(iso));
}

const integerFormatter = new Intl.NumberFormat('es-MX');

export function formatPrice(amount: number) {
  return currencyFormatter.format(amount);
}

export function formatInteger(amount: number) {
  return integerFormatter.format(amount);
}

/** "1 producto" / "1,234 productos". */
export function formatPieceCount(count: number) {
  return `${formatInteger(count)} ${count === 1 ? 'pieza' : 'piezas'}`;
}

export function formatProductCount(count: number) {
  return `${formatInteger(count)} ${count === 1 ? 'producto' : 'productos'}`;
}
