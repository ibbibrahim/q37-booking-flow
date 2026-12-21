import type { StoreIssueItem } from '../types/storeIssue';

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "Sony FX6 ×1, +2 more" */
export function summarizeItems(items: StoreIssueItem[]): string {
  if (items.length === 0) return '—';
  const first = `${items[0].itemName} ×${items[0].quantity}`;
  return items.length > 1 ? `${first}, +${items.length - 1} more` : first;
}

/** yyyy-MM-dd in local time. */
export function toDateInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** yyyy-MM-ddTHH:mm in local time (datetime-local value). */
export function toDateTimeLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${toDateInput(d)}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
