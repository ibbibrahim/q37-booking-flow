import { format } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import type { Tone } from '@/lib/tone';

export const STATUS_TONES: Record<string, Tone> = {
  Submitted: 'primary',
  InProgress: 'warning',
  Completed: 'success',
  NeedsRevision: 'attention',
  Approved: 'final',
  Cancelled: 'muted',
};

/** Display-only labels; the raw status values are what the API sends and receives. */
export const CREATIVE_STATUS_LABEL: Record<string, string> = {
  Submitted: 'Submitted',
  InProgress: 'In Progress',
  Completed: 'Completed',
  NeedsRevision: 'Needs Revision',
  Approved: 'Approved',
  Cancelled: 'Cancelled',
};

export const PRIORITY_TONES: Record<string, Tone> = {
  Normal: 'muted',
  Urgent: 'destructive',
};

export interface CreativeListFilterState {
  search: string;
  requestType: string;
  dateRange: DateRange | undefined;
  /** Requesters only: limit to requests the current user created. */
  mine?: boolean;
  /** Fulfilling teams only: limit to requests the current user has claimed. */
  claimedByMe?: boolean;
}

/** Filters shared by the table query and every board column, so the two views can't drift. */
export function buildCreativeListFilters({ search, requestType, dateRange, mine, claimedByMe }: CreativeListFilterState) {
  // A single picked day arrives as `from` only — treat it as a one-day range.
  const rangeEnd = dateRange?.to ?? dateRange?.from;
  return {
    search,
    requestType: requestType === 'All' ? undefined : requestType,
    airDateFrom: dateRange?.from ? format(dateRange.from, 'yyyy-MM-dd') : undefined,
    airDateTo: rangeEnd ? format(rangeEnd, 'yyyy-MM-dd') : undefined,
    mine: mine || undefined,
    claimedByMe: claimedByMe || undefined,
  };
}

export type CreativeSharedFilters = ReturnType<typeof buildCreativeListFilters>;
