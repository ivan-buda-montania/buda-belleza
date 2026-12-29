/**
 * What WhatsApp and Google read. They don't run the site's code, so product pages leave the
 * server with their own title, photo and price already in the HTML.
 */
import type { CatalogFile, CatalogProduct } from '../../src/types/product.ts';
import { productPath, SITE_URL } from '../../src/lib/links.ts';

export interface ProductPage {
  status: number;
  html: string;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  trailingZeroDisplay: 'stripIfInteger',
});

function structuredData(product: CatalogProduct, url: string, brand?: string) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.id,
    url,
    ...(brand && { brand: { '@type': 'Brand', name: brand } }),
    ...(product.image && { image: `${SITE_URL}${product.image}` }),
    ...(product.price !== undefined && {
      offers: {
        '@type': 'Offer',
        price: product.price,
        priceCurrency: 'MXN',
        availability: `https://schema.org/${product.soldOut ? 'OutOfStock' : 'InStock'}`,
        url,
      },
    }),
  };
  // "<" could otherwise close the script element.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/** `shell` is the site's index.html; the app starts from it as on any other page. */
export function renderProductPage(
  shell: string,
  catalog: CatalogFile | null,
  path: string,
): ProductPage {
  // Without a catalog the app still works, only without a preview.
  if (!catalog) return { status: 200, html: shell };

  let id = path.split('/')[2] ?? '';
  try {
    id = decodeURIComponent(id);
  } catch {
    /* Malformed address: no product will match it. */
  }
  const product = catalog.products.find((candidate) => candidate.id === id);
  if (!product) {
    return {
      status: 404,
      html: shell.replace('</head>', () => '<meta name="robots" content="noindex" />\n</head>'),
    };
  }

  const brand = catalog.brands.find(({ id: brandId }) => brandId === product.brandId)?.name;
  const url = `${SITE_URL}${productPath(product)}`;
  const title = `${product.name} — Buda Belleza`;
  const description = [
    product.soldOut
      ? 'Agotado por ahora'
      : product.price !== undefined && `${money.format(product.price)} (precio por confirmar)`,
    brand,
    `Clave ${product.id}`,
    'Pídelo por WhatsApp',
  ]
    .filter(Boolean)
    .join(' · ');

  const drop = [
    /<title>[^<]*<\/title>\s*/,
    /<meta\s+name="description"[^>]*>\s*/,
    /<link\s+rel="canonical"[^>]*>\s*/,
    /<meta\s+property="og:(?:type|title|description)"[^>]*>\s*/g,
  ];
  const meta = (key: 'name' | 'property', name: string, content: string) =>
    `<meta ${key}="${name}" content="${escapeHtml(content)}" />`;
  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    meta('name', 'description', description),
    meta('property', 'og:type', 'product'),
    meta('property', 'og:title', product.name),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    ...(product.image ? [meta('property', 'og:image', `${SITE_URL}${product.image}`)] : []),
    `<script type="application/ld+json">${structuredData(product, url, brand)}</script>`,
  ].join('\n');

  const clean = drop.reduce((html, pattern) => html.replace(pattern, ''), shell);
  return { status: 200, html: clean.replace('</head>', () => `${tags}\n</head>`) };
}

const PAGES = ['/', '/catalogo', '/tonos', '/marcas', '/mayoristas', '/contacto'];

export function renderSitemap(catalog: CatalogFile) {
  const categories = new Set(catalog.products.map((product) => product.categorySlug));
  const paths = [
    ...PAGES,
    ...[...categories].map((slug) => `/categoria/${slug}`),
    ...catalog.products.map(productPath),
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map((path) => `<url><loc>${escapeHtml(SITE_URL + path)}</loc></url>`),
    '</urlset>',
  ].join('\n');
}
