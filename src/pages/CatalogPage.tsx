import { SlidersHorizontal, X } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FilterPanel, TAG_LABELS } from '../components/catalog/FilterPanel';
import { PagedProductGrid } from '../components/catalog/PagedProductGrid';
import { SortSelect } from '../components/catalog/SortSelect';
import { WhatsAppIcon } from '../components/icons/SocialIcons';
import { Button, ButtonAnchor } from '../components/ui/Button';
import { brands, getBrandById } from '../data/brands';
import { categories, getCategoryBySlug } from '../data/categories';
import { products } from '../data/products';
import { productMatches, searchCatalog } from '../lib/catalog-search';
import { cn } from '../lib/cn';
import { formatInteger } from '../lib/format';
import { isSortKey, sortProducts, type SortKey } from '../lib/sort';
import { buildWhatsappHref, missingProductWhatsappMessage } from '../lib/whatsapp';
import { trackSearch } from '../lib/track';
import type { CategorySlug } from '../types/category';
import type { ProductTag } from '../types/product';

const TAG_VALUES: ProductTag[] = ['bestseller', 'new'];
const CATEGORY_SLUGS = new Set<string>(categories.map((category) => category.slug));
const BRAND_IDS = new Set<string>(brands.map((brand) => brand.id));

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

function parseList(value: string | null) {
  return (value ?? '').split(',').filter(Boolean);
}

