import { StatusPill } from '@/components/ui/status-pill';
import type { StoreIssueStatus } from '../types/storeIssue';

const STATUS_LABEL: Record<StoreIssueStatus, string> = {
  Issued: 'Signed out',
  PartiallyReturned: 'Partially Returned',
  Returned: 'Returned',
  Completed: 'Completed',
};

export function IssueStatusPill({ status }: { status: StoreIssueStatus }) {
  const tone =
    status === 'Issued' ? 'info' : status === 'PartiallyReturned' ? 'warning' : 'success';
  return <StatusPill tone={tone}>{STATUS_LABEL[status]}</StatusPill>;
}

export function OverdueBadge() {
  return (
    <StatusPill tone="destructive" ping>
      Overdue
    </StatusPill>
  );
}

