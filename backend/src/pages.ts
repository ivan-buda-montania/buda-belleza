/**
 * Every page of the store as it leaves the server: its content, title, description and photo are
 * in the HTML, so search engines, WhatsApp and slow phones do not wait for the site's code.
 */
import type { CatalogFile } from '../../src/types/product.ts';
import { displayName } from '../../src/lib/display-name.ts';
import { FACETS } from '../../src/lib/facets.ts';
import { SITE_URL } from '../../src/lib/links.ts';
import { describePage, publicPaths, type PageHead } from '../../src/lib/page-head.ts';

export interface PageResponse {
  status: 200 | 301 | 404;
  html: string;
  /** Where a 301 sends the visitor: always a path of this site. */
  location?: string;
}

/** Writes the content of a page of the site (src/entry-server.tsx); `url` may have a query. */
export type RenderSite = (url: string, catalog: CatalogFile) => string;

/** The parts of an address that change what a page shows. CloudFront ignores any other. */
export const PAGE_QUERY = ['q', 'cat', 'tag', 'orden', 'p', ...FACETS.map(({ key }) => key)];

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Google rejects a Product without a price or reviews, so it appears only once staff publish the
 * price. The store and the site itself are already in index.html (src/data/structured-data.ts).
 */
function structuredData({ product, trail, path }: PageHead, brand?: string) {
  const url = SITE_URL + path;
  const items = [
    ...(trail
      ? [
          {
            '@type': 'BreadcrumbList',
            itemListElement: trail.map((step, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: step.name,
              item: SITE_URL + step.path,
            })),
          },
        ]
      : []),
    ...(product?.price !== undefined
      ? [
          {
            '@type': 'Product',
            name: displayName(product),
            sku: product.id,
            url,
            ...(brand && { brand: { '@type': 'Brand', name: brand } }),
            ...(product.image && { image: SITE_URL + product.image }),
            ...(product.description && { description: product.description }),
            offers: {
              '@type': 'Offer',
              price: product.price,
              priceCurrency: 'MXN',
              availability: `https://schema.org/${product.soldOut ? 'OutOfStock' : 'InStock'}`,
              url,
            },
          },
        ]
      : []),
  ];
  if (items.length === 0) return [];
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': items });
  return [`<script type="application/ld+json">${inScript(json)}</script>`];
}

const meta = (key: 'name' | 'property', name: string, content: string) =>
  `<meta ${key}="${name}" content="${escapeHtml(content)}" />`;

/** The tags of index.html that every page replaces with its own. */
const REPLACED = [
  /<title>[^<]*<\/title>\s*/,
  /<meta\s+name="description"[^>]*>\s*/,
  /<link\s+rel="canonical"[^>]*>\s*/,
  /<meta\s+property="og:(?:type|title|description)"[^>]*>\s*/g,
];

function headTags(head: PageHead, catalog: CatalogFile) {
  const { title, description, path, status, product } = head;
  const url = path && SITE_URL + path;
  const brand = catalog.brands.find(({ id }) => id === product?.brandId)?.name;
  return [
    `<title>${escapeHtml(title)}</title>`,
    meta('name', 'description', description),
    ...(url ? [`<link rel="canonical" href="${escapeHtml(url)}" />`] : []),
    ...(status === 404 || !path ? [meta('name', 'robots', 'noindex')] : []),
    meta('property', 'og:type', product ? 'product' : 'website'),
    meta('property', 'og:title', product ? displayName(product) : title),
    meta('property', 'og:description', description),
    ...(url ? [meta('property', 'og:url', url)] : []),
    ...(product?.image ? [meta('property', 'og:image', SITE_URL + product.image)] : []),
    ...structuredData(head, brand),
  ].join('\n');
}

/** `json` inside a script element, which "<" could otherwise close. */
const inScript = (json: string) => json.replace(/</g, '\\u003c');

const EMPTY_ROOT = '<div id="root"></div>';
/** Unneeded once the catalog travels in the page. */
const CATALOG_PRELOAD = /<link\s[^>]*href="[^"]*\/catalog\/catalog\.json"[^>]*>\s*/;

/** The page's content and the catalog it was written with, for the app to take over. */
function writeContent(shell: string, catalog: CatalogFile, url: string, render: RenderSite) {
  let content: string;
  try {
    content = render(url, catalog);
  } catch (error) {
    // The app can still write the page by itself.
    console.error(error);
    return shell;
  }
  const data = `<script type="application/json" id="catalog">${inScript(JSON.stringify(catalog))}</script>`;
  return shell
    .replace(CATALOG_PRELOAD, '')
    .replace(EMPTY_ROOT, () => `<div id="root">${content}</div>\n${data}`);
}

/**
 * `shell` is the site's index.html; the app starts from it on every page. `url` is the address
 * asked for, with its query.
 */
export function renderPage(
  shell: string,
  catalog: CatalogFile | null,
  url: string,
  render: RenderSite,
): PageResponse {
  const [pathname, query = ''] = url.split(/\?(.*)/s);
  if (/^\/admin\/?$/.test(pathname)) {
    const noindex = `${meta('name', 'robots', 'noindex')}\n</head>`;
    return { status: 200, html: shell.replace('</head>', () => noindex) };
  }
  // Without a catalog the app still works, only without its own title.
  if (!catalog) return { status: 200, html: shell };

  // The address of a dye line before each had its own page.
  const line = pathname === '/tonos' && new URLSearchParams(query).get('marca');
  const head = describePage(line ? `/tonos/${line}` : pathname, catalog);
  // Old product names, trailing slashes: one address per page.
  if (head.path && head.path !== pathname) {
    const location = head.path + (query && !line ? `?${query}` : '');
    return { status: 301, html: '', location };
  }

  const written = writeContent(shell, catalog, url, render);
  const clean = REPLACED.reduce((html, pattern) => html.replace(pattern, ''), written);
  return {
    status: head.status,
    html: clean.replace('</head>', () => `${headTags(head, catalog)}\n</head>`),
  };
}

export function renderSitemap(catalog: CatalogFile) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...publicPaths(catalog).map((path) => `<url><loc>${escapeHtml(SITE_URL + path)}</loc></url>`),
    '</urlset>',
  ].join('\n');
}
