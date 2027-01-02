import { IMG } from '../lib/images.ts';
import type { Category, CustomCategory } from '../types/category.ts';

/** The categories the site comes with. No catalog data, so the backend can read them too. */
export const categoryDefinitions: Omit<Category, 'productCount'>[] = [
  {
    slug: 'tintes',
    name: 'Tintes y Color',
    tagline: 'Tintes, decolorantes, peróxidos y matizadores',
    guide: [
      'Si ya sabes tu número, entra a los tonos de tu marca: están ordenados del más oscuro al más claro. El primer número es el nivel, donde 1 es negro y 10 es rubio clarísimo; lo que sigue, números o letras, es el matiz.',
      'Para completar el servicio, toca «Peróxidos» y elige el volumen que indica tu tinte o decolorante. La proporción de mezcla cambia según la marca: sigue siempre la de tu empaque y haz antes la prueba de alergia.',
    ],
    icon: 'Palette',
    imageId: IMG.catTintes,
  },
  {
    slug: 'capilar',
    name: 'Tratamiento Capilar',
    tagline: 'Shampoo, mascarillas, ampolletas y styling',
    guide: [
      '¿Buscas algo en particular? Filtra por tipo: shampoos, mascarillas, ampolletas, sedas o productos para peinar. En «Cabello» separamos los que son para rizos, cabello teñido, maltratado, con frizz o con canas, tal como lo dice su nombre.',
      'Los matizadores se eligen por color: los violetas apagan reflejos amarillos y los azules, los anaranjados. Si dudas entre dos, mándanos una foto por WhatsApp.',
    ],
    icon: 'Droplets',
    imageId: IMG.catCapilar,
  },
  {
    slug: 'barberia',
    name: 'Barbería',
    tagline: 'Afeitado y cuidado de barba',
    guide: [
      'Lo que usa la silla y lo que se lleva el cliente: gel para afeitar y after shave para el servicio; shampoo, pomada y ceras para barba y cabello. Entre las ceras, «Matte» es la de acabado mate.',
    ],
    icon: 'Scissors',
    imageId: IMG.catBarberia,
  },
  {
    slug: 'unas',
    name: 'Uñas',
    tagline: 'Productos para uñas',
    guide: [
      'Productos para el cuidado y arreglo de las uñas. Si no ves lo que usas, pregúntanos por WhatsApp.',
    ],
    icon: 'Sparkles',
    imageId: IMG.catUnas,
  },
  {
    slug: 'accesorios',
    name: 'Accesorios',
    tagline: 'Herramienta y complementos',
    guide: [
      'Herramienta y complementos para el salón. Es una sección corta: si te falta algo, dinos qué usas y lo revisamos por WhatsApp.',
    ],
    icon: 'ShoppingBag',
    imageId: IMG.catAccesorios,
  },
  {
    slug: 'cosmeticos',
    name: 'Cosméticos',
    tagline: 'Maquillaje y cuidado facial',
    guide: ['Parches de hidrogel para el contorno de ojos, también en paquete de 10 piezas.'],
    icon: 'Sparkle',
    imageId: IMG.catCosmeticos,
  },
  {
    slug: 'otros',
    name: 'Otros productos',
    tagline: 'Pies, depilación y kits',
    guide: [
      'Aquí va lo que no es para el cabello: cuidado de pies, depilación y desinfectante. También está el kit para piojos.',
    ],
    icon: 'Package',
    imageId: IMG.warehouseLineup,
  },
];

/** Those and the ones staff added, which go before «Otros productos». */
export function allCategories(custom: CustomCategory[] = []) {
  const others = categoryDefinitions.filter(({ slug }) => slug === 'otros');
  return [
    ...categoryDefinitions.filter(({ slug }) => slug !== 'otros'),
    ...custom.map(({ slug, name }): Omit<Category, 'productCount'> => ({
      slug,
      name,
      tagline: `Productos de ${name}`,
      guide: [],
      icon: 'Package',
      imageId: IMG.warehouseLineup,
    })),
    ...others,
  ];
}
