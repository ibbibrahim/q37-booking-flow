import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Eye, Loader2, Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/contexts/ToastContext';
import { getApiErrorMessage } from '@/utils/apiError';
import { hrApi } from '../api/hrApi';
import type { HrEmployeeConductRecord, SaveConductRecordPayload } from '../types/hrApi';
import { useHrLanguage } from '../context/HrLanguageContext';
import {
  CONDUCT_LEVEL_LABEL_KEY, CONDUCT_TYPE_BADGE_CLASS, CONDUCT_TYPE_LABEL_KEY,
  conductLevelBadgeClass, formatDate,
} from '../utils/hrUtils';
import { ConductRecordDialog } from './ConductRecordDialog';

interface ConductRecordsTabProps {
  employeeId: number;
}

export function ConductRecordsTab({ employeeId }: ConductRecordsTabProps) {
  const { t } = useHrLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<HrEmployeeConductRecord | null>(null);
  const [toRemove, setToRemove] = useState<HrEmployeeConductRecord | null>(null);
  const [viewingId, setViewingId] = useState<number | null>(null);

  const queryKey = ['hr-employee-conduct', employeeId];

  const { data: records = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => hrApi.getConductRecords(employeeId),
    enabled: Number.isFinite(employeeId),
  });

  const commendationCount = records.filter((r) => r.recordType === 'Commendation').length;
  const disciplinaryCount = records.filter((r) => r.recordType === 'Disciplinary').length;

  const removeMutation = useMutation({
    mutationFn: (recordId: number) => hrApi.deleteConductRecord(employeeId, recordId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      showToast(t('conductRemoved'), 'success');
    },
    onError: (error) => showToast(getApiErrorMessage(error, t('conductRemoveFailed')), 'error'),
  });

  const handleSave = async (payload: SaveConductRecordPayload, file: File | null) => {
    try {
      if (editing) {
        await hrApi.updateConductRecord(employeeId, editing.id, payload, file);
      } else if (file) {
        await hrApi.addConductRecord(employeeId, payload, file);
      }
      await queryClient.invalidateQueries({ queryKey });
      showToast(editing ? t('conductUpdated') : t('conductAdded'), 'success');
    } catch (error) {
      showToast(getApiErrorMessage(error, t('conductSaveFailed')), 'error');
      throw error;
    }
  };

  // Fetches the letter through the HRAdmin-only proxy and opens it from a blob URL.
  // The tab is opened synchronously in the click handler (before the await) so
  // popup blockers don't treat it as an unsolicited popup.
  const handleView = async (record: HrEmployeeConductRecord) => {
    setViewingId(record.id);
    const win = window.open('', '_blank');
    try {
      const { bytes, contentType } = await hrApi.getConductRecordFile(employeeId, record.id);
      const blob = new Blob([new Uint8Array(bytes)], { type: contentType || record.contentType || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      if (win) win.location.href = url;
      else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      win?.close();
      showToast(getApiErrorMessage(error, t('conductOpenFailed')), 'error');
    } finally {
      setViewingId(null);
    }
  };

  const openAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (record: HrEmployeeConductRecord) => {
    setEditing(record);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={`${CONDUCT_TYPE_BADGE_CLASS.Commendation} gap-1.5 px-3 py-1 text-sm`}>
            {t('conductCommendations')} <span className="font-bold">{commendationCount}</span>
          </Badge>
          <Badge className={`${CONDUCT_TYPE_BADGE_CLASS.Disciplinary} gap-1.5 px-3 py-1 text-sm`}>
            {t('conductDisciplinaryActions')} <span className="font-bold">{disciplinaryCount}</span>
          </Badge>
        </div>
        <Button size="sm" className="gap-1.5" onClick={openAdd}>
          <Plus size={14} /> {t('conductAddRecord')}
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : records.length === 0 ? (
        <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed border-border py-12 text-center">
          <Award size={28} className="text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">{t('conductNoRecords')}</p>
          <p className="text-xs text-muted-foreground">{t('conductNoRecordsHint')}</p>
        </div>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border bg-card">
          {records.map((record) => (
            <div key={record.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <Badge className={`${CONDUCT_TYPE_BADGE_CLASS[record.recordType]} gap-1`}>
                  {record.recordType === 'Commendation' ? <Award size={12} /> : <ShieldAlert size={12} />}
                  {t(CONDUCT_TYPE_LABEL_KEY[record.recordType])}
                </Badge>
                {record.recordType === 'Disciplinary' && record.level && (
                  <Badge className={conductLevelBadgeClass(record.level)}>
                    {t(CONDUCT_LEVEL_LABEL_KEY[record.level])}
                  </Badge>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  <span className="text-muted-foreground">{formatDate(record.recordDate)}</span>
                  {' · '}
                  {record.title}
                </p>
                {record.notes && (
                  <p className="truncate text-xs text-muted-foreground">{record.notes}</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="ghost" size="sm" className="gap-1.5"
                  disabled={viewingId === record.id}
                  onClick={() => handleView(record)}
                >
                  {viewingId === record.id ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
                  {t('view')}
                </Button>
                <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => openEdit(record)}>
                  <Pencil size={14} /> {t('edit')}
                </Button>
                <Button
                  variant="ghost" size="sm" className="gap-1.5 text-destructive hover:text-destructive"
                  onClick={() => setToRemove(record)}
                >
                  <Trash2 size={14} /> {t('conductRemove')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConductRecordDialog
        record={editing}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSave={handleSave}
      />

      <AlertDialog open={!!toRemove} onOpenChange={(o) => { if (!o) setToRemove(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('conductRemoveTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('conductRemoveDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (toRemove) removeMutation.mutate(toRemove.id);
                setToRemove(null);
              }}
            >
              {t('conductRemove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
