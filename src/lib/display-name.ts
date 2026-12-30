/**
 * Turns the point of sale's names ("KUUL PEROX 20V 135ML") into what shoppers read ("Kuul
 * Peróxido 20 vol 135 ml"). Only for display: codes, orders and addresses keep the original.
 */
import type { CatalogProduct } from '../types/product.ts';
import { levelName, parseShade } from './shades.ts';

/** Shorthand and missing accents. Anything here is a common word, written in lower case. */
const WORDS: Record<string, string> = {
  // Shorthand
  acond: 'acondicionador',
  alm: 'almendras',
  amp: 'ampolleta',
  asp: 'aspecto',
  aspec: 'aspecto',
  dec: 'decolorante',
  depi: 'depilatoria',
  desm: 'desmanchadora',
  gde: 'grande',
  masc: 'mascarilla',
  mat: 'matizador',
  matiz: 'matizador',
  med: 'mediana',
  niv: 'niveles',
  'p/peinar': 'para peinar',
  perox: 'peróxido',
  postd: 'posdepilatoria',
  sh: 'shampoo',
  temp: 'temporal',
  termoprot: 'termoprotector',
  tin: 'de tinte',
  tr: 'tratamiento',
  trat: 'tratamiento',
  tratam: 'tratamiento',
  // Accents
  acido: 'ácido',
  anticaida: 'anticaída',
  argan: 'argán',
  bifasico: 'bifásico',
  colageno: 'colágeno',
  elastica: 'elástica',
  extrafijacion: 'extrafijación',
  fantasia: 'fantasía',
  fijacion: 'fijación',
  galon: 'galón',
  hialuronico: 'hialurónico',
  hidratacion: 'hidratación',
  humedo: 'húmedo',
  locion: 'loción',
  magico: 'mágico',
  metalico: 'metálico',
  neon: 'neón',
  oceano: 'océano',
  pasion: 'pasión',
  peroxido: 'peróxido',
  proteina: 'proteína',
  proteinas: 'proteínas',
  ref: 'ref.',
  tonico: 'tónico',
};

/** Common words already well written. The rest are names of product lines: "Fix Me", "Azoree". */
const COMMON = new Set(
  `a aceite acondicionador aditivo adorno afeitar aguacate alaciador alaciante almendra almendras
  aerosol aloe amarillo ampolleta anti aspecto azul barba biohidratante blanco bote botella bugambilia caballo
  cabello caja cana canas capilar caspa castaño celeste cera chica chocolate cobre cobrizo coco
  cola color con conchas control coral crema cromo de decolorante del depilar depilatoria
  desinfectante dorado el en enjuague estresado exfoliante extra extracto fantasía fases fijador frizz gel
  glamour grafito gris hierbas hidratante intensificador intensivo jalea jeans keratina kit lila
  limpieza lino liso libre macadamia magenta maltratado mascarilla matizador matizante media metal
  miel modeladora morado mousse muy natural naranja negra negro neutro no nutritivo obscuro ondulante oro
  para peinar pelo pie pies piojos plata platinado profunda profundo protector puntas
  queratina real reconstructor removedor reparadora retocador revitalizante rizador rizos rojo
  rojos rosa rosado rubio sales seda seductor serum shampoo silica sin sobre spray tarro telaraña termo
  temporal tela termoprotector teñido tijera tinte titanio tratamiento uva vegana verde vibrante viola violeta
  y`.split(/\s+/),
);

/** Names no rule would write well. */
const EXCEPTIONS: Record<string, string> = {
  'KUUL KIT ONDULANTE DE LT': 'Kuul Kit ondulante de 1 L',
  'NEFERTITI SHAMPOO MATIZADOR BLUE 3.8': 'Nefertiti Shampoo matizador Blue 3.8 L',
  'NEFERTITI ALACIA T': 'Nefertiti Alacia-T',
  'NEFERTITI AZOREE ANTI BAC Desinfectante': 'Nefertiti Azoree Anti Bac desinfectante',
  'TINTE UHD NUTRAPEL': 'Tinte Nutrapel UHD',
  'NEFERTITI SHAMPOO CHOCOLAT MAX 1 LT': 'Nefertiti Shampoo Chocola-T Max 1 L',
};

const UNITS: [RegExp, string][] = [
  [/(\d)\s*(?:vol\.?|v)(?![\p{L}])/giu, '$1 vol'],
  [/(\d)\s*(?:lts?|l)(?![\p{L}])/giu, '$1 L'],
  [/(\d)\s*ml(?![\p{L}])/giu, '$1 ml'],
  [/(\d)\s*(?:grs?|g)(?![\p{L}])/giu, '$1 g'],
  [/(\d)\s*kg(?![\p{L}])/giu, '$1 kg'],
  [/(\d)\s*oz(?![\p{L}])/giu, '$1 oz'],
  [/(\d)\s*pza(?![\p{L}])/giu, '$1 piezas'],
  [/\bcaja con (\d+)/i, 'con $1'],
  // "PEROX 20V LT" is the one-litre bottle; "SOBRE45GR" lost its space.
  [/(\d vol) lt$/i, '$1 1 L'],
  [/([\p{L}])(\d+ (?:g|ml)\b)/giu, '$1 $2'],
  [/(\p{L})\+(\p{L})/gu, '$1 + $2'],
];

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

function writeWord(word: string) {
  // Measures are already written.
  if (/^\d|^(?:vol|ml|g|kg|oz|L|piezas)$/.test(word)) return word;
  const key = word.toLowerCase().replace(/\.$/, '');
  if (Object.hasOwn(WORDS, key)) return WORDS[key];
  if (COMMON.has(key)) return key;
  return word
    .split(/([-+&])/)
    .map(capitalize)
    .join('');
}

/** Typed by a person, not by the till: left as is. */
const isWritten = (name: string) => !/\p{Lu}{3,}/u.test(name);

export function displayName(
  product: Pick<CatalogProduct, 'id' | 'name' | 'brandId' | 'categorySlug'>,
) {
  const name = product.name.trim();
  if (Object.hasOwn(EXCEPTIONS, name)) return EXCEPTIONS[name];

  const shade = parseShade(product);
  if (shade && product.brandId) {
    const brand = capitalize(product.brandId);
    if (shade.level) return `Tinte ${brand} ${shade.label} · ${levelName(shade.level)}`;
    const label = shade.label.replace(/^F /, 'FANTASIA ').split(/\s+/).map(writeWord).join(' ');
    return `Tinte ${brand} ${label}`;
  }
  if (isWritten(name)) return name;

  const measured = UNITS.reduce((text, [pattern, unit]) => text.replace(pattern, unit), name);
  const words = measured.split(/\s+/).map(writeWord);
  // "Kuul Peróxido 20 vol": the first word after the brand starts the name.
  const first = words[0].toLowerCase() === product.brandId ? 1 : 0;
  return words
    .map((word, index) => (index <= first ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(' ')
    .replace('Mister color', 'Mister Color');
}
