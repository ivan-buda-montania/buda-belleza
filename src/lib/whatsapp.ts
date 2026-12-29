import type { OrderDetails, QuoteLine } from '../context/quote-store';
import { branch } from '../data/business';
import { socialLinks } from '../data/social-links';
import type { SocialLink } from '../types/social';

const whatsappBase =
  socialLinks.find((link) => link.id === 'whatsapp')?.href ?? 'https://wa.me/525543218800';

/** Every prefilled message opens the same way so the team knows the chat came from the site. */
const GREETING = 'Hola Buda Belleza, les escribo desde su tienda en línea.';

export function buildWhatsappHref(message: string) {
  return `${whatsappBase}?text=${encodeURIComponent(message)}`;
}

/** Prefilled messages, one per entry point, so each chat starts with its context. */
export const whatsappMessages = {
  general: `${GREETING} Me gustaría recibir información sobre sus productos y precios.`,
  wholesale: `${GREETING} Quiero información sobre precios de mayoreo.`,
} as const;

/** WhatsApp opens with the general prefilled message; the other networks open their profile. */
export function socialLinkHref(link: SocialLink) {
  return link.id === 'whatsapp' ? buildWhatsappHref(whatsappMessages.general) : link.href;
}

export function categoryWhatsappMessage(categoryName: string) {
  return `${GREETING} Busco un producto de ${categoryName} y me gustaría que me ayuden.`;
}

export function missingProductWhatsappMessage(query: string) {
  return `${GREETING} Busqué «${query}» en el catálogo y no lo encontré. ¿Lo manejan?`;
}

/** "Label: value" lines, skipping whatever the shopper left blank. */
function fieldLines(fields: [label: string, value: string][]) {
  return fields.flatMap(([label, value]) => (value.trim() ? [`${label}: ${value.trim()}`] : []));
}

const deliveryLabels: Record<OrderDetails['delivery'], string> = {
  '': '',
  pickup: `Recoger en sucursal (${branch.city})`,
  shipping: 'Envío a domicilio',
};

export function orderWhatsappMessage(lines: QuoteLine[], details: OrderDetails) {
  const customer = fieldLines([
    ['Nombre', details.name],
    ['Ciudad', details.city],
    ['Entrega', deliveryLabels[details.delivery]],
  ]);
  return [
    `${GREETING} Este es mi pedido; me gustaría confirmar precios y existencias:`,
    '',
    ...lines.map((line) => `• ${line.quantity} × ${line.product.name} (clave ${line.product.sku})`),
    ...(customer.length > 0 ? ['', ...customer] : []),
  ].join('\n');
}

export interface ContactRequest {
  nombre: string;
  negocio: string;
  motivo: string;
  mensaje: string;
}

export function contactWhatsappMessage(request: ContactRequest) {
  return [
    GREETING,
    '',
    ...fieldLines([
      ['Nombre', request.nombre],
      ['Negocio', request.negocio],
      ['Motivo', request.motivo],
    ]),
    '',
    request.mensaje.trim(),
  ].join('\n');
}

export interface WholesaleRequest {
  nombre: string;
  negocio: string;
  ciudad: string;
  giro: string;
  interes: string;
}

export function wholesaleWhatsappMessage(request: WholesaleRequest) {
  return [
    `${GREETING} Quiero comprar a precio de mayoreo.`,
    '',
    ...fieldLines([
      ['Nombre', request.nombre],
      ['Negocio', request.negocio],
      ['Ciudad', request.ciudad],
      ['Giro', request.giro],
      ['Me interesa', request.interes],
    ]),
  ].join('\n');
}
