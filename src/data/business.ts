import type { Branch } from '../types/institutional';

/**
 * Facts confirmed by the owner. Every page reads them from here; do not add claims
 * (client counts, coverage, delivery times, discounts) that nobody has confirmed.
 */
export const YEARS_IN_BUSINESS = 18;
export const CREDIT_DAYS = 30;
/** Free-shipping threshold, in MXN. */
export const FREE_SHIPPING_MXN = 6000;

export const PHONE = { label: '+52 833 105 7952', href: 'tel:+528331057952' } as const;

export const branch: Branch = {
  city: 'Ciudad Madero',
  state: 'Tamaulipas',
  address: 'Primero de Mayo, 89400 Ciudad Madero, Tamaulipas',
  hours: [
    { days: 'Lunes a viernes', time: '9:30 a 19:00' },
    { days: 'Sábado', time: '9:00 a 19:00' },
    { days: 'Domingo', time: 'Cerrado' },
  ],
};

export const branchHoursShort = 'Lun a vie 9:30–19:00 · Sáb 9:00–19:00 · Dom cerrado';
