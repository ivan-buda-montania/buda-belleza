import { ChevronDown } from 'lucide-react';
import { SORT_OPTIONS, type SortKey } from '../../lib/sort';

interface SortSelectProps {
  value: SortKey;
  onChange: (value: SortKey) => void;
}

export function SortSelect({ value, onChange }: SortSelectProps) {
  return (
    <div className="relative">
      <select
        aria-label="Ordenar productos"
        value={value}
        onChange={(event) => onChange(event.target.value as SortKey)}
        className="border-line-strong bg-surface text-ink-800 hover:border-ink-900 h-11 cursor-pointer appearance-none rounded-full border pr-9 pl-4 text-sm font-medium transition-colors"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="text-ink-500 pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2"
      />
    </div>
  );
}
