import type { AdminCatalog, AdminProduct, ProductInput } from '../../backend/src/catalog';

/** The editable part of a product, as the API expects it. */
export function toInput(product: AdminProduct): ProductInput {
  const { id, name, categorySlug, brandId, image, price, visible, featured, deleted, rev } =
    product;
  return { id, name, categorySlug, brandId, image, price, visible, featured, deleted, rev };
}

export type FilterKey =
  'todos' | 'sin-foto' | 'sin-precio' | 'ocultos' | 'destacados' | 'pendientes' | 'eliminados';

export function isPending(product: AdminProduct, published: AdminCatalog['published']) {
  return !published || product.updatedAt > published.at;
}

export function matchesFilter(
  product: AdminProduct,
  filter: FilterKey,
  published: AdminCatalog['published'],
) {
  if (filter === 'eliminados') return product.deleted;
  if (filter === 'pendientes') return isPending(product, published);
  if (product.deleted) return false;
  switch (filter) {
    case 'sin-foto':
      return !product.image;
    case 'sin-precio':
      return product.price === undefined;
    case 'ocultos':
      return !product.visible;
    case 'destacados':
      return product.featured;
    default:
      return true;
  }
}
