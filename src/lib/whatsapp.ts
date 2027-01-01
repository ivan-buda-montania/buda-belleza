import type { OrderDetails, QuoteLine } from '../context/quote-store';
import { deliveryOptions } from '../data/delivery';
import { socialLinks } from '../data/social-links';
import type { Product } from '../types/product';
import type { SocialLink } from '../types/social';
import { estimateTotal, excludedNote, lineTotal } from './estimate';
import { formatPrice } from './format';

const whatsappBase =
  socialLinks.find((link) => link.id === 'whatsapp')?.href ?? 'https://wa.me/528331057952';

/** Every prefilled message opens the same way so the team knows the chat came from the site. */
const GREETING = 'Hola Buda Beauty, les escribo desde su tienda en línea.';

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

export function productWhatsappMessage(product: Product) {
  return `${GREETING} Me interesa ${product.name} (clave ${product.sku}). ¿Lo tienen disponible?`;
}

export function missingProductWhatsappMessage(query: string) {
  return `${GREETING} Busqué «${query}» en el catálogo y no lo encontré. ¿Lo manejan?`;
}

/** "Label: value" lines, skipping whatever the shopper left blank. */
function fieldLines(fields: [label: string, value: string][]) {
  return fields.flatMap(([label, value]) => (value.trim() ? [`${label}: ${value.trim()}`] : []));
}

function orderLine(line: QuoteLine) {
  const { product, quantity } = line;
  const total = lineTotal(line);
  const note = product.soldOut
    ? ' · aparece agotado'
    : total === null
      ? ''
      : ` · ${formatPrice(total)}`;
  return `• ${quantity} × ${product.name} (clave ${product.sku})${note}`;
}

export function orderWhatsappMessage(lines: QuoteLine[], details: OrderDetails) {
  const estimate = estimateTotal(lines);
  const customer = fieldLines([
    ['Nombre', details.name],
    ['Ciudad', details.city],
    ['Entrega', deliveryOptions.find(({ value }) => value === details.delivery)?.message ?? ''],
  ]);
  return [
    `${GREETING} Este es mi pedido; me gustaría confirmar precios y existencias:`,
    '',
    ...lines.map(orderLine),
    ...(estimate
      ? [
          '',
          `Total estimado: ${formatPrice(estimate.total)} (por confirmar)`,
          ...(estimate.excluded > 0 ? [excludedNote(estimate.excluded)] : []),
        ]
      : []),
    ...(customer.length > 0 ? ['', ...customer] : []),
  ].join('\n');
}

/** From the staff to a customer, whose number the panel does not know: WhatsApp asks for it. */
export function chargeWhatsappHref(folio: string, amount: number, time: string, link: string) {
  const message = `Hola, este es el cobro de tu pedido ${folio} en Buda Beauty: ${formatPrice(amount)}. Puedes pagarlo con CoDi hasta las ${time}: ${link}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function paymentHelpMessage(folio?: string) {
  return `${GREETING} Necesito ayuda con el pago de mi pedido${folio ? ` ${folio}` : ''}.`;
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
