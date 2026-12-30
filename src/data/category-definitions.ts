import { IMG } from '../lib/images.ts';
import type { Category } from '../types/category.ts';

/** Every category staff can use. No catalog data, so the backend can read it too. */
export const categoryDefinitions: Omit<Category, 'productCount'>[] = [
  {
    slug: 'tintes',
    name: 'Tintes y Color',
    tagline: 'Tintes, decolorantes, peróxidos y matizadores',
    icon: 'Palette',
    imageId: IMG.catTintes,
  },
  {
    slug: 'capilar',
    name: 'Tratamiento Capilar',
    tagline: 'Shampoo, mascarillas, ampolletas y styling',
    icon: 'Droplets',
    imageId: IMG.catCapilar,
  },
  {
    slug: 'barberia',
    name: 'Barbería',
    tagline: 'Afeitado y cuidado de barba',
    icon: 'Scissors',
    imageId: IMG.catBarberia,
  },
  {
    slug: 'unas',
    name: 'Uñas',
    tagline: 'Productos para uñas',
    icon: 'Sparkles',
    imageId: IMG.catUnas,
  },
  {
    slug: 'accesorios',
    name: 'Accesorios',
    tagline: 'Herramienta y complementos',
    icon: 'ShoppingBag',
    imageId: IMG.catAccesorios,
  },
  {
    slug: 'cosmeticos',
    name: 'Cosméticos',
    tagline: 'Maquillaje y cuidado facial',
    icon: 'Sparkle',
    imageId: IMG.catCosmeticos,
  },
  {
    slug: 'otros',
    name: 'Otros productos',
    tagline: 'Pies, depilación y kits',
    icon: 'Package',
    imageId: IMG.warehouseLineup,
  },
];
