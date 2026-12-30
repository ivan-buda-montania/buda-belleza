import {
  Camera,
  ClipboardList,
  FileSpreadsheet,
  LogOut,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AdminCatalog, AdminProduct, ProductInput } from '../../backend/src/catalog';
import { Logotype } from '../components/layout/Logotype';
import { Button } from '../components/ui/Button';
import { categoryDefinitions } from '../data/category-definitions';
import { mediaUrl } from '../data/source';
import { cn } from '../lib/cn';
import { formatInteger, formatPrice, formatProductCount } from '../lib/format';
import { createSearch } from '../lib/search';
import type { CategorySlug } from '../types/category';
import { ApiError, fetchCatalog, publish, saveProducts, uploadPhoto } from './api';
import { SignedOutError } from './auth';
import { Dialog, ErrorNote, errorMessage } from './Dialog';
import { ImportDialog } from './ImportDialog';
import { isPending, matchesFilter, toInput, type FilterKey } from './model';
import { OrdersView } from './OrdersView';
import { preparePhoto } from './photo';
import { ProductEditor } from './ProductEditor';

const PAGE_SIZE = 50;
const TOAST_MS = 10_000;

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'sin-foto', label: 'Sin foto' },
  { key: 'sin-precio', label: 'Sin precio' },
  { key: 'agotados', label: 'Agotados' },
  { key: 'ocultos', label: 'Ocultos' },
  { key: 'destacados', label: 'Destacados' },
  { key: 'pendientes', label: 'Por publicar' },
  { key: 'eliminados', label: 'Eliminados' },
];

type OpenDialog =
  | { kind: 'new' }
  | { kind: 'edit'; product: AdminProduct }
  | { kind: 'excel' }
  | { kind: 'publish' };

interface Toast {
  message: string;
  undo?: ProductInput[];
}

interface PanelProps {
  onSignOut: (reason?: string) => void;
}

