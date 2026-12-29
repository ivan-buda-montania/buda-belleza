/**
 * Catalog search engine. Pure (no data imports) so it can be tested on its own.
 *
 * Every query word must match, in any order. Words are compared after folding accents,
 * plurals, POS shorthand and synonyms; a word nobody uses falls back to its closest spelling.
 */

export interface SearchDocument {
  id: string;
  name: string;
  sku: string;
  brand?: string;
  category?: string;
}

export interface SearchResults {
  /** Product id → relevance (higher is better). */
  scores: ReadonlyMap<string, number>;
  /** True when nothing matched every word and these are the closest partial matches. */
  approximate: boolean;
}

/** Accent-insensitive comparison: «Fantasía» must match a typed "fantasia". */
export function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** First word of each group is the canonical form; the rest is POS shorthand and shopper wording. */
const SYNONYM_GROUPS = [
  ['shampoo', 'shampo', 'champu', 'champo', 'champoo', 'shampu', 'sh'],
  ['acondicionador', 'acond', 'enjuague', 'conditioner'],
  ['tinte', 'tintura', 'tin'],
  ['tratamiento', 'trat', 'treatment'],
  ['peroxido', 'perox', 'oxidante', 'revelador', 'oxigenada'],
  ['decolorante', 'dec', 'bleach'],
  ['ampolleta', 'amp', 'ampolla', 'ampula'],
  ['mascarilla', 'mask', 'mascara'],
  ['matizador', 'matiz', 'matizante'],
  ['keratina', 'queratina', 'keratin'],
  ['cera', 'wax'],
  ['crema', 'cream'],
  ['aceite', 'oil'],
  ['rizo', 'curl', 'curly', 'chino', 'rizado'],
  ['alaciador', 'alaciante', 'alisador', 'alisado', 'lacio'],
  ['fijador', 'fijacion', 'fix', 'laca'],
  ['fantasia', 'f'],
  ['almendra', 'alm'],
  ['aspecto', 'asp', 'aspec'],
  ['desmanchador', 'desm', 'quitamanchas'],
  ['temporal', 'temp'],
  ['reflejo', 'reflect', 'ref'],
  ['grande', 'gde'],
] as const;

const SYNONYMS = new Map<string, string>(
  SYNONYM_GROUPS.flatMap(([canonical, ...rest]) => rest.map((word) => [word, canonical] as const)),
);

/** Words that carry no product information in a query. */
const STOPWORDS = new Set(
  'a al con de del e el en la las lo los no num numero o para por sin tono un una y'.split(' '),
);

const NUMERIC = /^\d/;

function singular(word: string) {
  return word.length > 4 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

function canonical(word: string) {
  if (NUMERIC.test(word)) return word;
  const direct = SYNONYMS.get(word);
  if (direct) return direct;
  const base = singular(word);
  return SYNONYMS.get(base) ?? base;
}

/** Joins measures so "300 ml", "300ML", "20 vol" and "1 litro" compare equal to the POS spelling. */
function normalizeMeasures(text: string) {
  return (
    text
      // Shades are typed as 6.3, 6,3 or 6/3.
      .replace(/(\d)[,/](?=\d)/g, '$1.')
      .replace(/(\d)\s*(?:volumenes|volumen|vol|v)\b/g, '$1v')
      .replace(/(\d)\s*(?:litros|litro|lts|lt|l)\b/g, '$1lt')
      .replace(/(\d)\s*(?:mililitros|ml)\b/g, '$1ml')
      .replace(/(\d)\s*(?:gramos|grs|gr|g)\b/g, '$1g')
      .replace(/\b1000ml\b/g, '1lt')
  );
}

function split(text: string) {
  return (normalizeMeasures(normalizeText(text)).match(/\d+(?:\.\d+)*[a-z]*|[a-z][a-z0-9]*/g) ??
    []) as string[];
}

export function tokenize(text: string) {
  return split(text).map(canonical);
}

/** Optimal string alignment distance, abandoned once it exceeds `max`. */
function editDistance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, beforePrevious[j - 2] + 1);
      }
      row.push(value);
    }
    if (Math.min(...row) > max) return max + 1;
    beforePrevious = previous;
    previous = row;
  }
  return previous[b.length];
}

