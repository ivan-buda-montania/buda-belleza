/**
 * Catalog rules shared by the Lambda, the local server, the seed script and the admin panel.
 * Imports only what runs everywhere, so every one of them can load it.
 */
import type { CategorySlug } from '../../src/types/category.ts';
import type { CatalogFile, CatalogProduct, ProductTag } from '../../src/types/product.ts';
import { slugify } from '../../src/lib/links.ts';

export { slugify };

export interface Brand {
  id: string;
  name: string;
}

/** What staff can edit. */
export interface ProductInput {
  id: string;
  name: string;
  categorySlug: CategorySlug;
  brandId?: string;
  image?: string;
  /** What it is and what it is for. Products saved before this existed lack it. */
  description?: string;
  /** Retail price in MXN. Public once published. */
  price?: number;
  /** Stays in the store, marked "Agotado". Products saved before this existed lack it. */
  soldOut?: boolean;
  visible: boolean;
  featured: boolean;
  /** Deleting only marks the product, so it can always be restored. */
  deleted: boolean;
  /** Revision being edited; 0 for a new product. A stale one is rejected. */
  rev: number;
}

export interface AdminProduct extends ProductInput {
  /** YYYY-MM-DD. Drives the "Nuevo" label. */
  createdAt: string;
  /** Position among featured products; the ones without it go last. */
  featuredRank?: number;
  updatedAt: string;
  updatedBy: string;
}

export interface Publication {
  /** Changes saved before this instant are live. */
  at: string;
  by: string;
  count: number;
}

export interface AdminCatalog {
  products: AdminProduct[];
  brands: Brand[];
  published: Publication | null;
}

export const CATEGORY_SLUGS: readonly CategorySlug[] = [
  'tintes',
  'capilar',
  'barberia',
  'unas',
  'accesorios',
  'cosmeticos',
  'otros',
];

/** DynamoDB accepts at most 100 items per transaction. */
export const MAX_BATCH = 100;
export const MAX_PRICE = 1_000_000;
export const MAX_NAME = 120;
/** Every page carries the whole catalog, so texts stay short. */
export const MAX_DESCRIPTION = 500;
export const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;
const IMAGE_PATTERN = /^\/products\/[A-Za-z0-9-]+\.(webp|jpg)$/;
const NEW_FOR_DAYS = 90;

/** Returns the clean product, or the reason (in Spanish, shown to staff) it is not valid. */
export function parseProduct(value: unknown, brandIds: ReadonlySet<string>): ProductInput | string {
  if (typeof value !== 'object' || value === null) return 'Producto no válido.';
  const raw = value as Record<string, unknown>;
  const { id, categorySlug, brandId, image, price, soldOut, visible, featured, deleted, rev } = raw;
  const clean = (text: unknown) =>
    typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : '';
  const name = clean(raw.name);
  const description = clean(raw.description);

  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    return 'La clave solo puede tener letras, números, puntos y guiones (máximo 40).';
  }
  if (!name || name.length > MAX_NAME)
    return `El nombre es obligatorio (máximo ${MAX_NAME} letras).`;
  if (!CATEGORY_SLUGS.includes(categorySlug as CategorySlug)) return 'Elige una categoría válida.';
  if (brandId !== undefined && (typeof brandId !== 'string' || !brandIds.has(brandId))) {
    return 'Esa marca no existe.';
  }
  if (image !== undefined && (typeof image !== 'string' || !IMAGE_PATTERN.test(image))) {
    return 'La foto no es válida.';
  }
  if (raw.description !== undefined && typeof raw.description !== 'string') {
    return 'Producto no válido.';
  }
  if (description.length > MAX_DESCRIPTION) {
    return `La descripción puede tener hasta ${MAX_DESCRIPTION} letras.`;
  }
  if (price !== undefined && (typeof price !== 'number' || !(price > 0 && price <= MAX_PRICE))) {
    return 'El precio debe ser mayor que cero.';
  }
  if (
    (soldOut !== undefined && typeof soldOut !== 'boolean') ||
    typeof visible !== 'boolean' ||
    typeof featured !== 'boolean' ||
    typeof deleted !== 'boolean' ||
    !Number.isInteger(rev) ||
    (rev as number) < 0
  ) {
    return 'Producto no válido.';
  }

  return {
    id,
    name,
    categorySlug: categorySlug as CategorySlug,
    ...(brandId !== undefined && { brandId }),
    ...(image !== undefined && { image }),
    ...(description && { description }),
    ...(price !== undefined && { price: Math.round(price * 100) / 100 }),
    ...(soldOut === true && { soldOut }),
    visible,
    featured,
    deleted,
    rev: rev as number,
  };
}

