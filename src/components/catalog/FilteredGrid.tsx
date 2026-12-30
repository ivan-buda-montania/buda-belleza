import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { brands } from '../../data/brands';
import { FACETS, filterByFacets, offeredFacets, type Selection } from '../../lib/facets';
import { formatProductCount } from '../../lib/format';
import { isSortKey, sortProducts, type SortKey } from '../../lib/sort';
import type { Product } from '../../types/product';
import { Button } from '../ui/Button';
import { FacetRows } from './FacetRows';
import { PagedProductGrid } from './PagedProductGrid';
import { SortSelect } from './SortSelect';

/** With fewer products than this, looking is faster than filtering. */
const WORTH_FILTERING = 12;

/** The products of a category or a brand, with the filters that make sense for them. */
export function FilteredGrid({ products, id }: { products: Product[]; id: string }) {
  const [params, setParams] = useSearchParams();
  const sortParam = params.get('orden');
  const sort: SortKey = isSortKey(sortParam) ? sortParam : 'relevancia';
  const choices = params.toString();

  const { sorted, facets, selection } = useMemo(() => {
    const chosen = new URLSearchParams(choices);
    const selection: Selection = {};
    for (const { key, read } of FACETS) {
      // An address with a value nobody has is read as if it were not there.
      const value = chosen.get(key);
      if (value && products.some((product) => read(product).includes(value))) {
        selection[key] = value;
      }
    }
    return {
      selection,
      facets: products.length > WORTH_FILTERING ? offeredFacets(products, selection, brands) : [],
      sorted: sortProducts(filterByFacets(products, selection), sort),
    };
  }, [products, choices, sort]);

  // Filters live in the address: they survive going back from a product and can be shared.
  const choose = (key: string, value?: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const clear = () => setParams(sort === 'relevancia' ? {} : { orden: sort }, { replace: true });

  return (
    <>
      {facets.length > 0 && <FacetRows facets={facets} selection={selection} onChoose={choose} />}
      <div className="mb-4 flex min-h-11 flex-wrap items-center gap-2">
        <p aria-live="polite" className="text-ink-600 mr-auto text-sm tabular-nums">
          {formatProductCount(sorted.length)}
        </p>
        {Object.keys(selection).length > 0 && (
          <Button variant="ghost" onClick={clear} className="px-3!">
            Quitar filtros
          </Button>
        )}
        <SortSelect
          value={sort}
          onChange={(value) => choose('orden', value === 'relevancia' ? undefined : value)}
        />
      </div>
      <PagedProductGrid
        products={sorted}
        resetKey={`${id}?${choices}`}
        columns={4}
        emptyMessage="No hay productos con esa combinación."
        emptyAction={
          <Button variant="outline" onClick={clear}>
            Quitar filtros
          </Button>
        }
      />
    </>
  );
}
