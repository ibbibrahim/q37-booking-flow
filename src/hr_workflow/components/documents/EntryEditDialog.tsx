import { useEffect, useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type {
  CertificateEntryPayload,
  EducationEntryPayload,
  ExperienceEntryPayload,
  ProfileEntryPayload,
  ProfileEntryType,
} from '../../types/freelanceProfile';
import { DOCUMENT_FILE_ACCEPT } from './EditableFileRow';

// Same options as the public candidate form (FreelanceProfileFormPage).
const QUALIFICATION_LEVELS = [
  'No Formal Education | بدون مؤهل',
  'غير مصنف / Unclassified',
  'Primary School | ابتدائي',
  'Middle School | إعدادي / متوسط',
  'High School | ثانوي',
  'Diploma | دبلوم',
  'Higher Diploma | دبلوم عالي',
  'Technical Diploma | دبلوم تقني',
  "Bachelor's Degree | بكالوريوس",
  "Master's Degree | ماجستير",
  'Doctorate (PhD) | دكتوراه',
];

const TYPE_TITLES: Record<ProfileEntryType, string> = {
  education: 'Education',
  experience: 'Experience',
  certificates: 'Certificate',
};

interface EntryEditDialogProps {
  type: ProfileEntryType;
  /** Present when editing an existing row; absent when adding. */
  initial?: Partial<EducationEntryPayload & ExperienceEntryPayload & CertificateEntryPayload> & { translatedFileUrl?: string | null };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (payload: ProfileEntryPayload, file?: File, translatedFile?: File) => Promise<void>;
}

export function EntryEditDialog({ type, initial, open, onOpenChange, onSave }: EntryEditDialogProps) {
  const isEdit = !!initial;
  const [qualificationLevel, setQualificationLevel] = useState('');
  const [major, setMajor] = useState('');
  const [attested, setAttested] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [country, setCountry] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [translatedFile, setTranslatedFile] = useState<File | null>(null);
  const [removeTranslated, setRemoveTranslated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const translatedInputRef = useRef<HTMLInputElement>(null);
  const existingTranslatedUrl = initial?.translatedFileUrl ?? null;

  // Reset the form each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setQualificationLevel(initial?.qualificationLevel ?? '');
    setMajor(initial?.major ?? '');
    setAttested(initial?.attested ?? false);
    setCompanyName(initial?.companyName ?? '');
    setCountry(initial?.country ?? '');
    setJobTitle(initial?.jobTitle ?? '');
    setTitle(initial?.title ?? '');
    setFile(null);
    setTranslatedFile(null);
    setRemoveTranslated(false);
    setShowErrors(false);
    setSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fileMissing = !isEdit && !file;
  const fieldsMissing =
    type === 'education' ? !qualificationLevel || !major.trim()
    : type === 'experience' ? !companyName.trim() || !jobTitle.trim()
    : !title.trim();

  const handleSave = async () => {
    if (fieldsMissing || fileMissing) {
      setShowErrors(true);
      return;
    }
    const payload: ProfileEntryPayload =
      type === 'education' ? { qualificationLevel, major: major.trim(), attested, ...(removeTranslated && !translatedFile ? { removeTranslatedFile: true } : {}) }
      : type === 'experience' ? { companyName: companyName.trim(), country: country.trim(), jobTitle: jobTitle.trim() }
      : { title: title.trim() };
    setSaving(true);
    try {
      await onSave(payload, file ?? undefined, translatedFile ?? undefined);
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
          <DialogTitle>{isEdit ? 'Edit' : 'Add'} {TYPE_TITLES[type]}</DialogTitle>
          <DialogDescription>
            {isEdit ? 'Leave the file empty to keep the current one.' : 'A supporting file is required.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 px-6 pb-2">
          {type === 'education' && (
            <>
              <div>
                <Label className="mb-1.5 block text-xs">Qualification Level</Label>
                <Select value={qualificationLevel} onValueChange={setQualificationLevel} disabled={saving}>
                  <SelectTrigger className={errClass(!qualificationLevel)}><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    {/* Keep an existing value selectable even if it predates the current options. */}
                    {qualificationLevel && !QUALIFICATION_LEVELS.includes(qualificationLevel) && (
                      <SelectItem value={qualificationLevel}>{qualificationLevel}</SelectItem>
                    )}
                    {QUALIFICATION_LEVELS.map((q) => <SelectItem key={q} value={q}>{q}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block text-xs">Major</Label>
                <Input className={errClass(!major.trim())} value={major} onChange={(e) => setMajor(e.target.value)} disabled={saving} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={attested} onCheckedChange={(c) => setAttested(c === true)} disabled={saving} />
                Attested
              </label>
            </>
          )}

          {type === 'experience' && (
            <>
              <div>
                <Label className="mb-1.5 block text-xs">Company Name</Label>
                <Input className={errClass(!companyName.trim())} value={companyName} onChange={(e) => setCompanyName(e.target.value)} disabled={saving} />
              </div>
              <div>
                <Label className="mb-1.5 block text-xs">Country</Label>
                <Input value={country} onChange={(e) => setCountry(e.target.value)} disabled={saving} />
              </div>
              <div>
                <Label className="mb-1.5 block text-xs">Job Title</Label>
                <Input className={errClass(!jobTitle.trim())} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} disabled={saving} />
              </div>
            </>
          )}

          {type === 'certificates' && (
            <div>
              <Label className="mb-1.5 block text-xs">Certificate Title</Label>
              <Input className={errClass(!title.trim())} value={title} onChange={(e) => setTitle(e.target.value)} disabled={saving} />
            </div>
          )}

          <div>
            <Label className="mb-1.5 block text-xs">{isEdit ? 'Replace file (optional)' : 'File'}</Label>
            <input
              ref={fileInputRef}
              type="file"
              accept={DOCUMENT_FILE_ACCEPT}
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={`gap-1.5 ${errClass(fileMissing)}`}
              disabled={saving}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} /> {file ? file.name : 'Choose file'}
            </Button>
            {showErrors && fileMissing && <p className="mt-1 text-xs text-destructive">Please attach a file.</p>}
          </div>

          {type === 'education' && (
            <div>
              <Label className="mb-1.5 block text-xs">Arabic translated copy (optional)</Label>
              {existingTranslatedUrl && !removeTranslated && (
                <div className="mb-1.5 flex items-center gap-2 text-xs">
                  <a href={existingTranslatedUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    Current translated copy
                  </a>
                  <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-xs text-destructive" disabled={saving}
                    onClick={() => { setRemoveTranslated(true); setTranslatedFile(null); }}>
                    Remove
                  </Button>
                </div>
              )}
              {existingTranslatedUrl && removeTranslated && !translatedFile && (
                <p className="mb-1.5 text-xs text-muted-foreground">
                  The current translated copy will be removed when you save.{' '}
                  <button type="button" className="text-primary underline" disabled={saving} onClick={() => setRemoveTranslated(false)}>Undo</button>
                </p>
              )}
              <input
                ref={translatedInputRef}
                type="file"
                accept={DOCUMENT_FILE_ACCEPT}
                className="hidden"
                onChange={(e) => setTranslatedFile(e.target.files?.[0] ?? null)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={saving}
                onClick={() => translatedInputRef.current?.click()}
              >
                <Upload size={14} /> {translatedFile ? translatedFile.name : existingTranslatedUrl ? 'Replace translated copy' : 'Choose file'}
              </Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={saving} onClick={handleSave}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