interface ActiveChip {
  key: string;
  label: string;
  onRemove: () => void;
}

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sheetId = useId();

  const [sheetOpen, setSheetOpen] = useState(false);

  const sheetRef = useRef<HTMLDivElement>(null);
  const sheetCloseRef = useRef<HTMLButtonElement>(null);

  const catParam = searchParams.get('cat');
  const brandParam = searchParams.get('marca');
  const tagParam = searchParams.get('tag');
  const urlQuery = searchParams.get('q') ?? '';
  const sortParam = searchParams.get('orden');
  const sort: SortKey = isSortKey(sortParam) ? sortParam : 'relevancia';

  const selectedCategories = useMemo(
    () => parseList(catParam).filter((slug): slug is CategorySlug => CATEGORY_SLUGS.has(slug)),
    [catParam],
  );
  const selectedBrands = useMemo(
    () => parseList(brandParam).filter((id) => BRAND_IDS.has(id)),
    [brandParam],
  );
  const selectedTags = useMemo(
    () =>
      parseList(tagParam).filter((tag): tag is ProductTag =>
        TAG_VALUES.includes(tag as ProductTag),
      ),
    [tagParam],
  );

  useEffect(() => {
    document.title = 'Catálogo — Buda Belleza';
  }, []);

  const updateParams = useCallback(
    (mutate: (next: URLSearchParams) => void) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          mutate(next);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const toggleValue = useCallback(
    (key: string, value: string) => {
      updateParams((next) => {
        const current = parseList(next.get(key));
        const updated = current.includes(value)
          ? current.filter((entry) => entry !== value)
          : [...current, value];
        if (updated.length > 0) next.set(key, updated.join(','));
        else next.delete(key);
      });
    },
    [updateParams],
  );

  const handleToggleCategory = useCallback(
    (slug: CategorySlug) => toggleValue('cat', slug),
    [toggleValue],
  );
  const handleToggleBrand = useCallback((id: string) => toggleValue('marca', id), [toggleValue]);
  const handleToggleTag = useCallback((tag: ProductTag) => toggleValue('tag', tag), [toggleValue]);

  const handleClearFilters = useCallback(() => {
    updateParams((next) => {
      for (const key of ['cat', 'marca', 'tag']) next.delete(key);
    });
  }, [updateParams]);

  const handleClearAll = useCallback(() => {
    updateParams((next) => {
      for (const key of ['cat', 'marca', 'tag', 'q']) next.delete(key);
    });
  }, [updateParams]);

  const term = urlQuery.trim();
  const approximate = term.length > 0 && searchCatalog(term).approximate;

  const filtered = useMemo(
    () =>
      products.filter((product) => {
        if (selectedCategories.length > 0 && !selectedCategories.includes(product.categorySlug)) {
          return false;
        }
        if (
          selectedBrands.length > 0 &&
          (product.brandId === undefined || !selectedBrands.includes(product.brandId))
        ) {
          return false;
        }
        if (selectedTags.length > 0 && !selectedTags.some((tag) => product.tags?.includes(tag))) {
          return false;
        }
        if (!productMatches(product, term)) return false;
        return true;
      }),
    [selectedCategories, selectedBrands, selectedTags, term],
  );

  const sorted = useMemo(() => sortProducts(filtered, sort, term), [filtered, sort, term]);

  useEffect(() => {
    // Without the filters: they are not what the shopper was looking for.
    if (term) trackSearch(term, searchCatalog(term).scores.size > 0);
  }, [term]);

  const activeFilterCount = selectedCategories.length + selectedBrands.length + selectedTags.length;

  const activeChips = useMemo<ActiveChip[]>(() => {
    const chips: ActiveChip[] = [];

    if (term.length > 0) {
      chips.push({
        key: 'q',
        label: `Búsqueda: «${term}»`,
        onRemove: () => {
          updateParams((next) => next.delete('q'));
        },
      });
    }

    for (const slug of selectedCategories) {
      const category = getCategoryBySlug(slug);
      chips.push({
        key: `cat-${slug}`,
        label: category?.name ?? slug,
        onRemove: () => handleToggleCategory(slug),
      });
    }

    for (const id of selectedBrands) {
      chips.push({
        key: `marca-${id}`,
        label: getBrandById(id)?.name ?? id,
        onRemove: () => handleToggleBrand(id),
      });
    }

    for (const tag of selectedTags) {
      chips.push({
        key: `tag-${tag}`,
        label: TAG_LABELS[tag],
        onRemove: () => handleToggleTag(tag),
      });
    }

    return chips;
  }, [
    term,
    selectedCategories,
    selectedBrands,
    selectedTags,
    updateParams,
    handleToggleCategory,
    handleToggleBrand,
    handleToggleTag,
  ]);

  const closeSheet = useCallback(() => setSheetOpen(false), []);

  useEffect(() => {
    if (!sheetOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow, paddingRight } = document.body.style;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    sheetCloseRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSheetOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !sheetRef.current) return;

      const focusable = Array.from(sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !sheetRef.current.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !sheetRef.current.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    const desktop = window.matchMedia('(min-width: 1024px)');
    const onBreakpointChange = () => {
      if (desktop.matches) setSheetOpen(false);
    };

    document.addEventListener('keydown', onKeyDown);
    desktop.addEventListener('change', onBreakpointChange);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      desktop.removeEventListener('change', onBreakpointChange);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      previouslyFocused?.focus();
    };
  }, [sheetOpen]);

  const filterPanel = (
    <FilterPanel
      selectedCategories={selectedCategories}
      onToggleCategory={handleToggleCategory}
      selectedBrands={selectedBrands}
      onToggleBrand={handleToggleBrand}
      selectedTags={selectedTags}
      onToggleTag={handleToggleTag}
      onClear={handleClearFilters}
      resultCount={sorted.length}
      searchTerm={term}
    />
  );

  return (
    <>
      <section aria-labelledby="catalogo-title" className="shell pt-5 pb-10 sm:pt-8">
        <h1 id="catalogo-title" className="font-display text-display-lg text-ink-900 font-medium">
          {term ? `Resultados para «${term}»` : 'Catálogo'}
        </h1>

        <div className="mt-4 grid gap-8 lg:grid-cols-[17rem_1fr] xl:gap-10">
          <aside className="no-scrollbar sticky top-32 -m-1 hidden max-h-[calc(100vh-9rem)] self-start overflow-y-auto p-1 lg:block">
            <div className="bg-surface rounded-panel ring-ink-900/[0.05] p-5 shadow-[var(--shadow-e1)] ring-1">
              {filterPanel}
            </div>
          </aside>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="outline"
                onClick={() => setSheetOpen(true)}
                aria-expanded={sheetOpen}
                aria-controls={sheetId}
                className="px-4! lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Filtros
                {activeFilterCount > 0 && (
                  <span className="bg-brand-600 grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[0.6875rem] leading-none font-bold text-white tabular-nums">
                    {activeFilterCount}
                    <span className="sr-only"> filtros activos</span>
                  </span>
                )}
              </Button>
              <SortSelect
                value={sort}
                onChange={(value) =>
                  updateParams((next) => {
                    if (value === 'relevancia') next.delete('orden');
                    else next.set('orden', value);
                  })
                }
              />
              <p aria-live="polite" className="text-ink-500 ml-auto text-sm tabular-nums">
                <span className="text-ink-900 font-semibold">{formatInteger(sorted.length)}</span>{' '}
                {sorted.length === 1 ? 'producto' : 'productos'}
              </p>
            </div>

            {activeChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={`Quitar filtro ${chip.label}`}
                    className="border-line-strong bg-surface text-ink-700 hover:border-brand-300 hover:text-brand-700 inline-flex h-11 max-w-full cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors"
                  >
                    <span className="truncate">{chip.label}</span>
                    <X aria-hidden="true" className="text-ink-500 h-3.5 w-3.5 shrink-0" />
                  </button>
                ))}
                {activeChips.length > 1 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-ink-600 hover:text-brand-700 h-11 cursor-pointer px-2 text-sm font-semibold underline underline-offset-4"
                  >
                    Limpiar todo
                  </button>
                )}
              </div>
            )}

            {approximate && sorted.length > 0 && (
              <p className="bg-gold-50 text-ink-800 ring-gold-200 rounded-card px-4 py-3 text-sm ring-1">
                No encontramos exactamente «{term}». Estos son los productos más parecidos.
              </p>
            )}

            <PagedProductGrid
              products={sorted}
              resetKey={searchParams.toString()}
              columns={3}
              emptyMessage={
                term
                  ? `Sin resultados para «${term}»`
                  : 'No encontramos productos con estos filtros.'
              }
              emptyAction={
                <div className="flex flex-wrap justify-center gap-2.5">
                  <Button variant="outline" onClick={handleClearAll}>
                    Ver todo el catálogo
                  </Button>
                  {term && (
                    <ButtonAnchor
                      href={buildWhatsappHref(missingProductWhatsappMessage(term))}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <WhatsAppIcon className="h-4 w-4" aria-hidden="true" />
                      Preguntar por WhatsApp
                    </ButtonAnchor>
                  )}
                </div>
              }
            />
          </div>
        </div>
      </section>

      <div
        aria-hidden="true"
        onClick={closeSheet}
        className={cn(
          'bg-ink-950/50 fixed inset-0 z-[60] backdrop-blur-sm transition-opacity duration-300 ease-[var(--ease-out-quint)] lg:hidden',
          sheetOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      <div
        ref={sheetRef}
        id={sheetId}
        role="dialog"
        aria-modal="true"
        aria-label="Filtros del catálogo"
        aria-hidden={!sheetOpen}
        className={cn(
          'bg-surface rounded-t-panel-lg fixed inset-x-0 bottom-0 z-[65] flex max-h-[85vh] flex-col shadow-[var(--shadow-e4)] lg:hidden',
          'transition-[translate,visibility] duration-[320ms] ease-[var(--ease-out-quint)]',
          sheetOpen ? 'visible translate-y-0' : 'pointer-events-none invisible translate-y-full',
        )}
      >
        <div className="relative shrink-0 px-5 pt-3">
          <span aria-hidden="true" className="bg-ink-200 mx-auto block h-1.5 w-12 rounded-full" />
          <button
            ref={sheetCloseRef}
            type="button"
            onClick={closeSheet}
            aria-label="Cerrar los filtros"
            className="text-ink-500 hover:bg-ink-100 hover:text-ink-900 absolute top-1 right-3 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-colors duration-250 ease-[var(--ease-out-quint)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-4">{filterPanel}</div>

        <div className="border-line bg-surface border-t px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button variant="primary" size="lg" onClick={closeSheet} className="w-full">
            Ver {formatInteger(sorted.length)} {sorted.length === 1 ? 'producto' : 'productos'}
          </Button>
        </div>
      </div>
    </>
  );
}
