/** The admin API, independent of AWS: `lambda.ts` and `local.ts` only adapt requests to it. */
import type { CatalogFile } from '../../src/types/product.ts';
import {
  MAX_BATCH,
  parseProduct,
  slugify,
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
import { handlePayment, PAYMENT_ROUTES, receiveWebhook, WEBHOOK_ROUTE } from './payment-routes.ts';
import type { Codi } from './payment-routes.ts';
import { blockedBy, hasReceipts, type Payment } from './payments.ts';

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
  readProducts(ids: string[]): Promise<AdminProduct[]>;
  /**
   * Writes all or nothing. Each product carries its new revision, and the stored one must be
   * exactly one less (or absent for revision 1); otherwise throws ConflictError.
   */
  writeProducts(products: AdminProduct[]): Promise<void>;
  /** Throws ConflictError if the brand exists. */
  addBrand(brand: Brand): Promise<void>;
  writePublication(publication: Publication): Promise<void>;
  /** Does nothing if the folio exists: orders never change once saved. */
  addOrder(order: Order, now: Date): Promise<void>;
  deleteOrder(folio: string): Promise<void>;
  readOrder(folio: string, now: Date): Promise<Order | undefined>;
  readPayment(folio: string): Promise<Payment | undefined>;
  /** The most recent orders' payments. */
  readPayments(now: Date): Promise<Payment[]>;
  /**
   * Same rule as products: the stored revision must be exactly one less, or ConflictError. Also
   * makes the latest charge's token lead to this folio.
   */
  writePayment(payment: Payment, now: Date): Promise<void>;
  /** The folio a public link leads to. */
  findFolio(token: string): Promise<string | undefined>;
  /** Counts a use of this key and says how many there are in the current window. */
  hit(key: string, windowSeconds: number, now: Date): Promise<number>;
  sawWebhook(id: string): Promise<boolean>;
  rememberWebhook(id: string, now: Date): Promise<void>;
  count(event: ShopperEvent, now: Date): Promise<void>;
  readActivity(now: Date): Promise<Activity>;
}

export interface UploadTarget {
  url: string;
  fields: Record<string, string>;
}

export interface Files {
  createUpload(path: string): Promise<UploadTarget>;
  writeCatalog(catalog: CatalogFile): Promise<void>;
  /** The published one. */
  readCatalog(): Promise<CatalogFile>;
}

export interface ApiRequest {
  method: string;
  path: string;
  body?: string;
  /** In lower case. */
  headers?: Record<string, string | undefined>;
  ip?: string;
  /** Null when the caller has no valid session. */
  user: { email: string; groups: string[] } | null;
}

export interface ApiResponse {
  status: number;
  body: unknown;
}

export const fail = (status: number, error: string, extra = {}): ApiResponse => ({
  status,
  body: { error, ...extra },
});

/**
 * Shoppers have no account: they can only leave an order or add to a counter. Whatever is here
 * opens to the internet with the next installation (../infra/stack.ts), so the payment routes are
 * in a list of their own.
 */
export const PUBLIC_ROUTES: ReadonlySet<string> = new Set(['POST /api/orders', 'POST /api/events']);

export async function handle(
  request: ApiRequest,
  store: Store,
  files: Files,
  now = () => new Date(),
  /** Without it, orders cannot be charged. */
  codi?: Codi,
): Promise<ApiResponse> {
  const route = `${request.method} ${request.path}`;
  if (!codi && PAYMENT_ROUTES.has(route)) return fail(404, 'No encontrado.');
  const isPublic = PUBLIC_ROUTES.has(route) || PAYMENT_ROUTES.has(route);
  if (isPublic && (request.body?.length ?? 0) > MAX_ORDER_BYTES) {
    return fail(413, 'Solicitud demasiado grande.');
  }
  if (!isPublic && !request.user) return fail(401, 'Inicia sesión para continuar.');
  if (!isPublic && !request.user?.groups.includes(STAFF_GROUP)) {
    return fail(403, 'Tu cuenta no tiene permiso para editar el catálogo.');
  }
  const by = request.user?.email ?? '';
  // Before reading the body: its signature covers it exactly as it came.
  if (codi && route === WEBHOOK_ROUTE) return receiveWebhook(request, store, codi, now);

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
      const payment = await store.readPayment(body.folio);
      if (payment && !hasReceipts(payment) && blockedBy(payment, now())) {
        return fail(409, 'Este pedido tiene un cobro vigente. Espera a que venza.');
      }
      await store.deleteOrder(body.folio);
      return { status: 200, body: {} };
    }
    case 'GET /api/catalog':
      return { status: 200, body: await store.readCatalog() };
    case 'POST /api/products':
      return saveProducts(body.products, by, store, now());
    case 'POST /api/brands':
      return addBrand(body.name, store);
    case 'POST /api/uploads': {
      const path = `/products/${crypto.randomUUID()}.jpg`;
      return { status: 200, body: { path, ...(await files.createUpload(path)) } };
    }
    case 'POST /api/publish': {
      // Taken before reading: anything saved meanwhile still counts as unpublished.
      const at = now();
      const { products, brands } = await store.readCatalog();
      const catalog = toPublishedCatalog(products, brands, at);
      if (catalog.products.length === 0) {
        return fail(400, 'No hay productos visibles. No se publicó nada.');
      }
      await files.writeCatalog(catalog);
      const publication = { at: at.toISOString(), by, count: catalog.products.length };
      await store.writePublication(publication);
      return { status: 200, body: publication };
    }
    default:
      return (
        (await handlePayment(route, body, request, store, codi, now)) ?? fail(404, 'No encontrado.')
      );
  }
}

async function saveProducts(
  value: unknown,
  by: string,
  store: Store,
  now: Date,
): Promise<ApiResponse> {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_BATCH) {
    return fail(400, `Envía entre 1 y ${MAX_BATCH} productos.`);
  }

  const brandIds = new Set((await store.readBrands()).map((brand) => brand.id));
  const inputs: ProductInput[] = [];
  for (const item of value) {
    const product = parseProduct(item, brandIds);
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
  return { status: 200, body: { products } };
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
