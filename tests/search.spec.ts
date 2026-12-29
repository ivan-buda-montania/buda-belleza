import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { createSearch } from '../src/lib/search';

interface Catalog {
  brands: { id: string; name: string }[];
  products: { id: string; name: string; brandId?: string; categorySlug: string }[];
}

const catalog: Catalog = JSON.parse(readFileSync('src/data/catalog.json', 'utf8'));
const names = new Map(catalog.products.map((product) => [product.id, product.name]));
const search = createSearch(
  catalog.products.map((product) => ({
    id: product.id,
    name: product.name,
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
