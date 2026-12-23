import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { apiStoreIssueService } from '../services/apiStoreIssueService';
import { StoreIssueForm } from './StoreIssueForm';
import { StoreIssueDetailSheet } from './StoreIssueDetailSheet';
import { IssueStatusPill, OverdueBadge } from './StoreIssuePills';
import { formatDateTime, summarizeItems } from './storeIssueUtils';

const headClass = 'h-10 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground';
const GRID_CLASS =
  'min-w-[1000px] [&_th]:border-r [&_td]:border-r [&_th]:border-border/70 [&_td]:border-border/70 [&_th:last-child]:border-r-0 [&_td:last-child]:border-r-0';
const PAGE_SIZE = 10;

function StatTile({
  label,
  value,
  className,
  onClick,
  active,
}: {
  label: string;
  value: number;
  className?: string;
  onClick?: () => void;
  active?: boolean;
}) {
  const body = (
    <>
      <p className={cn('text-xl font-semibold tabular-nums', className)}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </>
  );
  const base = 'rounded-xl border bg-card px-3 py-2.5 text-start shadow-sm';
  if (!onClick) return <div className={base}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        base,
        'transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active && 'border-destructive/50 ring-1 ring-destructive/30'
      )}
    >
      {body}
    </button>
  );
}

interface Props {
  formOpen: boolean;
  onFormOpenChange: (open: boolean) => void;
}

export const StoreIssuesTab: React.FC<Props> = ({ formOpen, onFormOpenChange }) => {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [outstandingOnly, setOutstandingOnly] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    const handle = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  const { data: summary } = useQuery({
    queryKey: ['store-issues', 'summary'],
    queryFn: () => apiStoreIssueService.getSummary(),
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['store-issues', 'list', { from, to, search, status, outstandingOnly, overdueOnly, page }],
    queryFn: () =>
      apiStoreIssueService.getIssues({
        from: from || undefined,
        to: to || undefined,
        search: search || undefined,
        status: status === 'all' ? undefined : status,
        outstandingOnly,
        overdueOnly,
        page,
        pageSize: PAGE_SIZE,
      }),
    placeholderData: (prev) => prev,
    enabled: !formOpen,
  });

  if (formOpen) {
    return (
      <StoreIssueForm
        onBack={() => onFormOpenChange(false)}
        onCreated={(issue) => {
          onFormOpenChange(false);
          setSelectedId(issue.id);
        }}
      />
    );
  }

  const issues = data?.items ?? [];
  const total = data?.totalItems ?? 0;
  const totalPages = Math.max(1, data?.totalPages ?? Math.ceil(total / PAGE_SIZE));
  const startIndex = (page - 1) * PAGE_SIZE;
  const overdue = summary?.overdueIssues ?? 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Signed out today" value={summary?.issuedToday ?? 0} className="text-primary" />
        <StatTile label="Items out now" value={summary?.itemsOutNow ?? 0} className="text-info" />
        <StatTile
          label="Overdue"
          value={overdue}
          className={overdue > 0 ? 'text-destructive' : undefined}
          active={overdueOnly}
          onClick={() => {
            setOverdueOnly((v) => !v);
            setPage(1);
          }}
        />
        <StatTile label="Returned today" value={summary?.returnedToday ?? 0} className="text-success" />
      </div>

      <div className="bg-card border border-border rounded-lg p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex gap-2 items-center">
            <Input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              aria-label="From date"
            />
            <span className="text-muted-foreground text-sm">to</span>
            <Input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              aria-label="To date"
            />
          </div>
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search by receiver or item..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
          <div className="w-full md:w-56">
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="Issued">Signed out</SelectItem>
                <SelectItem value="PartiallyReturned">Partially Returned</SelectItem>
                <SelectItem value="Returned">Returned</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2">
            <Switch
              id="issues-outstanding"
              checked={outstandingOnly}
              onCheckedChange={(v) => {
                setOutstandingOnly(v);
                setPage(1);
              }}
            />
            <Label htmlFor="issues-outstanding" className="text-sm font-normal">Outstanding only</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="issues-overdue"
              checked={overdueOnly}
              onCheckedChange={(v) => {
                setOverdueOnly(v);
                setPage(1);
              }}
            />
            <Label htmlFor="issues-overdue" className="text-sm font-normal">Overdue only</Label>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <Table className={GRID_CLASS}>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className={cn(headClass, 'w-[120px]')}>Sign-out No.</TableHead>
                <TableHead className={cn(headClass, 'w-[160px]')}>Date / Time</TableHead>
                <TableHead className={headClass}>Receiver</TableHead>
                <TableHead className={headClass}>Items</TableHead>
                <TableHead className={cn(headClass, 'w-[140px]')}>Handed Over By</TableHead>
                <TableHead className={cn(headClass, 'w-[180px]')}>Expected Return</TableHead>
                <TableHead className={cn(headClass, 'w-[150px]')}>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    Loading...
                  </TableCell>
                </TableRow>
              ) : isError ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7} className="py-8 text-center text-destructive">
                    Failed to load sign-outs
                  </TableCell>
                </TableRow>
              ) : issues.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    No sign-outs found
                  </TableCell>
                </TableRow>
              ) : (
                issues.map((issue) => (
                  <TableRow
                    key={issue.id}
                    onClick={() => setSelectedId(issue.id)}
                    className="group cursor-pointer transition-colors hover:bg-muted/30"
                  >
                    <TableCell className="py-3 text-sm font-medium text-card-foreground tabular-nums">
                      {issue.issueNo}
                    </TableCell>
                    <TableCell className="py-3 text-xs tabular-nums text-muted-foreground">
                      {formatDateTime(issue.issuedAt)}
                    </TableCell>
                    <TableCell className="py-3 text-sm">
                      <p className="font-medium text-card-foreground">{issue.receiverName}</p>
                      {issue.receiverDepartment && (
                        <p className="text-xs text-muted-foreground">{issue.receiverDepartment}</p>
                      )}
                    </TableCell>
                    <TableCell className="py-3 text-sm">
                      {summarizeItems(issue.items)}
                    </TableCell>
                    <TableCell className="py-3 text-sm">{issue.issuedByName}</TableCell>
                    <TableCell className="py-3 text-xs tabular-nums text-muted-foreground">
                      <div className="flex flex-col items-start gap-1">
                        <span>
                          {issue.expectedReturnAt || issue.status === 'Completed'
                            ? formatDateTime(issue.expectedReturnAt)
                            : 'No return date'}
                        </span>
                        {issue.isOverdue && <OverdueBadge />}
                      </div>
                    </TableCell>
                    <TableCell className="py-3">
                      <IssueStatusPill status={issue.status} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {total > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border px-4 py-3">
            <div className="text-sm text-muted-foreground">
              Showing {startIndex + 1} to {Math.min(startIndex + PAGE_SIZE, total)} of {total} sign-outs
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </div>
              <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= totalPages}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <StoreIssueDetailSheet issueId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
};
