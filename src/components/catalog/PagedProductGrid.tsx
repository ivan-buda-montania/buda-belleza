import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatInteger } from '../../lib/format';
import type { Product } from '../../types/product';
import { ProductGrid } from '../product/ProductGrid';
import { Button } from '../ui/Button';

const PAGE_SIZE = 24;

interface PagedProductGridProps {
  products: Product[];
  /** Identifies the current result set: a new key starts again from the first page. */
  resetKey: string;
  columns?: 3 | 4;
  emptyMessage?: string;
  emptyAction?: ReactNode;
}

export function PagedProductGrid({
  products,
  resetKey,
  columns,
  emptyMessage,
  emptyAction,
}: PagedProductGridProps) {
  const [page, setPage] = useState({ key: resetKey, count: PAGE_SIZE });
  const statusRef = useRef<HTMLParagraphElement>(null);
  const focusStatus = useRef(false);

  const count = page.key === resetKey ? page.count : PAGE_SIZE;
  const visible = products.slice(0, count);
  const hasMore = visible.length < products.length;

  // The button unmounts once everything is loaded, so hand focus to the status line.
  useEffect(() => {
    if (!focusStatus.current) return;
    focusStatus.current = false;
    statusRef.current?.focus();
  }, [count]);

  return (
    <>
      <h2 className="sr-only">Productos</h2>
      <ProductGrid
        products={visible}
        eager={4}
        columns={columns}
        emptyMessage={emptyMessage}
        emptyAction={emptyAction}
      />
      {products.length > 0 && (
        <div className="mt-8 flex flex-col items-center gap-4">
          <p ref={statusRef} tabIndex={-1} className="text-ink-500 text-sm tabular-nums">
            Mostrando {formatInteger(visible.length)} de {formatInteger(products.length)}
          </p>
          {hasMore && (
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                const next = count + PAGE_SIZE;
                focusStatus.current = next >= products.length;
                setPage({ key: resetKey, count: next });
              }}
            >
              Ver más productos
            </Button>
          )}
        </div>
      )}
    </>
  );
}
