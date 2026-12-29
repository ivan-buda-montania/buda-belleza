export type CategorySlug =
  'tintes' | 'capilar' | 'barberia' | 'unas' | 'accesorios' | 'cosmeticos' | 'otros';

export interface Category {
  slug: CategorySlug;
  name: string;
  /** Short editorial line used in the menu and on category pages. */
  tagline: string;
  icon: string;
  /** Unsplash id — resolve through `unsplashUrl` in `lib/images`. */
  imageId: string;
  /** Published products in this category, counted from the catalog. */
  productCount: number;
}
