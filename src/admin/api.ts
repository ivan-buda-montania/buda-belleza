import type {
  AdminCatalog,
  AdminProduct,
  Brand,
  ProductInput,
  Publication,
} from '../../backend/src/catalog';
import type { CustomCategory } from '../types/category';
import type { Activity } from '../../backend/src/orders';
import { MAX_BATCH } from '../../backend/src/catalog';
import { backendUrl } from '../data/source';
import { getToken, SignedOutError } from './auth';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
  const token = await getToken();
  let response: Response;
  try {
    response = await fetch(`${backendUrl}/api/${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body && { 'content-type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Sin conexión. Revisa tu internet e inténtalo de nuevo.');
  }
  const result = await response.json().catch(() => ({}));
  if (response.status === 401)
    throw new SignedOutError('Tu sesión terminó. Inicia sesión de nuevo.');
  if (!response.ok) {
    throw new ApiError(response.status, result.error ?? 'Algo falló. Inténtalo de nuevo.');
  }
  return result;
}

export const fetchCatalog = () => request<AdminCatalog>('GET', 'catalog');
export const createBrand = (name: string) => request<Brand>('POST', 'brands', { name });
export const createCategory = (name: string) =>
  request<CustomCategory>('POST', 'categories', { name });
export const fetchActivity = () => request<Activity>('GET', 'activity');
export const deleteOrder = (folio: string) => request<object>('POST', 'orders/delete', { folio });
/** Saving already does this; only for when it could not. */
export const publish = () => request<Publication>('POST', 'publish');

/** Saves in batches and reports each one, so a failure midway keeps what was already saved. */
export async function saveProducts(
  inputs: ProductInput[],
  /** `published` is null when the store could not be updated. */
  onSaved: (products: AdminProduct[], published: Publication | null) => void,
) {
  for (let index = 0; index < inputs.length; index += MAX_BATCH) {
    const { products, published } = await request<{
      products: AdminProduct[];
      published: Publication | null;
    }>('POST', 'products', { products: inputs.slice(index, index + MAX_BATCH) });
    onSaved(products, published);
  }
}

export async function uploadPhoto(photo: Blob): Promise<string> {
  const target = await request<{ path: string; url: string; fields: Record<string, string> }>(
    'POST',
    'uploads',
  );
  const form = new FormData();
  for (const [name, value] of Object.entries(target.fields)) form.append(name, value);
  form.append('file', photo);
  const response = await fetch(target.url, { method: 'POST', body: form }).catch(() => null);
  if (!response?.ok) throw new Error('No se pudo subir la foto. Inténtalo de nuevo.');
  return target.path;
}
