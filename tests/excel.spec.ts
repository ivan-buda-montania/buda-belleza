import { expect, test } from '@playwright/test';
import type { AdminProduct } from '../backend/src/catalog';
import { planImport } from '../src/admin/excel-plan';

const base: AdminProduct = {
  id: '750',
  name: 'Shampoo Kuul 1 L',
  brandId: 'kuul',
  categorySlug: 'capilar',
  price: 100,
  visible: true,
  featured: false,
  deleted: false,
  rev: 3,
  createdAt: '2024-01-01',
  updatedAt: '2024-01-01T00:00:00.000Z',
  updatedBy: 'x',
};
const brands = [{ id: 'kuul', name: 'Kuul' }];
const categories = [
  { slug: 'capilar' as const, name: 'Cuidado capilar' },
  { slug: 'unas' as const, name: 'Uñas' },
];
const header = [
  'Clave',
  'Nombre',
  'Marca',
  'Categoría',
  'Precio',
  'Visible',
  'Destacado',
  'Agotado',
];
const plan = (...rows: unknown[][]) =>
  planImport([header, ...rows], [base, { ...base, id: 'B1', deleted: true }], brands, categories);

test('previews only what changes and keeps empty cells untouched', () => {
  const result = plan([750, '', '', 'unas', '$1,250.50', 'no', '']);
  expect(result.errors).toEqual([]);
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0].changes).toEqual([
    'Categoría: Cuidado capilar → Uñas',
    'Precio: 100 → 1250.5',
    'Visible: Sí → No',
  ]);
  expect(result.rows[0].input).toMatchObject({ name: base.name, brandId: 'kuul', rev: 3 });
  expect(plan(['750', base.name, 'KUUL', 'Cuidado Capilar', 100, 'Sí', 'No']).unchanged).toBe(1);
});

test('adds new products and explains every rejected row', () => {
  const result = plan(
    ['N1', 'Lima', '', 'Uñas', 15, '', ''],
    ['N2', 'Sin categoría', '', '', 15, '', ''],
    ['N3', 'Marca rara', 'Otra', 'Uñas', 15, '', ''],
    ['N4', 'Precio raro', '', 'Uñas', '12,50', '', ''],
    ['N1', 'Repetido', '', 'Uñas', 15, '', ''],
    ['B1', 'Eliminado', '', '', '', '', ''],
    ['', 'Sin clave', '', '', '', '', ''],
    ['N5', 'Quizás', '', 'Uñas', '', 'tal vez', ''],
    [null, null, null],
  );
  expect(result.rows.map((row) => [row.input.id, row.isNew])).toEqual([['N1', true]]);
  expect(result.errors.map((error) => error.row)).toEqual([3, 4, 5, 6, 7, 8, 9]);
});

test('descriptions arrive by spreadsheet too', () => {
  const sheet = [
    ['Clave', 'Descripción'],
    ['750', ' Limpia el cabello. '],
  ];
  const { rows, errors } = planImport(sheet, [base], brands, categories);
  expect(errors).toEqual([]);
  expect(rows[0].input.description).toBe('Limpia el cabello.');
  expect(rows[0].changes).toEqual(['Descripción: Limpia el cabello.']);
});

test('wholesale prices arrive by spreadsheet, below the normal one', () => {
  const sheet = (price: unknown) => [
    ['Clave', 'Precio a mayoreo'],
    ['750', price],
  ];
  const { rows } = planImport(sheet('$80.50'), [base], brands, categories);
  expect(rows[0].input.wholesalePrice).toBe(80.5);
  expect(rows[0].changes).toEqual(['Precio a mayoreo: sin precio → 80.5']);
  expect(planImport(sheet(100), [base], brands, categories).errors).toHaveLength(1);
});

test('needs the Clave column', () => {
  expect(planImport([['Nombre']], [base], brands, categories).errors).toHaveLength(1);
});
