import { useRef, useState } from 'react';
import { AlertTriangle, Download, Eye, Loader2, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export const DOCUMENT_FILE_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';

interface EditableFileRowProps {
  label: string;
  url: string | null;
  /** Show a red "Missing" state when there is no file (view mode). */
  important?: boolean;
  /** HRAdmin edit mode — adds Replace / Remove (or Upload when empty). */
  editing?: boolean;
  /** True while a mutation for this row is running. */
  busy?: boolean;
  onReplace?: (file: File) => void;
  onRemove?: () => void;
}

/** A single document row — a link when the file is on file, a red "Missing"
 * state when it's an important document that isn't. In edit mode it also
 * offers Replace/Remove (Upload when there is no file yet). */
export function EditableFileRow({ label, url, important, editing, busy, onReplace, onRemove }: EditableFileRowProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const fileInput = editing ? (
    <input
      ref={inputRef}
      type="file"
      accept={DOCUMENT_FILE_ACCEPT}
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) onReplace?.(file);
        e.target.value = '';
      }}
    />
  ) : null;

  const busyIcon = busy ? <Loader2 size={14} className="animate-spin" /> : null;

  if (!url) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-md border border-dashed border-border px-3 py-2.5 text-sm">
        <span className="text-muted-foreground">{label}</span>
        {editing ? (
          <>
            {fileInput}
            <Button size="sm" variant="outline" disabled={busy} onClick={() => inputRef.current?.click()}>
              {busyIcon ?? <Upload size={14} />} <span className="ml-1">Upload</span>
            </Button>
          </>
        ) : important ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
            <AlertTriangle size={12} /> Missing
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">Not provided</span>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2.5 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <div className="flex items-center gap-1 shrink-0">
        <a href={url} target="_blank" rel="noopener noreferrer" title="View">
          <Button size="sm" variant="ghost"><Eye size={14} /></Button>
        </a>
        <a href={url} download target="_blank" rel="noopener noreferrer" title="Download">
          <Button size="sm" variant="ghost"><Download size={14} /></Button>
        </a>
        {editing && (
          <>
            {fileInput}
            <Button size="sm" variant="outline" disabled={busy} onClick={() => inputRef.current?.click()} title="Replace">
              {busyIcon ?? <Upload size={14} />} <span className="ml-1">Replace</span>
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmOpen(true)} title="Remove">
              <Trash2 size={14} className="text-destructive" />
            </Button>
            <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Remove this document?</AlertDialogTitle>
                  <AlertDialogDescription>
                    "{label}" will be removed. You can upload a new file afterwards.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onRemove?.()}>Remove</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
      </div>
    </div>
  );
}
