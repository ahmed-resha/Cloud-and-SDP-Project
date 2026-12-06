import { ArrowUpDown } from "lucide-react";
import type { SortOption } from "../types/cms";

interface SortSelectorProps {
  id: string;
  value: SortOption;
  onChange: (next: SortOption) => void;
  options?: Array<{ value: SortOption; label: string }>;
}

const DEFAULT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "newest", label: "Newest First" },
  { value: "featured", label: "Featured Stories" },
  { value: "popular", label: "Most Popular" },
  { value: "upcoming", label: "Upcoming Dates" },
];

export function SortSelector({
  id,
  value,
  onChange,
  options = DEFAULT_OPTIONS,
}: SortSelectorProps) {
  return (
    <div className="flex items-center gap-2">
      <label
        htmlFor={id}
        className="text-xs font-mono uppercase tracking-wider text-[var(--fg-muted)] inline-flex items-center gap-1.5 shrink-0"
      >
        <ArrowUpDown className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
        <span>Sort</span>
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as SortOption)}
        className="min-h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--fg)] cursor-pointer"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
