import { useEffect, useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import {
  HR_CONDUCT_RECORD_TYPES,
  HR_DISCIPLINARY_LEVELS,
  type HrConductRecordType,
  type HrDisciplinaryLevel,
  type HrEmployeeConductRecord,
  type SaveConductRecordPayload,
} from '../types/hrApi';
import { useHrLanguage } from '../context/HrLanguageContext';
import { CONDUCT_LEVEL_LABEL_KEY, CONDUCT_TYPE_LABEL_KEY } from '../utils/hrUtils';

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_FILE_TYPES = [
  'application/pdf', 'image/jpeg', 'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const FILE_ACCEPT = ALLOWED_FILE_TYPES.join(',');

interface ConductRecordDialogProps {
  /** Present when editing an existing record; absent when adding. */
  record?: HrEmployeeConductRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (payload: SaveConductRecordPayload, file: File | null) => Promise<void>;
}

export function ConductRecordDialog({ record, open, onOpenChange, onSave }: ConductRecordDialogProps) {
  const { t } = useHrLanguage();
  const { showToast } = useToast();
  const isEdit = !!record;
  const [recordType, setRecordType] = useState<HrConductRecordType>('Commendation');
  const [level, setLevel] = useState<HrDisciplinaryLevel | ''>('');
  const [recordDate, setRecordDate] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset the form each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setRecordType(record?.recordType ?? 'Commendation');
    setLevel(record?.level ?? '');
    setRecordDate(record?.recordDate ? record.recordDate.slice(0, 10) : '');
    setTitle(record?.title ?? '');
    setNotes(record?.notes ?? '');
    setFile(null);
    setShowErrors(false);
    setSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleFileSelect = (selected: File | null) => {
    if (!selected) return;
    if (!ALLOWED_FILE_TYPES.includes(selected.type)) {
      showToast(t('fileTypeNotAllowed'), 'error');
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      showToast(t('fileTooLarge'), 'error');
      return;
    }
    setFile(selected);
  };

  const fileMissing = !isEdit && !file;
  const fieldsMissing = !recordDate || !title.trim() || (recordType === 'Disciplinary' && !level);

  const handleSave = async () => {
    if (fieldsMissing || fileMissing) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    try {
      await onSave({
        recordType,
        level: recordType === 'Disciplinary' && level ? level : null,
        recordDate,
        title: title.trim(),
        notes: notes.trim() || null,
      }, file);
      onOpenChange(false);
    } catch {
      // The caller surfaces the error toast; keep the dialog open for a retry.
    } finally {
      setSaving(false);
    }
  };

  const errClass = (bad: boolean) => (showErrors && bad ? 'border-destructive' : '');

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!saving) onOpenChange(o); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? t('conductEditRecord') : t('conductAddRecord')}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="mb-1.5 block text-xs">{t('conductType')}</Label>
            <div className="flex gap-2">
              {HR_CONDUCT_RECORD_TYPES.map((type) => (
                <Button
                  key={type}
                  type="button"
                  size="sm"
                  variant={recordType === type ? 'default' : 'outline'}
                  disabled={saving}
                  onClick={() => setRecordType(type)}
                >
                  {t(CONDUCT_TYPE_LABEL_KEY[type])}
                </Button>
              ))}
            </div>
          </div>

          {recordType === 'Disciplinary' && (
            <div>
              <Label className="mb-1.5 block text-xs">{t('conductLevel')}</Label>
              <Select value={level} onValueChange={(v) => setLevel(v as HrDisciplinaryLevel)} disabled={saving}>
                <SelectTrigger className={errClass(!level)}>
                  <SelectValue placeholder={t('conductSelectLevel')} />
                </SelectTrigger>
                <SelectContent>
                  {HR_DISCIPLINARY_LEVELS.map((l) => (
                    <SelectItem key={l} value={l}>{t(CONDUCT_LEVEL_LABEL_KEY[l])}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div>
            <Label className="mb-1.5 block text-xs">{t('date')}</Label>
            <Input
              type="date"
              className={errClass(!recordDate)}
              value={recordDate}
              onChange={(e) => setRecordDate(e.target.value)}
              disabled={saving}
            />
          </div>

          <div>
            <Label className="mb-1.5 block text-xs">{t('conductTitle')}</Label>
            <Input
              className={errClass(!title.trim())}
              value={title}
              maxLength={255}
              onChange={(e) => setTitle(e.target.value)}
              disabled={saving}
            />
          </div>

          <div>
            <Label className="mb-1.5 block text-xs">{t('conductNotes')}</Label>
            <Textarea
              rows={3}
              value={notes}
              maxLength={2000}
              onChange={(e) => setNotes(e.target.value)}
              disabled={saving}
            />
          </div>

          <div>
            <Label className="mb-1.5 block text-xs">{isEdit ? t('conductReplaceFile') : t('conductLetterFile')}</Label>
            {isEdit && record && (
              <p className="mb-1.5 text-xs text-muted-foreground">
                {t('conductCurrentFile')}: {record.fileName}
              </p>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept={FILE_ACCEPT}
              className="hidden"
              onChange={(e) => {
                handleFileSelect(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={`gap-1.5 ${errClass(fileMissing)}`}
              disabled={saving}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} /> {file ? file.name : t('conductChooseFile')}
            </Button>
            {showErrors && fileMissing && <p className="mt-1 text-xs text-destructive">{t('conductFileRequired')}</p>}
          </div>

          {showErrors && fieldsMissing && (
            <p className="text-xs text-destructive">{t('conductRequiredFields')}</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>{t('cancel')}</Button>
          <Button onClick={handleSave} disabled={saving} className="gap-1.5">
            {saving && <Loader2 size={14} className="animate-spin" />}
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
