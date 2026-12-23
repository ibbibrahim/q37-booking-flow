import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, FileDown, PackageCheck } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/contexts/ToastContext';
import { getApiErrorMessage } from '@/utils/apiError';
import { StatusPill } from '@/components/ui/status-pill';
import { apiStoreIssueService } from '../services/apiStoreIssueService';
import type { StoreIssue } from '../types/storeIssue';
import { IssueStatusPill, OverdueBadge } from './StoreIssuePills';
import { formatDateTime } from './storeIssueUtils';

interface Props {
  issueId: number | null;
  onClose: () => void;
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-sm text-card-foreground">{value || '—'}</p>
    </div>
  );
}

export function StoreIssueDetailSheet({ issueId, onClose }: Props) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [returning, setReturning] = useState(false);
  const [returnQty, setReturnQty] = useState<Record<number, string>>({});

  // Keep the last issue mounted while the sheet slides out, otherwise it blanks mid-animation.
  const lastIssue = useRef<StoreIssue | null>(null);

  const { data } = useQuery({
    queryKey: ['store-issues', 'detail', issueId],
    queryFn: () => apiStoreIssueService.getIssue(issueId!),
    enabled: issueId !== null,
  });
  if (data) lastIssue.current = data;
  const issue = issueId !== null ? (data ?? lastIssue.current) : lastIssue.current;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['store-issues'] });

  const returnMutation = useMutation({
    mutationFn: () => {
      const lines = (issue?.items ?? [])
        .filter((i) => i.returnRequired && i.outstandingQty > 0)
        .map((i) => ({
          issueItemId: i.id,
          quantity: Math.min(i.outstandingQty, Math.floor(Number(returnQty[i.id] ?? i.outstandingQty)) || 0),
        }))
        .filter((l) => l.quantity > 0);
      return apiStoreIssueService.returnItems(issue!.id, lines);
    },
    onSuccess: async () => {
      showToast('Items marked as returned', 'success');
      setReturning(false);
      await refresh();
    },
    onError: (e) => showToast(getApiErrorMessage(e, 'Failed to mark items returned'), 'error'),
  });

  const remindMutation = useMutation({
    mutationFn: () => apiStoreIssueService.sendReminder(issue!.id),
    onSuccess: async () => {
      showToast('Return reminder sent', 'success');
      await refresh();
    },
    onError: (e) => showToast(getApiErrorMessage(e, 'Failed to send reminder'), 'error'),
  });

  const startReturn = () => {
    const init: Record<number, string> = {};
    issue?.items.forEach((i) => {
      if (i.returnRequired && i.outstandingQty > 0) init[i.id] = String(i.outstandingQty);
    });
    setReturnQty(init);
    setReturning(true);
  };

  const closeSheet = () => {
    setReturning(false);
    onClose();
  };

  return (
    <Sheet open={issueId !== null} onOpenChange={(open) => { if (!open) closeSheet(); }}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        {issue && (
          <>
            <SheetHeader className="space-y-1 border-b px-6 pb-5 pt-6 text-start">
              <div className="flex flex-wrap items-center gap-2 pe-6">
                <SheetTitle className="text-lg tabular-nums">{issue.issueNo}</SheetTitle>
                <IssueStatusPill status={issue.status} />
                {issue.isOverdue && <OverdueBadge />}
              </div>
              <SheetDescription>Signed out {formatDateTime(issue.issuedAt)}</SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
                <h3 className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Receiver</h3>
                <p className="text-sm font-semibold text-card-foreground">{issue.receiverName}</p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Field label="Department" value={issue.receiverDepartment} />
                  <Field label="Phone" value={issue.receiverPhone} />
                  <Field label="Email" value={issue.receiverEmail} />
                  <Field label="Expected return" value={
                    issue.expectedReturnAt
                      ? formatDateTime(issue.expectedReturnAt)
                      : issue.status === 'Completed'
                        ? null
                        : 'No return date'
                  } />
                </div>
                {issue.purpose && <p className="mt-3 text-sm text-muted-foreground">{issue.purpose}</p>}
              </section>

              <section>
                <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {returning ? 'Quantities being returned' : 'Items'}
                </h3>
                <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-sm">
                  {issue.items.map((i) => {
                    const returnable = i.returnRequired && i.outstandingQty > 0;
                    return (
                      <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-card-foreground">{i.itemName}</p>
                          <p className="text-xs text-muted-foreground">
                            {[i.categoryName, i.model].filter(Boolean).join(' · ') || (i.inventoryItemId ? '' : 'Custom item')}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                            <span>Signed out {i.quantity}</span>
                            {i.returnRequired && (
                              <>
                                <span>· Returned {i.returnedQty}</span>
                                <span className={i.outstandingQty > 0 ? 'font-medium text-warning' : ''}>
                                  · Outstanding {i.outstandingQty}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        {returning && returnable ? (
                          <Input
                            type="number"
                            min={0}
                            max={i.outstandingQty}
                            value={returnQty[i.id] ?? ''}
                            onChange={(e) => setReturnQty((p) => ({ ...p, [i.id]: e.target.value }))}
                            className="w-20 shrink-0"
                            aria-label={`Return quantity for ${i.itemName}`}
                          />
                        ) : (
                          <StatusPill tone={i.returnRequired ? 'info' : 'muted'}>
                            {i.returnRequired ? 'Return needed' : 'Given only'}
                          </StatusPill>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
                <h3 className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Receiver signature</h3>
                <div className="flex justify-center rounded-md border border-border bg-white p-3">
                  <img src={issue.signatureImageUrl} alt={`Signature of ${issue.receiverName}`} className="max-h-24 object-contain" />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Field label="Signed by" value={issue.receiverName} />
                  <Field label="Signed at" value={formatDateTime(issue.issuedAt)} />
                  <Field label="Handed over by" value={issue.issuedByName} />
                  <Field label="Verification ID" value={issue.verificationId} />
                </div>
              </section>

              <p className="text-xs text-muted-foreground">
                {issue.reminderCount > 0
                  ? `Reminded ${issue.reminderCount} ${issue.reminderCount === 1 ? 'time' : 'times'}${
                      issue.lastReminderAt ? `, last on ${formatDateTime(issue.lastReminderAt)}` : ''
                    }${issue.lastReminderByName ? ` by ${issue.lastReminderByName}` : ''}`
                  : 'No reminders sent'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t px-6 py-4">
              {returning ? (
                <>
                  <Button variant="outline" onClick={() => setReturning(false)} disabled={returnMutation.isPending}>
                    Cancel
                  </Button>
                  <Button onClick={() => returnMutation.mutate()} disabled={returnMutation.isPending}>
                    <PackageCheck className="mr-2 h-4 w-4" />
                    {returnMutation.isPending ? 'Saving...' : 'Confirm return'}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={() => window.open(issue.receiptPdfUrl, '_blank', 'noopener')}>
                    <FileDown className="mr-2 h-4 w-4" />
                    Download receipt
                  </Button>
                  {issue.outstandingQty > 0 && (
                    <>
                      <TooltipProvider delayDuration={150}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span tabIndex={issue.receiverEmail ? undefined : 0}>
                              <Button
                                variant="outline"
                                onClick={() => remindMutation.mutate()}
                                disabled={!issue.receiverEmail || remindMutation.isPending}
                              >
                                <BellRing className="mr-2 h-4 w-4" />
                                {remindMutation.isPending ? 'Sending...' : 'Send return reminder'}
                              </Button>
                            </span>
                          </TooltipTrigger>
                          {!issue.receiverEmail && (
                            <TooltipContent>The receiver has no email address on file.</TooltipContent>
                          )}
                        </Tooltip>
                      </TooltipProvider>
                      <Button onClick={startReturn}>
                        <PackageCheck className="mr-2 h-4 w-4" />
                        Mark returned
                      </Button>
                    </>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
