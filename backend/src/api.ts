/** The admin API, independent of AWS: `lambda.ts` and `local.ts` only adapt requests to it. */
import type { CustomCategory } from '../../src/types/category.ts';
import type { CatalogFile } from '../../src/types/product.ts';
import {
  MAX_BATCH,
  parseProduct,
  slugify,
  TAKEN_CATEGORIES,
  toPublishedCatalog,
  type AdminCatalog,
  type AdminProduct,
  type Brand,
  type ProductInput,
  type Publication,
} from './catalog.ts';
import {
  MAX_ORDER_BYTES,
  parseEvent,
  parseOrder,
  type Activity,
  type Order,
  type ShopperEvent,
} from './orders.ts';
import { FOLIO_PATTERN } from '../../src/lib/folio.ts';

export const STAFF_GROUP = 'staff';

/** Someone else saved these products first. */
export class ConflictError extends Error {
  readonly ids: string[];
  constructor(ids: string[]) {
    super('conflict');
    this.ids = ids;
  }
}

export interface Store {
  readCatalog(): Promise<AdminCatalog>;
  readBrands(): Promise<Brand[]>;
  readCategories(): Promise<CustomCategory[]>;
  readProducts(ids: string[]): Promise<AdminProduct[]>;
  /**
   * Writes all or nothing. Each product carries its new revision, and the stored one must be
   * exactly one less (or absent for revision 1); otherwise throws ConflictError.
   */
  writeProducts(products: AdminProduct[]): Promise<void>;
  /** Throws ConflictError if the brand exists. */
  addBrand(brand: Brand): Promise<void>;
  /** Throws ConflictError if the category exists. */
  addCategory(category: CustomCategory): Promise<void>;
  /** Does nothing if a later one is already saved. */
  writePublication(publication: Publication): Promise<void>;
  /** Does nothing if the folio exists: orders never change once saved. */
  addOrder(order: Order, now: Date): Promise<void>;
  deleteOrder(folio: string): Promise<void>;
  count(event: ShopperEvent, now: Date): Promise<void>;
  readActivity(now: Date): Promise<Activity>;
}

export interface UploadTarget {
  url: string;
  fields: Record<string, string>;
}

export interface Files {
  createUpload(path: string): Promise<UploadTarget>;
  /**
   * Publishes what `build` returns, unless it is null. If someone else publishes meanwhile, it
   * builds again, so the store always ends up with everyone's changes.
   */
  updateCatalog(build: () => Promise<CatalogFile | null>): Promise<void>;
  /** The published one. */
  readCatalog(): Promise<CatalogFile>;
}

export interface ApiRequest {
  method: string;
  path: string;
  body?: string;
  /** Null when the caller has no valid session. */
  user: { email: string; groups: string[] } | null;
}

export interface ApiResponse {
  status: number;
  body: unknown;
}

const fail = (status: number, error: string, extra = {}): ApiResponse => ({
  status,
  body: { error, ...extra },
});

/** Shoppers have no account: they can only leave an order or add to a counter. */
export const PUBLIC_ROUTES: ReadonlySet<string> = new Set(['POST /api/orders', 'POST /api/events']);

export async function handle(
  request: ApiRequest,
  store: Store,
  files: Files,
  now = () => new Date(),
): Promise<ApiResponse> {
  const route = `${request.method} ${request.path}`;
  const isPublic = PUBLIC_ROUTES.has(route);
  if (isPublic && (request.body?.length ?? 0) > MAX_ORDER_BYTES) {
    return fail(413, 'Solicitud demasiado grande.');
  }
  if (!isPublic && !request.user) return fail(401, 'Inicia sesión para continuar.');
  if (!isPublic && !request.user?.groups.includes(STAFF_GROUP)) {
    return fail(403, 'Tu cuenta no tiene permiso para editar el catálogo.');
  }
  const by = request.user?.email ?? '';

  let body: Record<string, unknown> = {};
  if (request.body) {
    try {
      const parsed: unknown = JSON.parse(request.body);
      if (typeof parsed === 'object' && parsed !== null) body = parsed as Record<string, unknown>;
    } catch {
      return fail(400, 'Solicitud no válida.');
    }
  }

  switch (route) {
    case 'POST /api/orders': {
      const order = parseOrder(body, await files.readCatalog(), now());
      if (!order) return fail(400, 'Pedido no válido.');
      await store.addOrder(order, now());
      return { status: 200, body: { folio: order.folio } };
    }
    case 'POST /api/events': {
      const event = parseEvent(body);
      if (!event) return fail(400, 'Solicitud no válida.');
      await store.count(event, now());
      return { status: 200, body: {} };
    }
    case 'GET /api/activity':
      return { status: 200, body: await store.readActivity(now()) };
    case 'POST /api/orders/delete': {
      if (typeof body.folio !== 'string' || !FOLIO_PATTERN.test(body.folio)) {
        return fail(400, 'Folio no válido.');
      }
      await store.deleteOrder(body.folio);
      return { status: 200, body: {} };
    }
    case 'GET /api/catalog':
      return { status: 200, body: await store.readCatalog() };
    case 'POST /api/products':
      return saveProducts(body.products, by, store, files, now);
    case 'POST /api/brands':
      return addBrand(body.name, store);
    case 'POST /api/categories':
      return addCategory(body.name, store);
    case 'POST /api/uploads': {
      const path = `/products/${crypto.randomUUID()}.jpg`;
      return { status: 200, body: { path, ...(await files.createUpload(path)) } };
    }
    case 'POST /api/publish': {
      const publication = await publish(by, store, files, now);
      if (!publication) return fail(400, 'No hay productos visibles. La tienda no se actualizó.');
      return { status: 200, body: publication };
    }
    default:
      return fail(404, 'No encontrado.');
  }
}

