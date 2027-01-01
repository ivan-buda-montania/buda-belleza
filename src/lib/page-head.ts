/**
 * What each address is: its status, title, description and official address. The server writes it
 * into the HTML and the app keeps it up to date while browsing, so both always agree.
 * Loaded by the backend too: no catalog modules, only the catalog it receives.
 */
import { branch, SHOP_NAME, STORE_NAME } from '../data/business.ts';
import { categoryDefinitions } from '../data/category-definitions.ts';
import { publishedGuides } from '../data/guide-pages.ts';
import { legalPages, type LegalSlug } from '../data/legal-pages.ts';
import type { CatalogFile, CatalogProduct } from '../types/product.ts';
import { displayName } from './display-name.ts';
import { describeKinds } from './facets.ts';
import { productPath } from './links.ts';
import { describeLevels, parseShade } from './shades.ts';

export interface PageHead {
  status: 200 | 404;
  title: string;
  description: string;
  /** The page's only address for search engines. Pages without one stay out of their results. */
  path?: string;
  /** The pages above this one, from the catalog down, ending with itself. */
  trail?: { name: string; path: string }[];
  product?: CatalogProduct;
}

const CATALOG = { name: 'Catálogo', path: '/catalogo' };

const HOME_TITLE = `${STORE_NAME} — Productos de belleza en Ciudad Madero`;
const HOME_DESCRIPTION = `Tienda en línea de ${SHOP_NAME}, en el centro de Ciudad Madero. Tintes, tratamiento capilar, barbería y accesorios. Pide por WhatsApp o visítanos.`;

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  trailingZeroDisplay: 'stripIfInteger',
});

const list = new Intl.ListFormat('es-MX', { type: 'conjunction' });

const page = (path: string, title: string, description: string): PageHead => ({
  status: 200,
  path,
  title: `${title} — ${STORE_NAME}`,
  description,
});

const missing = (title: string): PageHead => ({
  status: 404,
  title: `${title} — ${STORE_NAME}`,
  description: HOME_DESCRIPTION,
});

/** Names of the brands in these products, the largest first. */
function brandNames(catalog: CatalogFile, products: CatalogProduct[], most = 4) {
  const count = (id: string) => products.filter((product) => product.brandId === id).length;
  return catalog.brands
    .map(({ id, name }) => ({ name, count: count(id) }))
    .filter((brand) => brand.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, most)
    .map(({ name }) => name);
}

/** Whole words, for the two lines search engines show. */
function shorten(text: string, most: number) {
  if (text.length <= most) return text;
  return `${text.slice(0, text.lastIndexOf(' ', most)).replace(/[.,;:]$/, '')}…`;
}

const pieces = (count: number) => (count === 1 ? '1 producto' : `${count} productos`);

function categoryHead(slug: string, catalog: CatalogFile): PageHead {
  const category = categoryDefinitions.find((definition) => definition.slug === slug);
  const products = catalog.products.filter((product) => product.categorySlug === slug);
  if (!category || products.length === 0) return missing('Categoría no encontrada');
  const brands = brandNames(catalog, products);
  const path = `/categoria/${slug}`;
  return {
    ...page(
      path,
      `${category.name} en ${branch.city}`,
      [
        `${category.tagline}.`,
        `${pieces(products.length)}${brands.length > 0 ? ` de ${list.format(brands)}` : ''}.`,
        `Pide por WhatsApp o recoge en ${branch.city}.`,
      ].join(' '),
    ),
    trail: [CATALOG, { name: category.name, path }],
  };
}

/** The dyes of a brand that have a page of shades. */
const shadesOf = (catalog: CatalogFile, brandId: string) =>
  catalog.products.filter((product) => product.brandId === brandId && parseShade(product));

const shadesStep = ({ id, name }: { id: string; name: string }) => ({
  name: `Tonos ${name}`,
  path: `/tonos/${id}`,
});

function shadesHead(brandId: string, catalog: CatalogFile): PageHead {
  const brand = catalog.brands.find(({ id }) => id === brandId);
  const shades = shadesOf(catalog, brandId);
  if (!brand || shades.length === 0) return missing('Página no encontrada');
  const step = shadesStep(brand);
  const levels = describeLevels(shades);
  return {
    ...page(
      step.path,
      `Tintes ${brand.name}: ${shades.length} tonos`,
      `Elige entre ${shades.length} tonos de tinte ${brand.name}${levels ? `, ${levels}` : ''}. Arma tu pedido de color completo en unos toques y mándalo por WhatsApp.`,
    ),
    trail: [CATALOG, { name: 'Tonos', path: '/tonos' }, step],
  };
}

function brandHead(brandId: string, catalog: CatalogFile): PageHead {
  const brand = catalog.brands.find(({ id }) => id === brandId);
  const products = catalog.products.filter((product) => product.brandId === brandId);
  if (!brand || products.length === 0) return missing('Página no encontrada');
  const kinds = describeKinds(
    products.map((product) => ({ ...product, title: displayName(product) })),
  );
  const path = `/marca/${brandId}`;
  return {
    ...page(
      path,
      `Productos ${brand.name} en ${branch.city}`,
      `${pieces(products.length)} ${brand.name}${kinds && `: ${kinds}`}. Pide por WhatsApp o recoge en ${branch.city}.`,
    ),
    trail: [
      { name: 'Marcas', path: '/marcas' },
      { name: brand.name, path },
    ],
  };
}

