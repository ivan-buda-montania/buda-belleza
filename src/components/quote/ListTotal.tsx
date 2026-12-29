import type { QuoteLine } from '../../context/quote-store';
import { estimateTotal, excludedNote } from '../../lib/estimate';
import { formatPrice } from '../../lib/format';

export function ListTotal({ lines }: { lines: QuoteLine[] }) {
  const estimate = estimateTotal(lines);
  if (!estimate) return null;
  return (
    <div className="mb-2">
      <p className="text-ink-900 flex items-baseline justify-between gap-3 font-semibold">
        <span className="text-sm">
          Total estimado <span className="text-ink-600 font-normal">(por confirmar)</span>
        </span>
        <span className="text-lg tabular-nums">{formatPrice(estimate.total)}</span>
      </p>
      {estimate.excluded > 0 && (
        <p className="text-ink-600 text-xs">{excludedNote(estimate.excluded)}.</p>
      )}
    </div>
  );
}
