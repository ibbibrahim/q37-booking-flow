import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import * as Flags from 'country-flag-icons/react/3x2';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { COUNTRIES } from '../data/countries';

// SVG flags rather than emoji — emoji flags don't render on Windows Chrome.
type Mode = 'country' | 'nationality';

interface Option {
  code: string;
  name: string;
  label: string;
}

// Qatar pinned first, the rest alphabetical by the displayed label.
function buildOptions(mode: Mode): Option[] {
  const list = COUNTRIES.map((c) => ({ code: c.code, name: c.name, label: mode === 'nationality' ? c.nationality : c.name }));
  list.sort((a, b) => a.label.localeCompare(b.label));
  const qatarIndex = list.findIndex((o) => o.code === 'QA');
  if (qatarIndex > 0) list.unshift(...list.splice(qatarIndex, 1));
  return list;
}

const OPTIONS: Record<Mode, Option[]> = {
  country: buildOptions('country'),
  nationality: buildOptions('nationality'),
};

const FLAG_COMPONENTS = Flags as unknown as Record<string, ComponentType<{ className?: string }> | undefined>;

function Flag({ code }: { code?: string }) {
  const FlagIcon = code ? FLAG_COMPONENTS[code] : undefined;
  return FlagIcon
    ? <FlagIcon className="h-3 w-4 shrink-0 rounded-[2px]" />
    : <Globe size={14} className="shrink-0 text-muted-foreground" />;
}

interface CountrySelectProps {
  value: string;
  onChange: (v: string) => void;
  mode?: Mode;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}

/** Searchable country / nationality picker with flags. Same popover pattern as CountryCodeSelect. */
export function CountrySelect({ value, onChange, mode = 'country', disabled, placeholder, className }: CountrySelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const allOptions = OPTIONS[mode];
  const isNationality = mode === 'nationality';
  const resolvedPlaceholder = placeholder ?? (isNationality ? 'Select nationality' : 'Select country');

  // Current value → option. In nationality mode a legacy country-name value
  // ("Pakistan") still resolves, so its flag shows.
  const selected = useMemo(() => {
    const v = value.trim().toLowerCase();
    if (!v) return undefined;
    return (
      allOptions.find((o) => o.label.toLowerCase() === v) ??
      (isNationality ? allOptions.find((o) => o.name.toLowerCase() === v) : undefined)
    );
  }, [allOptions, isNationality, value]);

  const options = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter((o) => o.name.toLowerCase().includes(q) || o.label.toLowerCase().includes(q));
  }, [allOptions, search]);

  // Reset the search each time the list opens, and land on the current pick.
  useEffect(() => {
    if (!open) return;
    setSearch('');
    setActive(Math.max(0, allOptions.findIndex((o) => o.code === selected?.code)));
  }, [open, allOptions, selected?.code]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const choose = (name: string) => {
    onChange(name);
    setOpen(false);
  };

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const option = options[active];
      if (option) choose(option.label);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={isNationality ? 'Nationality' : 'Country'}
          disabled={disabled}
          className={cn(
            'flex h-10 w-full items-center justify-between gap-1.5 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
            className
          )}
        >
          {value ? (
            <span className="inline-flex min-w-0 items-center gap-2">
              <Flag code={selected?.code} />
              <span className="truncate">{value}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">{resolvedPlaceholder}</span>
          )}
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[--radix-popover-trigger-width] min-w-72 p-0"
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setActive(0); }}
            onKeyDown={onSearchKeyDown}
            placeholder={isNationality ? 'Search nationality or country…' : 'Search country…'}
            aria-label={isNationality ? 'Search nationalities' : 'Search countries'}
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            autoFocus
          />
        </div>
        <div ref={listRef} role="listbox" className="max-h-72 overflow-y-auto p-1">
          {options.length === 0 && (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">No matches for “{search.trim()}”</p>
          )}
          {options.map((o, index) => (
            <div
              key={o.code}
              role="option"
              aria-selected={o.code === selected?.code}
              data-index={index}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(o.label)}
              className={cn(
                'relative flex cursor-pointer items-center gap-2 rounded-sm py-1.5 pl-8 pr-2 text-sm',
                index === active && 'bg-accent text-accent-foreground'
              )}
            >
              {o.code === selected?.code && <Check className="absolute left-2 h-4 w-4" />}
              <Flag code={o.code} />
              <span className="truncate">{o.label}</span>
              {isNationality && <span className="truncate text-xs text-muted-foreground">{o.name}</span>}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function NationalitySelect(props: Omit<CountrySelectProps, 'mode'>) {
  return <CountrySelect {...props} mode="nationality" />;
}
