import { branch, SHOP_NAME, STORE_NAME } from './business';

export interface LegalSection {
  heading: string;
  body: string[];
}

export interface LegalDocument {
  slug: string;
  title: string;
  eyebrow: string;
  summary: string;
  updated: string;
  sections: LegalSection[];
}

export const legalDocuments: LegalDocument[] = [
  {
    slug: 'aviso-de-privacidad',
    title: 'Aviso de privacidad',
    eyebrow: 'Legal',
    summary:
      'Cómo Buda Belleza S.A. de C.V. recaba, usa y protege los datos personales de sus clientes.',
    updated: '30 de diciembre de 2026',
    sections: [
      {
        heading: 'Responsable',
        body: [
          `Buda Belleza S.A. de C.V., con domicilio en ${branch.address}, es responsable del tratamiento de tus datos personales conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.`,
        ],
      },
      {
        heading: 'Datos que recabamos',
        body: [
          'Cuando nos escribes por WhatsApp recibimos tu número de teléfono y los datos que decidas compartir: nombre, ciudad, negocio y los productos que te interesan. Los formularios de contacto y mayoreo solo preparan ese mensaje: no lo guardan en un servidor.',
          'Cuando tocas «Pedir por WhatsApp» guardamos tu pedido: los productos y, si los escribiste, tu nombre, tu ciudad y la forma de entrega. Lo conservamos 12 meses para atenderlo y darle seguimiento; después se elimina automáticamente, y unas semanas más tarde también de los respaldos. Puedes pedirnos que lo eliminemos antes. Se guarda en servidores de Amazon Web Services en Estados Unidos, que solo lo almacena por nuestra cuenta.',
          'También contamos cuántas búsquedas, productos añadidos y toques a WhatsApp hay en el sitio, y qué se busca, sin identificarte.',
          'Tu lista de productos, tus pedidos anteriores, tu nombre y tu ciudad se conservan en tu propio navegador para que no tengas que escribirlos de nuevo.',
          'Solo si solicitas factura o crédito te pediremos RFC, datos fiscales o referencias comerciales. No recabamos datos personales sensibles.',
        ],
      },
      {
        heading: 'Finalidades',
        body: [
          'Finalidades primarias: responder tu mensaje, confirmar precios y existencias, entregar tu pedido, emitir facturas CFDI y evaluar solicitudes de crédito.',
          'Finalidades secundarias: enviarte novedades y promociones. Puedes oponerte a estas últimas en cualquier momento.',
        ],
      },
      {
        heading: 'Transferencias',
        body: [
          'Compartimos datos de entrega con las empresas de paquetería que transportan tu pedido y datos fiscales con el SAT para el timbrado de comprobantes. No vendemos ni cedemos tus datos con fines comerciales a terceros.',
        ],
      },
      {
        heading: 'Derechos ARCO',
        body: [
          'Puedes solicitar el acceso, rectificación, cancelación u oposición al tratamiento de tus datos escribiéndonos por WhatsApp al +52 833 105 7952 o en nuestra sucursal. Respondemos en un plazo máximo de 20 días hábiles.',
        ],
      },
      {
        heading: 'Cambios al aviso',
        body: [
          'Cualquier modificación se publicará en esta página con su fecha de actualización. Te recomendamos revisarla periódicamente.',
        ],
      },
    ],
  },
  {
    slug: 'terminos-de-venta',
    title: 'Términos de venta',
    eyebrow: 'Legal',
    summary: `Condiciones comerciales aplicables a las compras en ${STORE_NAME}, la tienda en línea de ${SHOP_NAME}.`,
    updated: '30 de diciembre de 2026',
    sections: [
      {
        heading: 'Quién puede comprar',
        body: [
          'Cualquier persona o negocio puede comprar. No se requiere RFC ni una cuenta; los datos fiscales solo se piden para facturar.',
        ],
      },
      {
        heading: 'Precios',
        body: [
          'Los precios del sitio son de menudeo, en pesos mexicanos, y el total de tu lista es un estimado. La lista que envías es una solicitud, no una compra: el precio, las existencias y el costo de envío son los que te confirmemos por WhatsApp.',
          'El precio de mayoreo se acuerda en cada pedido según los productos y cantidades.',
        ],
      },
      {
        heading: 'Pago y crédito',
        body: [
          'Las formas de pago se confirman por WhatsApp al cerrar tu pedido. Manejamos crédito a 30 días, sujeto a revisión.',
        ],
      },
      {
        heading: 'Facturación',
        body: [
          'Emitimos factura electrónica CFDI con los datos fiscales que nos proporciones. Solicítala antes de confirmar el pedido.',
        ],
      },
      {
        heading: 'Devoluciones y garantías',
        body: [
          'Aceptamos devolución de producto sellado, en su empaque original y sin etiquetas de precio, dentro de los 15 días naturales posteriores a la entrega. No se aceptan devoluciones de producto abierto, refrigerado o de temporada liquidada.',
          'El producto con defecto de fábrica se reemplaza sin costo dentro de la vigencia de su garantía. El equipo eléctrico se atiende por el centro de servicio autorizado de cada marca.',
        ],
      },
      {
        heading: 'Uso de marcas',
        body: [
          'La compra de producto no otorga licencia sobre las marcas que distribuimos. El uso de logotipos e imágenes de marca en tu publicidad requiere autorización escrita del titular correspondiente.',
        ],
      },
    ],
  },
  {
    slug: 'politica-de-envios',
    title: 'Política de envíos',
    eyebrow: 'Legal',
    summary: 'Tiempos, costos, recolección y qué hacer si tu pedido llega incompleto o dañado.',
    updated: '30 de diciembre de 2026',
    sections: [
      {
        heading: 'Tiempos de entrega',
        body: [
          'El tiempo de entrega depende de tu ciudad y de las existencias. Te lo confirmamos por WhatsApp junto con tu pedido.',
        ],
      },
      {
        heading: 'Costos',
        body: [
          'El envío es gratis en pedidos desde $6,000 MXN. Por debajo de ese monto te confirmamos el costo antes de que pagues.',
        ],
      },
      {
        heading: 'Recolección en sucursal',
        body: [
          `Puedes recoger sin costo en ${SHOP_NAME}, ${branch.address}. Espera nuestra confirmación por WhatsApp antes de pasar.`,
        ],
      },
      {
        heading: 'Pedido incompleto o dañado',
        body: [
          'Revisa tu pedido al momento de recibirlo. Reporta faltantes o daño de transporte dentro de las 48 horas siguientes a la entrega, con fotografía del empaque y del comprobante, por WhatsApp.',
          'Reemplazamos la pieza afectada sin costo en el siguiente envío programado o la abonamos a tu cuenta, según prefieras.',
        ],
      },
    ],
  },
];

export function getLegalDocument(slug: string) {
  return legalDocuments.find((document) => document.slug === slug);
}
