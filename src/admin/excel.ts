/** Spreadsheet reading and writing. Loaded on demand: most visits never need it. */
import { readSheet } from 'read-excel-file/universal-single-thread';
import writeExcelFile from 'write-excel-file/universal-single-thread';
import type { AdminProduct, Brand } from '../../backend/src/catalog';
import type { CustomCategory } from '../types/category';
import { COLUMNS } from './excel-plan';

export async function readRows(file: File): Promise<unknown[][]> {
  try {
    return await readSheet(file);
  } catch {
    throw new Error(
      'No pudimos leer el archivo. Guárdalo como Excel (.xlsx) e inténtalo de nuevo.',
    );
  }
}

export async function downloadCatalog(
  products: AdminProduct[],
  brands: Brand[],
  categories: CustomCategory[],
) {
  const brandNames = new Map(brands.map((brand) => [brand.id, brand.name]));
  const categoryNames = new Map(categories.map((c) => [c.slug, c.name]));
  const number = (value?: number) => (value === undefined ? null : { type: Number, value });
  const string = (value: string) => ({ type: String, value });
  const blob = await writeExcelFile(
    [
      COLUMNS.map((column) => ({ type: String, value: column, fontWeight: 'bold' as const })),
      ...products
        .filter((product) => !product.deleted)
        .sort((a, b) => a.name.localeCompare(b.name, 'es-MX', { numeric: true }))
        .map((product) => [
          string(product.id),
          string(product.name),
          string(brandNames.get(product.brandId ?? '') ?? ''),
          string(categoryNames.get(product.categorySlug) ?? ''),
          number(product.price),
          number(product.wholesalePrice),
          string(product.soldOut ? 'Sí' : 'No'),
          string(product.visible ? 'Sí' : 'No'),
          string(product.featured ? 'Sí' : 'No'),
          string(product.description ?? ''),
        ]),
    ],
    {
      sheet: 'Productos',
      stickyRowsCount: 1,
      columns: [16, 52, 14, 22, 10, 18, 9, 9, 11, 80].map((width) => ({ width })),
    },
  ).toBlob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `buda-belleza-productos-${new Date().toISOString().slice(0, 10)}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
