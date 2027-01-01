import type { CatalogProduct, Product } from '../types/product.ts';

export interface Shade {
  /** As printed on the box: "8.1", "1A", "ROJO VIOLETA". */
  label: string;
  /** 1 (black) to 11; undefined for fantasy colours, boosters and other numbering. */
  level?: number;
}

export interface ShadeGroup {
  title: string;
  shades: (Shade & { product: Product })[];
}

/** The professional scale every numbered line follows. */
const LEVELS = [
  'Negro',
  'Castaño muy oscuro',
  'Castaño oscuro',
  'Castaño medio',
  'Castaño claro',
  'Rubio oscuro',
  'Rubio medio',
  'Rubio claro',
  'Rubio muy claro',
  'Rubio clarísimo',
  'Superaclarante',
];

export const levelName = (level: number) => LEVELS[level - 1];

/** Reads the shade from names like "TINTE KUUL 8.1"; the POS also has a "TNTE". */
export function parseShade(
  product: Pick<CatalogProduct, 'name' | 'brandId' | 'categorySlug'>,
): Shade | null {
  if (product.categorySlug !== 'tintes' || !product.brandId) return null;
  const match = /^TI?NTE\s+(\S+)\s+(.+)$/i.exec(product.name.trim());
  if (!match || match[1].toLowerCase() !== product.brandId) return null;
  const label = match[2].toUpperCase();
  const number = /^(\d{1,2})(?:\.\d+|[A-Z]{1,2})?$/.exec(label);
  const level = Number(number?.[1]);
  return { label, ...(level >= 1 && level <= LEVELS.length && { level }) };
}

export function groupShades(products: Product[]): ShadeGroup[] {
  const shades = products
    .flatMap((product) => {
      const shade = parseShade(product);
      return shade ? [{ ...shade, product }] : [];
    })
    // Read as printed: 5.31 goes before 5.5.
    .sort((a, b) => a.label.localeCompare(b.label, 'es-MX'));
  return [
    ...LEVELS.map((name, index) => ({
      title: `${index + 1} · ${name}`,
      shades: shades.filter((shade) => shade.level === index + 1),
    })),
    { title: 'Fantasía y especiales', shades: shades.filter((shade) => shade.level === undefined) },
  ].filter((group) => group.shades.length > 0);
}

/** "del negro al superaclarante", from the shades a line really has. */
export function describeLevels(
  products: Pick<CatalogProduct, 'name' | 'brandId' | 'categorySlug'>[],
) {
  const levels = products
    .map((product) => parseShade(product)?.level)
    .filter((n) => n !== undefined);
  if (levels.length === 0) return undefined;
  const [first, last] = [Math.min(...levels), Math.max(...levels)];
  return `del ${levelName(first).toLowerCase()} al ${levelName(last).toLowerCase()}`;
}
