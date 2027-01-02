/** Turns spreadsheet rows into a reviewable list of changes. Pure, so it is easy to test. */
import {
  parseProduct,
  slugify,
  type AdminProduct,
  type Brand,
  type ProductInput,
} from '../../backend/src/catalog';
import type { CustomCategory } from '../types/category';
import { toInput } from './model';

export const COLUMNS = [
  'Clave',
  'Nombre',
  'Marca',
  'Categoría',
  'Precio',
  'Precio a mayoreo',
  'Agotado',
  'Visible',
  'Destacado',
  'Descripción',
] as const;
type Column = (typeof COLUMNS)[number];

export interface ImportRow {
  input: ProductInput;
  isNew: boolean;
  /** What changes, e.g. "Precio: 100 → 120". */
  changes: string[];
}

export interface ImportPlan {
  rows: ImportRow[];
  errors: { row: number; message: string }[];
  unchanged: number;
}

const text = (cell: unknown) => (cell === null || cell === undefined ? '' : String(cell).trim());

function parsePrice(cell: unknown) {
  if (typeof cell === 'number') return cell;
  const clean = text(cell).replace(/[$\s]|MXN/gi, '');
  // Accepts 1234.5 and 1,234.50; "12,50" is ambiguous, so it is rejected instead of guessed.
  return /^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(clean) ? Number(clean.replace(/,/g, '')) : NaN;
}

function parseYesNo(cell: unknown) {
  if (typeof cell === 'boolean') return cell;
  const value = slugify(text(cell));
  if (['si', 's', 'x', '1', 'true', 'verdadero'].includes(value)) return true;
  if (['no', 'n', '0', 'false', 'falso'].includes(value)) return false;
  return undefined;
}

export function planImport(
  sheet: unknown[][],
  products: AdminProduct[],
  brands: Brand[],
  /** All of them, the site's and the ones staff added. */
  categories: CustomCategory[],
): ImportPlan {
  const plan: ImportPlan = { rows: [], errors: [], unchanged: 0 };
  const headers = (sheet[0] ?? []).map((cell) => slugify(text(cell)));
  const position = new Map<Column, number>();
  for (const column of COLUMNS) {
    const index = headers.indexOf(slugify(column));
    if (index >= 0) position.set(column, index);
  }
  if (!position.has('Clave')) {
    plan.errors.push({ row: 1, message: 'Falta la columna «Clave» en la primera fila.' });
    return plan;
  }

  const byId = new Map(products.map((product) => [product.id, product]));
  const brandIds = new Set(brands.map((brand) => brand.id));
  const categorySlugs = new Set(categories.map((category) => category.slug));
  const findBrand = (name: string) => brands.find((b) => slugify(b.name) === slugify(name));
  const findCategory = (name: string) =>
    categories.find((c) => slugify(c.name) === slugify(name) || c.slug === slugify(name));
  const seen = new Set<string>();

  sheet.slice(1).forEach((cells, index) => {
    const row = index + 2;
    const cell = (column: Column) => cells[position.get(column) ?? -1];
    const reject = (message: string) => void plan.errors.push({ row, message });
    if (cells.every((value) => text(value) === '')) return;

    const id = text(cell('Clave'));
    if (!id) return reject('Falta la clave.');
    if (seen.has(id)) return reject(`La clave ${id} está repetida en el archivo.`);
    seen.add(id);

    const previous = byId.get(id);
    if (previous?.deleted) {
      return reject(`${id} está en Eliminados. Restáuralo antes de cambiarlo.`);
    }
    const input: ProductInput = previous
      ? toInput(previous)
      : {
          id,
          name: '',
          categorySlug: '',
          visible: true,
          featured: false,
          deleted: false,
          rev: 0,
        };

    // An empty cell always means "leave it as it is".
    const name = text(cell('Nombre'));
    if (name) input.name = name;

    const brandName = text(cell('Marca'));
    if (brandName) {
      const brand = findBrand(brandName);
      if (!brand) return reject(`La marca «${brandName}» no existe. Agrégala primero en el panel.`);
      input.brandId = brand.id;
    }
    const categoryName = text(cell('Categoría'));
    if (categoryName) {
      const category = findCategory(categoryName);
      if (!category) {
        return reject(`La categoría «${categoryName}» no existe. Agrégala primero en el panel.`);
      }
      input.categorySlug = category.slug;
    }
    for (const [column, key] of [
      ['Precio', 'price'],
      ['Precio a mayoreo', 'wholesalePrice'],
    ] as const) {
      if (!text(cell(column))) continue;
      const price = parsePrice(cell(column));
      if (Number.isNaN(price)) return reject(`El precio «${text(cell(column))}» no es válido.`);
      input[key] = price;
    }
    const description = text(cell('Descripción'));
    if (description) input.description = description;
    for (const [column, key] of [
      ['Agotado', 'soldOut'],
      ['Visible', 'visible'],
      ['Destacado', 'featured'],
    ] as const) {
      if (!text(cell(column))) continue;
      const value = parseYesNo(cell(column));
      if (value === undefined) return reject(`En «${column}» escribe Sí o No.`);
      input[key] = value;
    }

    const parsed = parseProduct(input, brandIds, categorySlugs);
    if (typeof parsed === 'string') return reject(parsed);

    if (!previous) {
      plan.rows.push({ input: parsed, isNew: true, changes: [] });
      return;
    }
    const brandLabel = (value?: string) => brands.find((b) => b.id === value)?.name ?? 'Sin marca';
    const categoryLabel = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;
    const yesNo = (value?: boolean) => (value ? 'Sí' : 'No');
    const changes = [
      ['Nombre', previous.name, parsed.name],
      ['Marca', brandLabel(previous.brandId), brandLabel(parsed.brandId)],
      ['Categoría', categoryLabel(previous.categorySlug), categoryLabel(parsed.categorySlug)],
      ['Precio', previous.price ?? 'sin precio', parsed.price ?? 'sin precio'],
      [
        'Precio a mayoreo',
        previous.wholesalePrice ?? 'sin precio',
        parsed.wholesalePrice ?? 'sin precio',
      ],
      ['Agotado', yesNo(previous.soldOut), yesNo(parsed.soldOut)],
      ['Visible', yesNo(previous.visible), yesNo(parsed.visible)],
      ['Destacado', yesNo(previous.featured), yesNo(parsed.featured)],
    ]
      .filter(([, before, after]) => before !== after)
      .map(([label, before, after]) => `${label}: ${before} → ${after}`);
    if (previous.description !== parsed.description) {
      changes.push(`Descripción: ${parsed.description}`);
    }
    if (changes.length === 0) plan.unchanged += 1;
    else plan.rows.push({ input: parsed, isNew: false, changes });
  });
  return plan;
}
