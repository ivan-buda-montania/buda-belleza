import { IMG } from '../lib/images';
import type { Category } from '../types/category';
import { getProductsByCategory } from './products';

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

/** Only categories with published products, counted from the catalog. */
export const categories: Category[] = categoryDefinitions
  .map((category) => ({ ...category, productCount: getProductsByCategory(category.slug).length }))
  .filter((category) => category.productCount > 0);

export function getCategoryBySlug(slug: string) {
  return categories.find((category) => category.slug === slug);
}
