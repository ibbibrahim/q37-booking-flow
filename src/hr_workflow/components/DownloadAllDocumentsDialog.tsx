import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { getApiErrorMessage } from '@/utils/apiError';
import { cn } from '@/lib/utils';
import { hrApi } from '../api/hrApi';
import type { DocumentBundleItem } from '../types/hrApi';
import { mergeDocumentsToPdf, type MergeSource } from '../utils/mergeDocumentsPdf';

const GROUP_LABELS: Record<string, string> = {
  'starting-date': 'Starting Document',
  'ceo-approval': 'CEO Approval',
  interview: 'Interview Evaluation',
  cv: 'CV',
  education: 'Education',
  experience: 'Work Experience',
  certificates: 'Certificates',
  identity: 'Passport / QID',
  employer: 'Employer Documents',
  bank: 'Bank Certificate',
  contracts: 'Contracts',
  attachments: 'Contract Attachments',
};

interface DownloadAllDocumentsDialogProps {
  employeeId: number;
  employeeName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DownloadAllDocumentsDialog({ employeeId, employeeName, open, onOpenChange }: DownloadAllDocumentsDialogProps) {
  const { showToast } = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<string | null>(null);

  const bundleQuery = useQuery({
    queryKey: ['hr-employee-document-bundle', employeeId],
    queryFn: () => hrApi.getDocumentBundle(employeeId),
    enabled: open,
    staleTime: 0,
  });

  const items = bundleQuery.data ?? [];
  const running = progress !== null;

  // Everything is ticked by default whenever a fresh bundle arrives.
  useEffect(() => {
    if (bundleQuery.data) setSelected(new Set(bundleQuery.data.map((i) => i.key)));
  }, [bundleQuery.data]);

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });

  // Group headings in bundle order (the server already orders the items).
  const groups: Array<{ group: string; items: DocumentBundleItem[] }> = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.group === item.group) last.items.push(item);
    else groups.push({ group: item.group, items: [item] });
  }

  const handleDownload = async () => {
    const chosen = items.filter((i) => selected.has(i.key));
    if (chosen.length === 0) return;
    const skipped: string[] = [];
    const sources: MergeSource[] = [];
    try {
      for (let i = 0; i < chosen.length; i++) {
        setProgress(`Preparing ${i + 1} of ${chosen.length}…`);
        try {
          const file = await hrApi.getDocumentFile(employeeId, chosen[i].key);
          sources.push({ label: chosen[i].label, bytes: file.bytes, contentType: file.contentType });
        } catch {
          skipped.push(chosen[i].label);
        }
      }
      if (sources.length === 0) {
        showToast('None of the selected documents could be loaded.', 'error');
        return;
      }
      setProgress('Merging…');
      const merged = await mergeDocumentsToPdf(sources);
      skipped.push(...merged.skipped);

      const blob = new Blob([new Uint8Array(merged.bytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${employeeName.replace(/[\\/:*?"<>|]+/g, '').trim() || 'Employee'}-Documents.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      if (skipped.length > 0) {
        showToast(`Downloaded. Skipped (could not be merged): ${skipped.join(', ')}`, 'warning', 8000);
      } else {
        showToast('Documents downloaded.', 'success');
      }
      onOpenChange(false);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to download documents.'), 'error');
    } finally {
      setProgress(null);
    }
  };

  const allSelected = items.length > 0 && selected.size === items.length;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!running) onOpenChange(o); }}>
      <DialogContent className="max-w-lg gap-5">
        <DialogHeader>
          <DialogTitle>Download all documents</DialogTitle>
          <DialogDescription>
            Selected documents are combined into one PDF, in the order shown.
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-3">
          {bundleQuery.isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
          ) : bundleQuery.isError ? (
            <p className="py-6 text-center text-sm text-destructive">Failed to load the document list.</p>
          ) : items.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No documents on file for this employee.</p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="outline" className="h-8" disabled={running || allSelected} onClick={() => setSelected(new Set(items.map((i) => i.key)))}>
                    Select all
                  </Button>
                  <Button size="sm" variant="ghost" className="h-8" disabled={running || selected.size === 0} onClick={() => setSelected(new Set())}>
                    Clear
                  </Button>
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                  {selected.size} of {items.length} selected
                </span>
              </div>

              <div className="max-h-[22rem] overflow-y-auto overflow-x-hidden rounded-lg border border-border">
                {groups.map((g) => (
                  <div key={g.group}>
                    <p className="sticky top-0 z-10 border-b border-border bg-muted px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {GROUP_LABELS[g.group] ?? g.group}
                    </p>
                    <div className="divide-y divide-border">
                      {g.items.map((item) => (
                        <label
                          key={item.key}
                          className={cn(
                            'flex items-center gap-3 px-4 py-2.5 cursor-pointer transition-colors hover:bg-muted/40',
                            running && 'pointer-events-none opacity-60'
                          )}
                        >
                          <Checkbox checked={selected.has(item.key)} onCheckedChange={() => toggle(item.key)} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">{item.label}</p>
                            <p className="text-xs text-muted-foreground truncate">{item.fileName}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <DialogFooter className="gap-2 sm:space-x-0">
          <Button variant="outline" disabled={running} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button className="min-w-32 gap-1.5" disabled={running || selected.size === 0} onClick={handleDownload}>
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download size={14} />}
            {progress ?? (selected.size > 0 ? `Download (${selected.size})` : 'Download')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
