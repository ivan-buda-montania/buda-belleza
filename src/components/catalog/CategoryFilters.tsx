import { cn } from '../../lib/cn';
import type { offeredFacets, Selection } from '../../lib/facets';

interface CategoryFiltersProps {
  facets: ReturnType<typeof offeredFacets>;
  selection: Selection;
  /** Without a value, the filter is removed. */
  onChoose: (key: string, value?: string) => void;
}

/** One row per filter, each option a single tap. Long rows slide sideways on phones. */
export function CategoryFilters({ facets, selection, onChoose }: CategoryFiltersProps) {
  return (
    <div className="mb-4 flex flex-col gap-2">
      {facets.map(({ key, label, options }) => (
        <div key={key} role="group" aria-label={label} className="flex items-center gap-3">
          <span aria-hidden="true" className="text-ink-600 w-18 shrink-0 text-xs font-semibold">
            {label}
          </span>
          <div className="no-scrollbar -mr-5 flex min-w-0 flex-1 gap-2 overflow-x-auto p-1 sm:-mr-8 lg:mr-0 lg:flex-wrap">
            {options.map(({ value, label: text, count }) => {
              const isChosen = selection[key] === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isChosen}
                  onClick={() => onChoose(key, isChosen ? undefined : value)}
                  className={cn(
                    'h-11 shrink-0 cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors',
                    isChosen
                      ? 'border-ink-950 bg-ink-950 text-white'
                      : 'border-line-strong bg-surface text-ink-800 hover:border-ink-900',
                  )}
                >
                  {text}{' '}
                  <span
                    className={cn('text-xs tabular-nums', isChosen ? 'text-white' : 'text-ink-500')}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
