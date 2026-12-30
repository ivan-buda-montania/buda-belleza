import { SHOP_NAME, STORE_NAME } from './business.ts';

/** Name and summary of each legal page. Apart from the texts, which are long and rarely read. */
export const legalPages = {
  'aviso-de-privacidad': {
    title: 'Aviso de privacidad',
    summary:
      'Cómo Buda Belleza S.A. de C.V. recaba, usa y protege los datos personales de sus clientes.',
  },
  'terminos-de-venta': {
    title: 'Términos de venta',
    summary: `Condiciones comerciales aplicables a las compras en ${STORE_NAME}, la tienda en línea de ${SHOP_NAME}.`,
  },
  'politica-de-envios': {
    title: 'Política de envíos',
    summary: 'Tiempos, costos, recolección y qué hacer si tu pedido llega incompleto o dañado.',
  },
} as const;

export type LegalSlug = keyof typeof legalPages;