function productHead(id: string, catalog: CatalogFile): PageHead {
  const product = catalog.products.find((candidate) => candidate.id === id);
  if (!product) return missing('Producto no encontrado');
  const brand = catalog.brands.find((candidate) => candidate.id === product.brandId);
  const category = categoryDefinitions.find(({ slug }) => slug === product.categorySlug);
  const name = displayName(product);
  // The POS repeats a few names; the code tells those pages apart.
  const repeated = catalog.products.some(
    (other) => other.id !== product.id && displayName(other) === name,
  );
  return {
    ...page(
      productPath(product),
      repeated ? `${name} (clave ${product.id})` : name,
      [
        product.description && shorten(product.description, 110),
        product.soldOut
          ? 'Agotado por ahora'
          : product.price !== undefined && `${money.format(product.price)} (precio por confirmar)`,
        brand?.name,
        `Clave ${product.id}`,
        `Pídelo por WhatsApp o recógelo en ${branch.city}`,
      ]
        .filter(Boolean)
        .join(' · '),
    ),
    trail: [
      CATALOG,
      ...(category ? [{ name: category.name, path: `/categoria/${category.slug}` }] : []),
      ...(brand && parseShade(product) ? [shadesStep(brand)] : []),
      { name, path: productPath(product) },
    ],
    product,
  };
}

function segment(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    // Malformed address: it will match nothing.
    return value;
  }
}

function guideHead(slug: string): PageHead {
  const guide = publishedGuides().find((published) => published.slug === slug);
  if (!guide) return missing('Página no encontrada');
  const path = `/guias/${slug}`;
  const category = categoryDefinitions.find((definition) => definition.slug === guide.category)!;
  return {
    ...page(path, guide.title, guide.summary),
    trail: [
      CATALOG,
      { name: category.name, path: `/categoria/${category.slug}` },
      { name: guide.title, path },
    ],
  };
}

export function describePage(pathname: string, catalog: CatalogFile): PageHead {
  const [section = '', slug, ...rest] = pathname.split('/').filter(Boolean).map(segment);
  if (section === 'producto' && slug && rest.length <= 1) return productHead(slug, catalog);
  if (section === 'categoria' && slug && rest.length === 0) return categoryHead(slug, catalog);
  if (section === 'tonos' && slug && rest.length === 0) return shadesHead(slug, catalog);
  if (section === 'marca' && slug && rest.length === 0) return brandHead(slug, catalog);
  if (section === 'guias' && slug && rest.length === 0) return guideHead(slug);
  // Nothing about the order: this is what WhatsApp shows of the link. Without a path, search
  // engines are told to leave it out.
  if (section === 'pagar' && slug && rest.length === 0) {
    return {
      status: 200,
      title: `Paga tu pedido — ${STORE_NAME}`,
      description: 'Paga tu pedido con CoDi desde la app de tu banco.',
    };
  }
  if (slug) return missing('Página no encontrada');

  switch (section) {
    case '':
      return { status: 200, path: '/', title: HOME_TITLE, description: HOME_DESCRIPTION };
    case 'catalogo':
      return page(
        '/catalogo',
        'Catálogo de productos de belleza',
        `${pieces(catalog.products.length)} de ${list.format(brandNames(catalog, catalog.products))}: tintes, shampoo, tratamientos y barbería. Arma tu lista y pídela por WhatsApp.`,
      );
    case 'tonos':
      return page(
        '/tonos',
        'Elige tu tono de tinte',
        'Encuentra tu tinte por número y nivel, del negro al superaclarante, y arma tu pedido de color completo en unos toques.',
      );
    case 'marcas':
      return page(
        '/marcas',
        `Marcas de belleza en ${branch.city}`,
        `Compra ${list.format(brandNames(catalog, catalog.products, 10))} en ${SHOP_NAME}. Elige una marca y ve todos sus productos.`,
      );
    case 'mayoristas':
      return page(
        '/mayoristas',
        'Precio de mayoreo para salones y barberías',
        'Precio de mayoreo en productos de belleza para salones, barberías y revendedores. Cuéntanos qué necesitas y seguimos por WhatsApp.',
      );
    case 'contacto':
      return page(
        '/contacto',
        'Contacto, dirección y horario',
        `${SHOP_NAME}: ${branch.address}. Horario, teléfono, WhatsApp y cómo llegar.`,
      );
    case 'lista':
      return {
        status: 200,
        title: `Lista compartida — ${STORE_NAME}`,
        description: 'Una lista de productos para pedir por WhatsApp.',
      };
  }
  if (Object.hasOwn(legalPages, section)) {
    const { title, summary } = legalPages[section as LegalSlug];
    return page(`/${section}`, title, summary);
  }
  return missing('Página no encontrada');
}

/** Every address search engines should know, in the order of the sitemap. */
export function publicPaths(catalog: CatalogFile) {
  const used = new Set(catalog.products.map((product) => product.categorySlug));
  return [
    '/',
    '/catalogo',
    ...categoryDefinitions
      .filter(({ slug }) => used.has(slug))
      .map(({ slug }) => `/categoria/${slug}`),
    '/tonos',
    ...catalog.brands
      .filter(({ id }) => shadesOf(catalog, id).length > 0)
      .map((brand) => shadesStep(brand).path),
    '/marcas',
    ...catalog.brands
      .filter(({ id }) => catalog.products.some((product) => product.brandId === id))
      .map(({ id }) => `/marca/${id}`),
    ...publishedGuides().map(({ slug }) => `/guias/${slug}`),
    '/mayoristas',
    '/contacto',
    ...Object.keys(legalPages).map((slug) => `/${slug}`),
    ...catalog.products.map(productPath),
  ];
}