export function Panel({ onSignOut }: PanelProps) {
  const [showsOrders, setShowsOrders] = useState(false);
  const [catalog, setCatalog] = useState<AdminCatalog>();
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('todos');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<OpenDialog>();
  const [toast, setToast] = useState<Toast>();
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  /** Ends the session when it has expired; anything else is the caller's to show. */
  const guard = useCallback(
    (error: unknown) => {
      if (error instanceof SignedOutError) onSignOut(error.message);
      return error;
    },
    [onSignOut],
  );

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setCatalog(await fetchCatalog());
    } catch (error) {
      setLoadError(errorMessage(guard(error)));
    }
  }, [guard]);

  useEffect(() => void load(), [load]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(undefined), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const latest = useRef(catalog);
  useEffect(() => {
    latest.current = catalog;
  }, [catalog]);

  /** Saves, updates the list and offers to undo. Throws so dialogs can show the reason. */
  const save = useCallback(
    async (inputs: ProductInput[], message: string, undoable = true) => {
      const before = new Map(latest.current?.products.map((product) => [product.id, product]));
      const undo: ProductInput[] = [];
      try {
        await saveProducts(inputs, (saved) => {
          for (const product of saved) {
            const previous = before.get(product.id);
            // Undoing an addition sends the product to Eliminados.
            undo.push({
              ...toInput(previous ?? { ...product, deleted: true }),
              rev: product.rev,
            });
          }
          setCatalog((current) => {
            if (!current) return current;
            const products = new Map(current.products.map((product) => [product.id, product]));
            for (const product of saved) products.set(product.id, product);
            return { ...current, products: [...products.values()] };
          });
        });
        setSelected(new Set());
        setToast({ message, undo: undoable ? undo : undefined });
      } catch (error) {
        guard(error);
        if (error instanceof ApiError && error.status === 409) void load();
        if (undo.length > 0) {
          setToast({ message: `Se guardaron ${undo.length} de ${inputs.length}`, undo });
        }
        throw error;
      }
    },
    [guard, load],
  );

  /** For actions outside a dialog, whose errors go to the page. */
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setActionError('');
    try {
      await action();
    } catch (error) {
      setActionError(errorMessage(guard(error)));
    } finally {
      setBusy(false);
    }
  };

  const products = catalog?.products;
  const brandNames = useMemo(
    () => new Map(catalog?.brands.map((brand) => [brand.id, brand.name])),
    [catalog?.brands],
  );
  const search = useMemo(
    () =>
      createSearch(
        (products ?? []).map((product) => ({
          id: product.id,
          name: product.name,
          sku: product.id,
          brand: brandNames.get(product.brandId ?? ''),
        })),
      ),
    [products, brandNames],
  );

  const inCategory = useMemo(
    () => (products ?? []).filter((product) => !category || product.categorySlug === category),
    [products, category],
  );
  const published = catalog?.published ?? null;
  const counts = useMemo(
    () =>
      new Map(
        FILTERS.map(({ key }) => [
          key,
          inCategory.filter((product) => matchesFilter(product, key, published)).length,
        ]),
      ),
    [inCategory, published],
  );
  const results = useMemo(() => {
    const list = inCategory.filter((product) => matchesFilter(product, filter, published));
    const byName = (a: AdminProduct, b: AdminProduct) =>
      a.name.localeCompare(b.name, 'es-MX', { numeric: true });
    if (!query.trim()) return list.sort(byName);
    const { scores } = search(query);
    return list
      .filter((product) => scores.has(product.id))
      .sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) || byName(a, b));
  }, [inCategory, filter, published, query, search]);

  if (!catalog) {
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        {loadError ? (
          <div className="flex max-w-sm flex-col gap-4">
            <ErrorNote>{loadError}</ErrorNote>
            <Button onClick={() => void load()}>Reintentar</Button>
            <Button variant="ghost" onClick={() => onSignOut()}>
              Salir
            </Button>
          </div>
        ) : (
          <p role="status" className="text-ink-600">
            Cargando productos…
          </p>
        )}
      </main>
    );
  }

  if (showsOrders) return <OrdersView onBack={() => setShowsOrders(false)} guard={guard} />;

  const pending = catalog.products.filter((product) => isPending(product, published)).length;
  const visible = results.slice(0, page * PAGE_SIZE);
  // Only what is still on the filtered list can be changed in bulk.
  const chosen = results.filter((product) => selected.has(product.id));
  const resetView = () => {
    setPage(1);
    setSelected(new Set());
  };
  const changeSelected = (changes: Partial<ProductInput>, done: string) =>
    void run(() =>
      save(
        chosen.map((product) => ({ ...toInput(product), ...changes })),
        `${formatProductCount(chosen.length)}: ${done}`,
      ),
    );

  const quickPhoto = (product: AdminProduct, file?: File) => {
    if (!file) return;
    void run(async () => {
      const image = await uploadPhoto(await preparePhoto(file));
      await save([{ ...toInput(product), image }], 'Foto guardada');
    });
  };

  return (
    <div className="bg-canvas min-h-dvh pb-40">
      <header className="bg-surface border-line sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-16 max-w-4xl items-center gap-2 px-4">
          <Logotype className="mr-auto" />
          <button
            type="button"
            onClick={() => setShowsOrders(true)}
            aria-label="Pedidos"
            className="text-ink-700 hover:bg-ink-100 grid h-11 w-11 cursor-pointer place-items-center rounded-full"
          >
            <ClipboardList aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => onSignOut()}
            aria-label="Salir"
            className="text-ink-600 hover:bg-ink-100 grid h-11 w-11 cursor-pointer place-items-center rounded-full"
          >
            <LogOut aria-hidden="true" className="h-5 w-5" />
          </button>
          <Button
            disabled={pending === 0 || busy}
            onClick={() => setDialog({ kind: 'publish' })}
            className="px-5!"
          >
            Publicar{pending > 0 && ` (${formatInteger(pending)})`}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-4">
        <h1 className="sr-only">Panel de productos</h1>
        <div className="flex gap-2">
          <label className="bg-surface ring-line focus-within:ring-brand-500 flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full px-4 ring-1 focus-within:ring-2">
            <Search aria-hidden="true" className="text-ink-500 h-4 w-4 shrink-0" />
            <input
              type="search"
              aria-label="Buscar productos"
              placeholder="Nombre, marca o clave"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                resetView();
              }}
              className="placeholder:text-ink-500 h-full w-full min-w-0 bg-transparent text-base outline-none"
            />
          </label>
          <Button
            variant="outline"
            onClick={() => setDialog({ kind: 'excel' })}
            className="h-12! px-4!"
          >
            <FileSpreadsheet aria-hidden="true" className="h-4 w-4" />
            Excel
          </Button>
        </div>

        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1">
          {FILTERS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                resetView();
              }}
              className={cn(
                'h-11 shrink-0 cursor-pointer rounded-full border px-4 text-sm font-medium tabular-nums',
                filter === key
                  ? 'border-ink-900 bg-ink-900 text-white'
                  : 'border-line-strong bg-surface text-ink-700 hover:border-ink-900',
              )}
            >
              {label} {formatInteger(counts.get(key) ?? 0)}
            </button>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between gap-3">
          <select
            aria-label="Categoría"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              resetView();
            }}
            className="border-line-strong bg-surface text-ink-800 h-11 min-w-0 rounded-full border px-4 text-sm font-medium"
          >
            <option value="">Todas las categorías</option>
            {categoryDefinitions.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
          {filter !== 'eliminados' && results.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setSelected(
                  chosen.length === results.length
                    ? new Set()
                    : new Set(results.map((product) => product.id)),
                )
              }
              className="text-brand-700 h-11 shrink-0 cursor-pointer text-sm font-semibold"
            >
              {chosen.length === results.length
                ? 'Quitar selección'
                : `Seleccionar ${formatInteger(results.length)}`}
            </button>
          )}
        </div>

        <div className="mt-3 empty:hidden">
          <ErrorNote>{actionError}</ErrorNote>
        </div>

        {results.length === 0 ? (
          <p className="text-ink-600 py-16 text-center">
            {filter === 'sin-foto' && !query
              ? 'Todos los productos tienen foto.'
              : 'No hay productos aquí.'}
          </p>
        ) : (
          <ul
            aria-label="Productos"
            className="divide-line bg-surface ring-line mt-3 divide-y overflow-hidden rounded-2xl ring-1"
          >
            {visible.map((product) => (
              <li key={product.id} className="flex items-center gap-1 pr-2">
                {filter === 'eliminados' ? (
                  <span className="w-3" />
                ) : (
                  <label className="grid h-16 w-12 shrink-0 cursor-pointer place-items-center">
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${product.name}`}
                      checked={selected.has(product.id)}
                      onChange={(event) => {
                        const next = new Set(selected);
                        if (event.target.checked) next.add(product.id);
                        else next.delete(product.id);
                        setSelected(next);
                      }}
                      className="accent-brand-600 h-5 w-5"
                    />
                  </label>
                )}
                <button
                  type="button"
                  disabled={product.deleted}
                  onClick={() => setDialog({ kind: 'edit', product })}
                  className="enabled:hover:text-brand-700 flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left enabled:cursor-pointer"
                >
                  <span className="ring-line h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-white ring-1">
                    {product.image && (
                      <img
                        src={mediaUrl(product.image)}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-contain"
                      />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="text-ink-900 line-clamp-2 text-sm leading-snug font-semibold">
                      {product.name}
                    </span>
                    <span className="text-ink-600 mt-0.5 block text-xs tabular-nums">
                      {product.price === undefined ? 'Sin precio' : formatPrice(product.price)}
                      {product.soldOut && ' · Agotado'}
                      {!product.visible && ' · Oculto'}
                      {product.featured && ' · Destacado'}
                      {isPending(product, published) && (
                        <span className="text-brand-700 font-semibold"> · Por publicar</span>
                      )}
                    </span>
                  </span>
                </button>
                {product.deleted ? (
                  <Button
                    size="md"
                    variant="outline"
                    className="px-4!"
                    disabled={busy}
                    aria-label={`Restaurar ${product.name}`}
                    onClick={() =>
                      void run(() =>
                        save([{ ...toInput(product), deleted: false }], 'Producto restaurado'),
                      )
                    }
                  >
                    <RotateCcw aria-hidden="true" className="h-4 w-4" />
                    Restaurar
                  </Button>
                ) : (
                  !product.image && (
                    <label className="text-brand-700 hover:bg-brand-50 has-focus-visible:outline-brand-600 grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2">
                      <Camera aria-hidden="true" className="h-5 w-5" />
                      <input
                        type="file"
                        accept="image/*"
                        disabled={busy}
                        aria-label={`Agregar foto a ${product.name}`}
                        className="sr-only"
                        onChange={(event) => {
                          quickPhoto(product, event.target.files?.[0]);
                          event.target.value = '';
                        }}
                      />
                    </label>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
        {visible.length < results.length && (
          <div className="mt-5 text-center">
            <Button variant="outline" onClick={() => setPage(page + 1)}>
              Ver más ({formatInteger(results.length - visible.length)})
            </Button>
          </div>
        )}
      </main>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2.5 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div role="status" className="w-full max-w-md empty:hidden">
          {toast && (
            <div className="bg-ink-900 pointer-events-auto flex min-h-12 items-center justify-between gap-3 rounded-2xl py-1.5 pr-2 pl-4 text-sm text-white shadow-[var(--shadow-e4)]">
              {toast.message}
              {toast.undo && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const { undo } = toast;
                    setToast(undefined);
                    if (undo) void run(() => save(undo, 'Cambio deshecho', false));
                  }}
                  className="text-gold-300 h-11 shrink-0 cursor-pointer px-3 font-semibold"
                >
                  Deshacer
                </button>
              )}
            </div>
          )}
        </div>
        {chosen.length > 0 ? (
          <section
            aria-label="Cambiar seleccionados"
            className="bg-surface ring-line pointer-events-auto w-full max-w-2xl rounded-2xl p-3 shadow-[var(--shadow-e4)] ring-1"
          >
            <p className="text-ink-900 px-1 text-sm font-semibold">
              {formatProductCount(chosen.length)}{' '}
              {chosen.length === 1 ? 'seleccionado' : 'seleccionados'}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Button
                variant="subtle"
                disabled={busy}
                className="px-3!"
                onClick={() => changeSelected({ visible: true }, 'en la tienda')}
              >
                Mostrar
              </Button>
              <Button
                variant="subtle"
                disabled={busy}
                className="px-3!"
                onClick={() => changeSelected({ visible: false }, 'fuera de la tienda')}
              >
                Ocultar
              </Button>
              <Button
                variant="subtle"
                disabled={busy}
                className="px-3!"
                onClick={() => changeSelected({ featured: true }, 'en Destacados')}
              >
                Destacar
              </Button>
              <Button
                variant="subtle"
                disabled={busy}
                className="px-3!"
                onClick={() => changeSelected({ featured: false }, 'fuera de Destacados')}
              >
                No destacar
              </Button>
              <Button
                variant="subtle"
                disabled={busy}
                className="px-3!"
                onClick={() => changeSelected({ soldOut: true }, 'marcados como agotados')}
              >
                Agotado
              </Button>
              <Button
                variant="subtle"
                disabled={busy}
                className="px-3!"
                onClick={() => changeSelected({ soldOut: false }, 'disponibles otra vez')}
              >
                Disponible
              </Button>
              <select
                aria-label="Mover a otra categoría"
                value=""
                disabled={busy}
                onChange={(event) => {
                  const target = categoryDefinitions.find((c) => c.slug === event.target.value);
                  if (target) {
                    changeSelected(
                      { categorySlug: target.slug as CategorySlug },
                      `en ${target.name}`,
                    );
                  }
                }}
                className="bg-ink-100 text-ink-800 col-span-2 h-11 rounded-full px-4 text-sm font-semibold"
              >
                <option value="">Mover a categoría…</option>
                {categoryDefinitions.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          </section>
        ) : (
          <Button
            size="lg"
            variant="ink"
            className="pointer-events-auto"
            onClick={() => setDialog({ kind: 'new' })}
          >
            <Plus aria-hidden="true" className="h-5 w-5" />
            Nuevo producto
          </Button>
        )}
      </div>

      {(dialog?.kind === 'new' || dialog?.kind === 'edit') && (
        <ProductEditor
          product={dialog.kind === 'edit' ? dialog.product : undefined}
          brands={catalog.brands}
          onBrandCreated={(brand) =>
            setCatalog((now) => now && { ...now, brands: [...now.brands, brand] })
          }
          onSave={async (input, message) => {
            await save([input], message);
            setDialog(undefined);
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === 'excel' && (
        <ImportDialog
          products={catalog.products}
          brands={catalog.brands}
          onSave={async (inputs, message) => {
            await save(inputs, message);
            setDialog(undefined);
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === 'publish' && (
        <Dialog title="Publicar cambios" onClose={() => setDialog(undefined)} busy={busy}>
          <p className="text-ink-700 text-sm leading-relaxed">
            {pending === 1
              ? 'Un producto con cambios se verá en la tienda'
              : `${formatInteger(pending)} productos con cambios se verán en la tienda`}{' '}
            en unos 5 minutos, con sus precios y los que estén agotados.
          </p>
          <div className="mt-4 empty:hidden">
            <ErrorNote>{actionError}</ErrorNote>
          </div>
          <Button
            size="lg"
            className="mt-5 w-full"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const publication = await publish();
                setCatalog((now) => now && { ...now, published: publication });
                setDialog(undefined);
                setToast({ message: 'Publicado. Puede tardar 5 minutos en verse.' });
              })
            }
          >
            {busy ? 'Publicando…' : 'Publicar ahora'}
          </Button>
        </Dialog>
      )}
    </div>
  );
}
