const currencyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  // $6,000 but $129.50, never $129.5.
  trailingZeroDisplay: 'stripIfInteger',
});

const integerFormatter = new Intl.NumberFormat('es-MX');

export function formatPrice(amount: number) {
  return currencyFormatter.format(amount);
}

export function formatInteger(amount: number) {
  return integerFormatter.format(amount);
}

/** "1 producto" / "1,234 productos". */
export function formatProductCount(count: number) {
  return `${formatInteger(count)} ${count === 1 ? 'producto' : 'productos'}`;
}
