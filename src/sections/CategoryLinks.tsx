import { CategoryLinkCard } from '../components/catalog/CategoryLinkCard';
import { categories } from '../data/categories';

export function CategoryLinks() {
  return (
    <section aria-labelledby="categorias-title" className="shell pt-5 sm:pt-8">
      <h2 id="categorias-title" className="sr-only">
        Categorías
      </h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4">
        {categories.map((category) => (
          <li key={category.slug}>
            <CategoryLinkCard category={category} />
          </li>
        ))}
      </ul>
    </section>
  );
}
