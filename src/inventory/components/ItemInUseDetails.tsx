import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import type { InsufficientStockItem } from '../types/storeIssue';

const fmt = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString(undefined, {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

interface Props {
  item: InsufficientStockItem;
}

/** Explains why an item is short: which callsheets reserve it and who currently holds it. */
export function ItemInUseDetails({ item }: Props) {
  return (
    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
      <p className="flex items-center gap-2 font-medium text-destructive">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
        <span>
          {item.itemName}: requested {item.requested}, only {item.available} available
        </span>
      </p>

      {item.overlappingCallsheets.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Reserved by callsheets
          </p>
          <ul className="mt-1 divide-y divide-border/60">
            {item.overlappingCallsheets.map((c) => (
              <li key={c.callsheetId} className="flex items-center justify-between gap-3 py-1.5">
                <div className="min-w-0">
                  <Link
                    to={`/callsheet/${c.callsheetId}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {c.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {fmt(c.startDateTime)} – {fmt(c.endDateTime)}
                  </p>
                </div>
                <span className="shrink-0 tabular-nums text-muted-foreground">×{c.quantity}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {item.outstandingIssues.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Currently held
          </p>
          <ul className="mt-1 divide-y divide-border/60">
            {item.outstandingIssues.map((o) => (
              <li key={o.issueId} className="flex items-center justify-between gap-3 py-1.5">
                <div className="min-w-0">
                  <p className="font-medium text-card-foreground">
                    {o.receiverName}
                    {o.issueNo && <span className="ms-2 text-xs font-normal text-muted-foreground">{o.issueNo}</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Signed out {fmt(o.issuedAt)} · Expected return {fmt(o.expectedReturnAt)}
                  </p>
                </div>
                <span className="shrink-0 tabular-nums text-muted-foreground">×{o.quantity}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