/** The public file: only visible products, and never who edited what. */
export function toPublishedCatalog(
  products: AdminProduct[],
  brands: Brand[],
  now: Date,
): CatalogFile {
  const newSince = new Date(now.getTime() - NEW_FOR_DAYS * 86_400_000).toISOString().slice(0, 10);
  const live = products
    .filter((product) => product.visible && !product.deleted)
    .sort((a, b) => a.name.localeCompare(b.name, 'es-MX', { numeric: true }));
  const ranks = new Map(
    live
      .filter((product) => product.featured)
      .sort((a, b) => (a.featuredRank ?? Infinity) - (b.featuredRank ?? Infinity) || 0)
      .map((product, index) => [product.id, index + 1]),
  );

  return {
    brands: brands.map(({ id, name }) => ({ id, name })),
    products: live.map((product): CatalogProduct => {
      const salesRank = ranks.get(product.id);
      const tags: ProductTag[] = [
        ...(salesRank ? (['bestseller'] as const) : []),
        ...(product.createdAt >= newSince ? (['new'] as const) : []),
      ];
      return {
        id: product.id,
        name: product.name,
        categorySlug: product.categorySlug,
        firstSeen: product.createdAt,
        ...(product.brandId && { brandId: product.brandId }),
        ...(product.image && { image: product.image }),
        ...(product.description && { description: product.description }),
        ...(product.price !== undefined && { price: product.price }),
        ...(product.soldOut && { soldOut: true }),
        ...(salesRank && { salesRank }),
        ...(tags.length > 0 && { tags }),
      };
    }),
  };
}

/** One-time conversion of the bundled catalog into editable products. */
export function fromPublishedCatalog(catalog: CatalogFile, now: Date): AdminProduct[] {
  return catalog.products.map((product) => ({
    id: product.id,
    name: product.name,
    categorySlug: product.categorySlug,
    ...(product.brandId && { brandId: product.brandId }),
    ...(product.image && { image: product.image }),
    ...(product.description && { description: product.description }),
    ...(product.price !== undefined && { price: product.price }),
    ...(product.soldOut && { soldOut: true }),
    visible: true,
    featured: product.salesRank !== undefined,
    ...(product.salesRank !== undefined && { featuredRank: product.salesRank }),
    deleted: false,
    rev: 1,
    createdAt: product.firstSeen ?? '2020-01-01',
    updatedAt: now.toISOString(),
    updatedBy: 'carga inicial',
  }));
}

/** Photos that came with the site; the ones staff upload have a longer name and end in .jpg. */
const BUNDLED_PHOTO = /^\/products\/[0-9a-f]{12}\.webp$/;

/** Products that should take the bundled catalog's photo. Never replaces one staff uploaded. */
export function withBundledPhotos(
  products: AdminProduct[],
  catalog: CatalogFile,
  now: Date,
): AdminProduct[] {
  const photos = new Map(catalog.products.map(({ id, image }) => [id, image]));
  return products.flatMap((product) => {
    const image = photos.get(product.id);
    if (!image || image === product.image) return [];
    if (product.image && !BUNDLED_PHOTO.test(product.image)) return [];
    const updatedAt = now.toISOString();
    return [{ ...product, image, rev: product.rev + 1, updatedAt, updatedBy: 'fotos del sitio' }];
  });
}
