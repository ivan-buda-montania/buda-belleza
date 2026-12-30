import { formatPrice } from '../lib/format';
import type { Faq, Testimonial } from '../types/institutional';
import {
  branch,
  branchHoursShort,
  CREDIT_DAYS,
  FREE_SHIPPING_MXN,
  SHOP_NAME,
  STORE_NAME,
} from './business';

/** Real, attributable quotes only. The home page hides the section while this is empty. */
export const testimonials: Testimonial[] = [];

export const orderSteps = [
  {
    title: 'Arma tu lista',
    description: 'Busca por producto, marca o tono y toca «Añadir».',
  },
  {
    title: 'Envíala por WhatsApp',
    description: 'El mensaje se escribe solo, con claves y cantidades.',
  },
  {
    title: 'Confirma y recibe',
    description: `Te confirmamos precio y existencias. Recoges en ${branch.city} o te lo enviamos.`,
  },
] as const;

export const faqs: Faq[] = [
  {
    id: 'faq-coco',
    question: `¿${STORE_NAME} y ${SHOP_NAME} son lo mismo?`,
    answer: `Sí. ${SHOP_NAME} es nuestro local en ${branch.city} y ${STORE_NAME} es su tienda en línea, con la misma dirección, teléfono y WhatsApp.`,
  },
  {
    id: 'faq-quien',
    question: '¿Quién puede comprar?',
    answer:
      'Todos: salones, barberías, profesionales independientes y público en general. No necesitas RFC ni abrir una cuenta para pedir.',
  },
  {
    id: 'faq-mayoreo',
    question: '¿Cómo consigo precio de mayoreo?',
    answer:
      'Envíanos tu lista por WhatsApp con las cantidades que necesitas. El precio de mayoreo se acuerda contigo en el mismo chat.',
  },
  {
    id: 'faq-envio',
    question: '¿Cuánto cuesta el envío?',
    answer: `El envío es gratis en pedidos desde ${formatPrice(FREE_SHIPPING_MXN)}. Para montos menores te confirmamos el costo por WhatsApp antes de que pagues.`,
  },
  {
    id: 'faq-recoger',
    question: '¿Puedo recoger mi pedido?',
    answer: `Sí, en ${SHOP_NAME}, ${branch.address}. Horario: ${branchHoursShort}. Espera nuestra confirmación antes de pasar.`,
  },
  {
    id: 'faq-credito',
    question: '¿Manejan crédito?',
    answer: `Sí, manejamos crédito a ${CREDIT_DAYS} días. Pregúntanos por las condiciones en WhatsApp.`,
  },
  {
    id: 'faq-factura',
    question: '¿Facturan?',
    answer:
      'Sí, emitimos factura electrónica CFDI. Solo en ese caso te pediremos tus datos fiscales.',
  },
];
