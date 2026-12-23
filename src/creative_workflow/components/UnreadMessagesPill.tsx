import { MessageCircle } from 'lucide-react';
import { pillClass, TONE_DOT } from '@/lib/tone';

/** "N new messages" label — chat icon with a live ping dot — shown on requests with unread thread messages. */
export function UnreadMessagesPill({ count }: { count: number }) {
  const label = `${count} new message${count === 1 ? '' : 's'}`;
  return (
    <span className={pillClass('primary')} title={label}>
      <span className="relative inline-flex" aria-hidden>
        <MessageCircle className="h-3.5 w-3.5" />
        <span className="absolute -right-0.5 -top-0.5 flex h-1.5 w-1.5">
          <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${TONE_DOT.primary}`} />
          <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${TONE_DOT.primary}`} />
        </span>
      </span>
      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
}
