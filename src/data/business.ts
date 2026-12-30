import type { Branch } from '../types/institutional.ts';

/**
 * Facts confirmed by the owner. Every page reads them from here; do not add claims
 * (client counts, coverage, delivery times, discounts) that nobody has confirmed.
 */

/** The online store. */
export const STORE_NAME = 'Buda Beauty';
/** The physical shop, spelled as on its Google profile. Same address and contact as the store. */
export const SHOP_NAME = 'Distribuidora de Belleza Coco';

export const YEARS_IN_BUSINESS = 18;
export const CREDIT_DAYS = 30;
/** Free-shipping threshold, in MXN. */
export const FREE_SHIPPING_MXN = 6000;

/** Where the store delivers. Shipping anywhere else is quoted on WhatsApp. */
export const LOCAL_DELIVERY = 'Tampico, Ciudad Madero y Altamira';

export const PHONE = { label: '+52 833 105 7952', href: 'tel:+528331057952' } as const;

export const branch: Branch = {
  city: 'Ciudad Madero',
  state: 'Tamaulipas',
  street: 'Benito Juárez 105A Sur',
  neighborhood: 'Zona Centro',
  postalCode: '89400',
  address: 'Benito Juárez 105A Sur, Zona Centro, 89400 Ciudad Madero, Tamaulipas',
  hours: [
    {
      days: 'Lunes a sábado',
      time: '9:00 a 19:00',
      schema: {
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        opens: '09:00',
        closes: '19:00',
      },
    },
    {
      days: 'Domingo',
      time: '12:00 a 17:00',
      schema: { dayOfWeek: ['Sunday'], opens: '12:00', closes: '17:00' },
    },
  ],
};

export const branchHoursShort = 'Lun a sáb 9:00–19:00 · Dom 12:00–17:00';
