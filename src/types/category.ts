/** The ones the site comes with. Staff can add more, so products carry any text. */
export type CategorySlug =
  'tintes' | 'capilar' | 'barberia' | 'unas' | 'accesorios' | 'cosmeticos' | 'otros';

export interface Category {
  slug: string;
  name: string;
  /** Short editorial line used in the menu and on category pages. */
  tagline: string;
  /** How to choose here, in the store's own words. One entry per paragraph. */
  guide: string[];
  icon: string;
  /** Unsplash id — resolve through `unsplashUrl` in `lib/images`. */
  imageId: string;
  /** Published products in this category, counted from the catalog. */
  productCount: number;
}

/** A category added by staff in the panel. */
export interface CustomCategory {
  slug: string;
  name: string;
}
