/**
 * What a product's name says about it: kind, peroxide volume, content and type of hair. Names that
 * say nothing simply do not appear under that filter; nothing is guessed.
 */
import type { Product } from '../types/product.ts';

type Named = Pick<Product, 'title' | 'brandId'>;

const KINDS: [value: string, label: string, pattern: RegExp][] = [
  ['tinte', 'Tintes', /^tinte /i],
  ['decolorante', 'Decolorantes', /decolorante/i],
  ['peroxido', 'Peróxidos', /peróxido|platinoxide \d/i],
  ['matizador', 'Matizadores', /matiza(?:dor|nte)/i],
  ['shampoo', 'Shampoos', /shampoo/i],
  ['acondicionador', 'Acondicionadores', /acondicionador/i],
  ['mascarilla', 'Mascarillas', /mascarilla|\bmask\b/i],
  ['tratamiento', 'Tratamientos', /tratamiento|leave[ -]in/i],
  ['ampolleta', 'Ampolletas', /ampolleta/i],
  ['seda', 'Sedas y aceites', /\bseda\b|\baceite de argán|\baceite argán|silica|\boil\b/i],
  ['bifasico', 'Bifásicos', /bifásico|bi-?fase|2 fases/i],
  ['peinar', 'Cremas para peinar', /crema .*peinar/i],
  ['cera', 'Ceras y pomadas', /\bcera\b|pomada/i],
  ['gel', 'Geles', /\bgel\b/i],
  ['fijador', 'Fijadores y mousse', /spray|fijador|mousse/i],
  ['forma', 'Ondulantes y alaciantes', /ondulante|alaci(?:ante|ador)/i],
  ['kit', 'Kits', /\bkit\b/i],
];

const HAIR: [value: string, label: string, pattern: RegExp][] = [
  ['rizado', 'Rizado', /rizos|\bcurly?\b/i],
  ['tenido', 'Teñido', /teñido/i],
  ['maltratado', 'Maltratado o estresado', /maltratado|estresado/i],
  ['frizz', 'Con frizz', /frizz/i],
  ['canas', 'Con canas', /\bcanas?\b/i],
  ['caspa', 'Con caspa', /caspa/i],
];

const SIZES: [value: string, label: string, upTo: number][] = [
  ['chico', 'Hasta 150 ml o g', 150],
  ['mediano', 'De 151 a 999 ml o g', 999],
  ['grande', '1 L o más', Infinity],
];

const pick = (list: typeof KINDS, title: string) =>
  list.filter(([, , pattern]) => pattern.test(title)).map(([value]) => value);

function sizeOf(title: string) {
  if (/galón/i.test(title)) return ['grande'];
  const match = /(\d+(?:\.\d+)?) (ml|g|L|kg)(?![\p{L}])/u.exec(title);
  if (!match) return [];
  const amount = Number(match[1]) * (match[2] === 'L' || match[2] === 'kg' ? 1000 : 1);
  return [SIZES.find(([, , upTo]) => amount <= upTo)![0]];
}

export interface Facet {
  /** Also its name in the address. */
  key: string;
  label: string;
  read: (product: Named) => string[];
  /** Its possible values. Without them, the caller names them: brands. */
  options?: { value: string; label: string }[];
  /** Share of the products on screen that must say it for the filter to be worth offering. */
  coverage: number;
  /** Most common first; the others keep their natural order. */
  ranked?: boolean;
}

const named = (list: readonly (readonly [string, string, unknown])[]) =>
  list.map(([value, label]) => ({ value, label }));

export const FACETS: Facet[] = [
  {
    key: 'tipo',
    label: 'Tipo',
    // A bleach "con peróxido" is a bleach.
    read: ({ title }) => pick(KINDS, title.replace('con peróxido', '')),
    options: named(KINDS),
    coverage: 0,
    ranked: true,
  },
  {
    key: 'marca',
    label: 'Marca',
    read: ({ brandId }) => (brandId ? [brandId] : []),
    coverage: 0,
    ranked: true,
  },
  {
    key: 'vol',
    label: 'Volumen',
    read: ({ title }) => /(\d+) vol\b/.exec(title)?.slice(1, 2) ?? [],
    options: [10, 20, 30, 40].map((volume) => ({ value: `${volume}`, label: `${volume} vol` })),
    coverage: 0.5,
  },
  {
    key: 'contenido',
    label: 'Contenido',
    read: ({ title }) => sizeOf(title),
    options: named(SIZES),
    coverage: 0.5,
  },
  {
    key: 'cabello',
    label: 'Cabello',
    read: ({ title }) => pick(HAIR, title),
    options: named(HAIR),
    coverage: 0.1,
  },
];

/** Chosen value of each facet, by key. */
export type Selection = Record<string, string | undefined>;

export function filterByFacets<T extends Named>(
  products: T[],
  selection: Selection,
  except?: string,
) {
  const active = FACETS.filter(({ key }) => key !== except && selection[key]);
  return products.filter((product) =>
    active.every(({ key, read }) => read(product).includes(selection[key]!)),
  );
}

const countOf = (values: string[][], value: string) =>
  values.filter((said) => said.includes(value)).length;

/** The filters worth offering for these products, with how many each option would leave. */
export function offeredFacets(
  products: Named[],
  selection: Selection,
  brands: { id: string; name: string }[],
) {
  return FACETS.flatMap((facet) => {
    const { key, label, read } = facet;
    // Counted without the facet's own choice, so choosing one never hides the others.
    const said = filterByFacets(products, selection, key).map(read);
    const options = (facet.options ?? brands.map(({ id, name }) => ({ value: id, label: name })))
      .map((option) => ({ ...option, count: countOf(said, option.value) }))
      .filter(({ value, count }) => count > 0 || selection[key] === value);
    if (facet.ranked) {
      // By the whole category, so the buttons do not move as filters are chosen.
      const all = products.map(read);
      options.sort((a, b) => countOf(all, b.value) - countOf(all, a.value));
    }
    const covered = said.filter((values) => values.length > 0).length;
    const isWorthIt = options.length > 1 && covered >= said.length * facet.coverage;
    return isWorthIt || selection[key] ? [{ key, label, options }] : [];
  });
}

const listed = new Intl.ListFormat('es-MX', { type: 'conjunction' });

/** "tintes, shampoos, peróxidos y mascarillas": the kinds with several products, most first. */
export function describeKinds(products: Named[]) {
  const [kinds] = FACETS;
  const values = products.map(kinds.read);
  const common = kinds
    .options!.map(({ value, label }) => ({ label, count: countOf(values, value) }))
    .filter(({ count }) => count > 1)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);
  return listed.format(common.map(({ label }) => label.toLowerCase()));
}
