import { branch, LOCAL_DELIVERY } from './business';

/**
 * Ways to receive an order. Local cost and days are not published yet: until the owner confirms
 * them, each option only promises what the store already does.
 */
export const deliveryOptions = [
  {
    value: 'pickup',
    label: `Recoger en ${branch.city}`,
    detail: 'Sin costo. Te avisamos por WhatsApp cuando esté listo.',
    /** As written in the WhatsApp message. */
    message: `Recoger en sucursal (${branch.city})`,
  },
  {
    value: 'local',
    label: `Entrega en ${LOCAL_DELIVERY}`,
    detail: 'Te confirmamos costo y día antes de que pagues.',
    message: `Entrega local (${LOCAL_DELIVERY})`,
  },
  {
    value: 'shipping',
    label: 'Envío a otra ciudad',
    detail: 'Lo cotizamos por WhatsApp antes de que pagues.',
    message: 'Envío a otra ciudad',
  },
] as const;
