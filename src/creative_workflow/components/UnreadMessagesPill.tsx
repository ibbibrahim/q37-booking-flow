import { MessageCircle } from 'lucide-react';

export function UnreadMessagesPill({ count }: { count: number }) {
  return (
    <span
      title={`${count} new message${count === 1 ? '' : 's'}`}
      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary-foreground"
    >
      <MessageCircle className="h-3 w-3" aria-hidden />
      {count}
    </span>
  );
}