/** Puts what is saved in the store. Null if no product is visible: it is never left empty. */
async function publish(
  by: string,
  store: Store,
  files: Files,
  now: () => Date,
): Promise<Publication | null> {
  let publication: Publication | null = null;
  await files.updateCatalog(async () => {
    // Taken before reading: anything saved meanwhile still counts as missing from the store.
    const at = now();
    const { products, brands, categories } = await store.readCatalog();
    const catalog = toPublishedCatalog(products, brands, categories, at);
    const count = catalog.products.length;
    publication = count > 0 ? { at: at.toISOString(), by, count } : null;
    return count > 0 ? catalog : null;
  });
  if (publication) await store.writePublication(publication);
  return publication;
}

/** Saves and publishes. `published` is null when the store could not be updated. */
async function saveProducts(
  value: unknown,
  by: string,
  store: Store,
  files: Files,
  clock: () => Date,
): Promise<ApiResponse> {
  const now = clock();
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_BATCH) {
    return fail(400, `Envía entre 1 y ${MAX_BATCH} productos.`);
  }

  const [brands, categories] = await Promise.all([store.readBrands(), store.readCategories()]);
  const brandIds = new Set(brands.map((brand) => brand.id));
  const categorySlugs = new Set(categories.map((category) => category.slug));
  const inputs: ProductInput[] = [];
  for (const item of value) {
    const product = parseProduct(item, brandIds, categorySlugs);
    if (typeof product === 'string') {
      return fail(400, product, { id: (item as { id?: unknown } | null)?.id });
    }
    inputs.push(product);
  }
  const ids = inputs.map((product) => product.id);
  if (new Set(ids).size !== ids.length) return fail(400, 'Hay claves repetidas.');

  const stored = new Map((await store.readProducts(ids)).map((product) => [product.id, product]));
  const products = inputs.map((input): AdminProduct => {
    const previous = stored.get(input.id);
    return {
      ...input,
      ...(previous?.featuredRank !== undefined && { featuredRank: previous.featuredRank }),
      createdAt: previous?.createdAt ?? now.toISOString().slice(0, 10),
      rev: input.rev + 1,
      updatedAt: now.toISOString(),
      updatedBy: by,
    };
  });

  try {
    await store.writeProducts(products);
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    const isNew = inputs.some((input) => input.rev === 0 && error.ids.includes(input.id));
    return fail(
      409,
      isNew
        ? 'Ya existe un producto con esa clave. Búscalo, también en Eliminados.'
        : 'Alguien más cambió este producto. Actualiza e inténtalo de nuevo.',
      { ids: error.ids },
    );
  }

  let published: Publication | null = null;
  try {
    published = await publish(by, store, files, clock);
  } catch (error) {
    // The changes are saved; the panel says so and offers to try again.
    console.error(error);
  }
  return { status: 200, body: { products, published } };
}

async function addBrand(value: unknown, store: Store): Promise<ApiResponse> {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  const brand = { id: slugify(name), name };
  if (!brand.id || name.length > 40) return fail(400, 'Escribe el nombre de la marca.');
  try {
    await store.addBrand(brand);
  } catch (error) {
    if (error instanceof ConflictError) return fail(409, 'Esa marca ya existe.');
    throw error;
  }
  return { status: 200, body: brand };
}

async function addCategory(value: unknown, store: Store): Promise<ApiResponse> {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  const category = { slug: slugify(name), name };
  if (!category.slug || name.length > 40) return fail(400, 'Escribe el nombre de la categoría.');
  const taken = fail(409, 'Esa categoría ya existe.');
  if (TAKEN_CATEGORIES.has(category.slug)) return taken;
  try {
    await store.addCategory(category);
  } catch (error) {
    if (error instanceof ConflictError) return taken;
    throw error;
  }
  return { status: 200, body: category };
}
