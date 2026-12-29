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
}

export interface UploadTarget {
  url: string;
  fields: Record<string, string>;
}

export interface Files {
  createUpload(path: string): Promise<UploadTarget>;
  writeCatalog(catalog: CatalogFile): Promise<void>;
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

export async function handle(
  request: ApiRequest,
  store: Store,
  files: Files,
  now = () => new Date(),
): Promise<ApiResponse> {
  if (!request.user) return fail(401, 'Inicia sesión para continuar.');
  if (!request.user.groups.includes(STAFF_GROUP)) {
    return fail(403, 'Tu cuenta no tiene permiso para editar el catálogo.');
  }
  const by = request.user.email;

  let body: Record<string, unknown> = {};
  if (request.body) {
    try {
      const parsed: unknown = JSON.parse(request.body);
      if (typeof parsed === 'object' && parsed !== null) body = parsed as Record<string, unknown>;
    } catch {
      return fail(400, 'Solicitud no válida.');
    }
  }

  switch (`${request.method} ${request.path}`) {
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
      return fail(404, 'No encontrado.');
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