interface IndexedDocument {
  id: string;
  sku: string;
  name: string[];
  brand: string[];
  category: string[];
}

function wordScore(token: string, word: string) {
  if (word === token) return 3;
  if (NUMERIC.test(token)) {
    if (!word.startsWith(token)) return 0;
    const rest = word.slice(token.length);
    // "300" finds "300ml". A whole level ("6") also finds its shades ("6.3"), but an exact
    // shade never drifts: "6.3" must not offer "6.31".
    if (/^[a-z]+$/.test(rest)) return 2;
    return !token.includes('.') && rest.startsWith('.') ? 1 : 0;
  }
  if (token.length >= 2 && word.startsWith(token)) return 2;
  if (token.length >= 4 && word.includes(token)) return 1;
  return 0;
}

const best = (token: string, words: string[]) =>
  words.reduce((top, word) => Math.max(top, wordScore(token, word)), 0);

/** 0 means the word is absent from the product. Names outweigh brands, brands outweigh categories. */
function tokenScore(token: string, document: IndexedDocument) {
  const text = Math.max(
    best(token, document.name) * 4,
    best(token, document.brand) * 3,
    best(token, document.category),
  );
  const isCode = token.length >= 4 && /\d/.test(token) && document.sku.includes(token);
  return Math.max(text, isCode ? 10 : 0);
}

export function createSearch(documents: SearchDocument[]) {
  const index: IndexedDocument[] = documents.map((document) => ({
    id: document.id,
    sku: normalizeText(document.sku),
    name: tokenize(document.name),
    brand: tokenize(document.brand ?? ''),
    category: tokenize(document.category ?? ''),
  }));

  const vocabulary = new Set([
    ...SYNONYMS.keys(),
    ...index.flatMap((document) => [...document.name, ...document.brand, ...document.category]),
  ]);

  /** Closest known spellings of a word that matches nothing as typed. */
  function corrections(token: string) {
    if (NUMERIC.test(token) || token.length < 4) return [];
    const max = token.length >= 8 ? 2 : 1;
    let closest = max;
    let found: string[] = [];
    for (const word of vocabulary) {
      if (word.length < 4 || NUMERIC.test(word)) continue;
      const distance = editDistance(token, word, closest);
      if (distance > closest) continue;
      if (distance < closest) found = [];
      closest = distance;
      found.push(canonical(word));
    }
    return [...new Set(found)];
  }

  function matchesFor(token: string) {
    const scores = new Map<string, number>();
    for (const document of index) {
      const score = tokenScore(token, document);
      if (score > 0) scores.set(document.id, score);
    }
    return scores;
  }

  function run(query: string): SearchResults {
    const words = split(query);
    const meaningful = words.filter((word) => !STOPWORDS.has(word));
    const tokens = [...new Set((meaningful.length > 0 ? meaningful : words).map(canonical))];
    if (tokens.length === 0) return { scores: new Map(), approximate: false };

    const perToken = tokens.map((token) => {
      const exact = matchesFor(token);
      if (exact.size > 0) return exact;
      const merged = new Map<string, number>();
      for (const word of corrections(token)) {
        for (const [id, score] of matchesFor(word)) {
          merged.set(id, Math.max(merged.get(id) ?? 0, score / 2));
        }
      }
      return merged;
    });

    const hits = new Map<string, { words: number; score: number }>();
    for (const matches of perToken) {
      for (const [id, score] of matches) {
        const hit = hits.get(id) ?? { words: 0, score: 0 };
        hits.set(id, { words: hit.words + 1, score: hit.score + score });
      }
    }

    const mostWords = Math.max(0, ...[...hits.values()].map((hit) => hit.words));
    // One word out of several is noise, not a near miss — except in two-word queries.
    const enough = mostWords === tokens.length || mostWords >= Math.max(1, tokens.length - 1);
    const scores = new Map<string, number>();
    if (enough) {
      for (const [id, hit] of hits) if (hit.words === mostWords) scores.set(id, hit.score);
    }
    return { scores, approximate: scores.size > 0 && mostWords < tokens.length };
  }

  let last: { query: string; results: SearchResults } | undefined;

  /** Remembers the latest query: the grid and every facet count ask for the same one. */
  return function search(query: string): SearchResults {
    if (last?.query !== query) last = { query, results: run(query) };
    return last.results;
  };
}
