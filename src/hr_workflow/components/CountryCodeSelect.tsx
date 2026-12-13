import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import {
  QA, SA, AE, KW, BH, OM, JO, LB, SY, IQ, PS, YE, EG, SD, LY, TN, DZ, MA, MR, SO, DJ, KM, IR, TR, CY,
  IN, PK, PH, BD, LK, NP, KE, GB, US,
} from 'country-flag-icons/react/3x2';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

// Phone country codes: GCC first, then the rest of the Arab world, the
// wider Middle East, then the other common nationalities. The value stays
// the bare code; the name is only shown in the drop-down list.
// SVG flags rather than emoji — emoji flags don't render on Windows Chrome.
const COUNTRY_CODE_OPTIONS: Array<{ code: string; name: string; Flag: typeof QA }> = [
  { code: '+974', name: 'Qatar', Flag: QA },
  { code: '+966', name: 'Saudi Arabia', Flag: SA },
  { code: '+971', name: 'United Arab Emirates', Flag: AE },
  { code: '+965', name: 'Kuwait', Flag: KW },
  { code: '+973', name: 'Bahrain', Flag: BH },
  { code: '+968', name: 'Oman', Flag: OM },
  { code: '+962', name: 'Jordan', Flag: JO },
  { code: '+961', name: 'Lebanon', Flag: LB },
  { code: '+963', name: 'Syria', Flag: SY },
  { code: '+964', name: 'Iraq', Flag: IQ },
  { code: '+970', name: 'Palestine', Flag: PS },
  { code: '+967', name: 'Yemen', Flag: YE },
  { code: '+20', name: 'Egypt', Flag: EG },
  { code: '+249', name: 'Sudan', Flag: SD },
  { code: '+218', name: 'Libya', Flag: LY },
  { code: '+216', name: 'Tunisia', Flag: TN },
  { code: '+213', name: 'Algeria', Flag: DZ },
  { code: '+212', name: 'Morocco', Flag: MA },
  { code: '+222', name: 'Mauritania', Flag: MR },
  { code: '+252', name: 'Somalia', Flag: SO },
  { code: '+253', name: 'Djibouti', Flag: DJ },
  { code: '+269', name: 'Comoros', Flag: KM },
  { code: '+98', name: 'Iran', Flag: IR },
  { code: '+90', name: 'Turkey', Flag: TR },
  { code: '+357', name: 'Cyprus', Flag: CY },
  { code: '+91', name: 'India', Flag: IN },
  { code: '+92', name: 'Pakistan', Flag: PK },
  { code: '+63', name: 'Philippines', Flag: PH },
  { code: '+880', name: 'Bangladesh', Flag: BD },
  { code: '+94', name: 'Sri Lanka', Flag: LK },
  { code: '+977', name: 'Nepal', Flag: NP },
  { code: '+254', name: 'Kenya', Flag: KE },
  { code: '+44', name: 'United Kingdom', Flag: GB },
  { code: '+1', name: 'United States / Canada', Flag: US },
];

const OTHER = 'Other';

function Flag({ code }: { code: string }) {
  const FlagIcon = COUNTRY_CODE_OPTIONS.find((o) => o.code === code)?.Flag;
  return FlagIcon
    ? <FlagIcon className="h-3 w-4 shrink-0 rounded-[2px]" />
    : <Globe size={14} className="shrink-0 text-muted-foreground" />;
}

interface CountryCodeSelectProps {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
}

/** Phone country-code picker with flags and a search box (searches name and code).
 * Same searchable-popover pattern as bit_workflow/OnAirProgrammeSelect. */
export function CountryCodeSelect({ value, onChange, disabled }: CountryCodeSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const options = useMemo(() => {
    const all = [...COUNTRY_CODE_OPTIONS.map((o) => ({ code: o.code, name: o.name })), { code: OTHER, name: '' }];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    const digits = q.replace(/[^0-9]/g, '');
    return all.filter((o) =>
      o.name.toLowerCase().includes(q) ||
      (digits && o.code.replace('+', '').startsWith(digits)) ||
      (o.code === OTHER && OTHER.toLowerCase().includes(q)));
  }, [search]);

  // Reset the search each time the list opens, and land on the current pick.
  useEffect(() => {
    if (!open) return;
    setSearch('');
    const all = [...COUNTRY_CODE_OPTIONS.map((o) => o.code), OTHER];
    setActive(Math.max(0, all.indexOf(value)));
  }, [open, value]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const choose = (code: string) => {
    onChange(code);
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
      if (option) choose(option.code);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label="Country code"
          disabled={disabled}
          className="flex h-10 w-28 shrink-0 items-center justify-between gap-1.5 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Flag code={value} />
            {value}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-72 p-0"
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setActive(0); }}
            onKeyDown={onSearchKeyDown}
            placeholder="Search country or code…"
            aria-label="Search country codes"
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            autoFocus
          />
        </div>
        <div ref={listRef} role="listbox" className="max-h-72 overflow-y-auto p-1">
          {options.length === 0 && (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">No countries match “{search.trim()}”</p>
          )}
          {options.map((o, index) => (
            <div
              key={o.code}
              role="option"
              aria-selected={o.code === value}
              data-index={index}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(o.code)}
              className={cn(
                'relative flex cursor-pointer items-center gap-2 rounded-sm py-1.5 pl-8 pr-2 text-sm',
                index === active && 'bg-accent text-accent-foreground'
              )}
            >
              {o.code === value && <Check className="absolute left-2 h-4 w-4" />}
              <Flag code={o.code} />
              <span className="tabular-nums">{o.code}</span>
              {o.name && <span className="truncate text-muted-foreground">{o.name}</span>}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
