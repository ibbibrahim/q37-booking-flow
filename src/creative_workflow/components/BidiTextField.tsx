import * as React from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type Dir = 'rtl' | 'ltr';

const STRONG_CHAR = new RegExp(
  '([\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF])|([A-Za-z\\u00C0-\\u024F])',
);

function detectDir(text: string): Dir | null {
  const m = STRONG_CHAR.exec(text);
  if (!m) return null;
  return m[1] ? 'rtl' : 'ltr';
}

function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
  return (node: T | null) => {
    for (const r of refs) {
      if (typeof r === 'function') r(node);
      else if (r) (r as React.MutableRefObject<T | null>).current = node;
    }
  };
}

interface DirToggleProps {
  dir: Dir;
  onSelect: (d: Dir) => void;
  className: string;
}

function DirToggle({ dir, onSelect, className }: DirToggleProps) {
  const segment = (value: Dir, label: string, aria: string) => (
    <button
      type="button"
      aria-pressed={dir === value}
      aria-label={aria}
      title={aria}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onSelect(value)}
      className={cn(
        'rounded-[5px] px-1.5 py-0.5 text-[11px] font-semibold leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        dir === value
          ? 'bg-primary text-primary-foreground shadow-sm'
          : 'text-muted-foreground hover:bg-background hover:text-foreground',
      )}
    >
      {label}
    </button>
  );

  return (
    <div
      dir="ltr"
      className={cn(
        'absolute inline-flex rounded-md border border-border bg-muted p-0.5',
        className,
      )}
    >
      {segment('rtl', 'ع', 'Arabic – right to left')}
      {segment('ltr', 'EN', 'English – left to right')}
    </div>
  );
}

function useBidi(value: unknown) {
  const [dir, setDir] = React.useState<Dir>(() => detectDir(String(value ?? '')) ?? 'rtl');
  const [manual, setManual] = React.useState(false);
  const handleChange = (text: string) => {
    if (manual) return;
    const d = detectDir(text);
    if (d) setDir(d);
  };
  const select = (d: Dir) => {
    setDir(d);
    setManual(true);
  };
  return { dir, handleChange, select };
}

export const BidiInput = React.forwardRef<HTMLInputElement, React.ComponentProps<typeof Input>>(
  ({ className, onChange, ...props }, ref) => {
    const innerRef = React.useRef<HTMLInputElement>(null);
    const { dir, handleChange, select } = useBidi(props.value);
    return (
      <div className="group relative">
        <Input
          {...props}
          ref={mergeRefs(innerRef, ref)}
          dir={dir}
          lang={dir === 'rtl' ? 'ar' : 'en'}
          className={cn(dir === 'rtl' ? 'pl-[4.5rem]' : 'pr-[4.5rem]', className)}
          onChange={(e) => {
            handleChange(e.target.value);
            onChange?.(e);
          }}
        />
        <DirToggle
          dir={dir}
          onSelect={(d) => {
            select(d);
            innerRef.current?.focus();
          }}
          className={cn('top-1/2 -translate-y-1/2', dir === 'rtl' ? 'left-2' : 'right-2')}
        />
      </div>
    );
  },
);
BidiInput.displayName = 'BidiInput';

export const BidiTextarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<typeof Textarea>
>(({ className, onChange, ...props }, ref) => {
  const innerRef = React.useRef<HTMLTextAreaElement>(null);
  const { dir, handleChange, select } = useBidi(props.value);
  return (
    <div className="group relative">
      <Textarea
        {...props}
        ref={mergeRefs(innerRef, ref)}
        dir={dir}
        lang={dir === 'rtl' ? 'ar' : 'en'}
        className={cn(dir === 'rtl' ? 'pl-[4.5rem]' : 'pr-[4.5rem]', className)}
        onChange={(e) => {
          handleChange(e.target.value);
          onChange?.(e);
        }}
      />
      <DirToggle
        dir={dir}
        onSelect={(d) => {
          select(d);
          innerRef.current?.focus();
        }}
        className={cn('top-2', dir === 'rtl' ? 'left-2' : 'right-2')}
      />
    </div>
  );
});
BidiTextarea.displayName = 'BidiTextarea';
