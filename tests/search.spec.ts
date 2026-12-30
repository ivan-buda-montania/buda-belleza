import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { displayName } from '../src/lib/display-name';
import { filterByFacets, offeredFacets } from '../src/lib/facets';
import { createSearch } from '../src/lib/search';
import type { CatalogFile } from '../src/types/product';

const catalog: CatalogFile = JSON.parse(readFileSync('src/data/catalog.json', 'utf8'));
const names = new Map(catalog.products.map((product) => [product.id, product.name]));
const search = createSearch(
  catalog.products.map((product) => ({
    id: product.id,
    name: `${product.name} ${displayName(product)}`,
    sku: product.id,
    brand: catalog.brands.find((brand) => brand.id === product.brandId)?.name,
    category: product.categorySlug,
  })),
);

function find(query: string) {
  const { scores, approximate } = search(query);
  const ranked = [...scores].sort((a, b) => b[1] - a[1]).map(([id]) => names.get(id) ?? '');
  return { ranked, sorted: [...ranked].sort(), approximate };
}

test('word order does not matter', () => {
  expect(find('shampoo kuul').ranked.length).toBeGreaterThan(5);
  expect(find('shampoo kuul').sorted).toEqual(find('kuul shampoo').sorted);
});

test('a shade returns that shade only, however it is typed', () => {
  for (const query of ['tinte 6.3 nefertiti', 'nefertiti 6,3', 'Nefertiti 6/3 tinte']) {
    expect(find(query).ranked).toEqual(['TINTE NEFERTITI 6.3']);
  }
});

test('a level lists the exact tone first and then its shades', () => {
  const { ranked } = find('tinte nefertiti 6');
  expect(ranked[0]).toBe('TINTE NEFERTITI 6');
  expect(ranked).toContain('TINTE NEFERTITI 6.3');
  expect(ranked.filter((name) => / 6(\.|$)/.test(name))).toEqual(ranked);
});

test('synonyms, accents and POS shorthand resolve to the same products', () => {
  const shampoo = find('shampoo').sorted;
  for (const query of ['champu', 'champú', 'SHAMPOOS']) {
    expect(find(query).sorted).toEqual(shampoo);
  }
  expect(shampoo).toContain('VITTALE SH MATIZADOR VIOLETA');
  expect(find('oxidante 20 vol kuul').ranked).toContain('KUUL PEROX 20V 135ML');
  expect(find('vittale shampoo 1 litro').ranked).toContain('VITTALE SHAMPOO BIOHIDRATANTE 1 LT');
});

test('small typos are forgiven', () => {
  expect(find('nefertitti').sorted).toEqual(find('nefertiti').sorted);
  expect(find('shmapoo kul').ranked.length).toBeGreaterThan(5);
  expect(find('decolrante').ranked.length).toBeGreaterThan(3);
});

test('product codes find their product', () => {
  expect(find('7501438363086').ranked).toEqual(['KUUL DECOLORANTE 45 GR']);
});

test('near misses are flagged and nonsense returns nothing', () => {
  const near = find('shampoo kuul zzzzzz');
  expect(near.approximate).toBe(true);
  expect(near.ranked.length).toBeGreaterThan(5);
  expect(find('zzzzzz qqqqqq').ranked).toEqual([]);
  expect(find('   ').ranked).toEqual([]);
});

test('every product is found by its own name', () => {
  for (const [id, name] of names) {
    const { scores, approximate } = search(name);
    expect(approximate, name).toBe(false);
    expect(scores.has(id), name).toBe(true);
  }
});

test('dyes are also found by the name of their colour', () => {
  const { ranked } = find('tinte kuul rubio claro');
  expect(ranked).toContain('TINTE KUUL 8.1');
  expect(ranked).not.toContain('TINTE KUUL 1');
});

test('names are readable, and no product loses its shade or size', () => {
  const written = Object.fromEntries(
    catalog.products.map((product) => [product.name, displayName(product)]),
  );
  expect(written).toMatchObject({
    'TINTE KUUL 8.1': 'Tinte Kuul 8.1 · Rubio claro',
    'KUUL PEROX 20V 135ML': 'Kuul Peróxido 20 vol 135 ml',
    'KUUL PEROX 20V Lt': 'Kuul Peróxido 20 vol 1 L',
    'KUUL CURE ME TRAT AGUACATE 1KG': 'Kuul Cure Me tratamiento aguacate 1 kg',
    'NEFERTITI ACOND ALMENDRAS 1LT': 'Nefertiti Acondicionador almendras 1 L',
    'BELCAPEL COLAGENO+QUERATINA': 'Belcapel colágeno + queratina',
  });
  for (const [name, title] of Object.entries(written)) {
    expect(title.match(/\d+(?:\.\d+)?/g) ?? [], name).toEqual(
      expect.arrayContaining(name.match(/\d+(?:\.\d+)?/g) ?? []),
    );
    // Only shades ("8CC"), acronyms and one line name keep their capitals.
    expect(title.replace(/\b(?:UHD|4EVER|\d+-?[A-Z]+)\b/g, ''), name).not.toMatch(/[A-ZÑ]{4,}/);
  }
});

test('names typed by staff stay as written', () => {
  const product = { id: 'X', name: 'Crema de Rosa Mosqueta', categorySlug: 'otros' } as const;
  expect(displayName(product)).toBe(product.name);
});

test('category filters read only what names say', () => {
  const dyes = catalog.products
    .filter((product) => product.categorySlug === 'tintes')
    .map((product) => ({ ...product, title: displayName(product) }));
  const chosen = { tipo: 'peroxido', marca: 'kuul', vol: '20' };
  expect(filterByFacets(dyes, chosen).map(({ name }) => name)).toEqual([
    'KUUL PEROX 20V 135ML',
    'KUUL PEROX 20V Lt',
  ]);
  // Volume and content are offered once they describe what is on screen.
  const offered = (selection: Record<string, string>) =>
    offeredFacets(dyes, selection, catalog.brands).map(({ key }) => key);
  expect(offered({})).toEqual(['tipo', 'marca']);
  expect(offered({ tipo: 'peroxido' })).toEqual(['tipo', 'marca', 'vol', 'contenido']);
  // A bleach sold with peroxide is a bleach.
  expect(
    filterByFacets(dyes, { tipo: 'peroxido' }).some(({ name }) => name.includes('DECOLORANTE')),
  ).toBe(false);
});
