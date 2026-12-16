import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { CheckCircle2, FileText, Loader2, Plus, ScanLine, ShieldCheck, Trash2, UploadCloud, User, GraduationCap, Briefcase, Award, Landmark, Users2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { formatFileSize } from '@/lib/formatFileSize';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { CountryCodeSelect } from '../components/CountryCodeSelect';
import { CountrySelect, NationalitySelect } from '../components/CountrySelect';
import { matchNationality } from '../data/countries';
import { useToast } from '@/contexts/ToastContext';
import { getApiErrorMessage } from '@/utils/apiError';
import { freelanceProfilePublicApi } from '../api/freelanceProfileApi';
import { QidScanningModal } from '../components/QidScanningModal';
import { HrLanguageProvider } from '../context/HrLanguageContext';
import qidSample from '@/assets/qid-holder.jpg';
import qbcLogoEn from '@/assets/QBC-light.png';
import qbcLogoAr from '@/assets/QBC-light-ar.png';
import type {
  FreelanceProfileEducationDraft,
  FreelanceProfileExperienceDraft,
  FreelanceProfileCertificateDraft,
  FreelanceProfileFormFields,
  FreelanceProfileFormFiles,
  ResidencyDocKey,
  ResidencyType,
  SalaryPaymentMethod,
} from '../types/freelanceProfile';
import { QATAR_BANKS, RESIDENCY_TYPES } from '../types/freelanceProfile';
import { bankFromIban, isValidIban, normalizeIban } from '../utils/hrUtils';
import type { HrQidScanResult } from '../types/hrApi';

const DECLARATION_EN =
  'I declare that the details provided by me are true and accurate, and all documents submitted for QBC are authentic and true. I understand that any false information may result in the immediate rejection of my application, or that I will be subject to disciplinary action, including but not limited to termination of my contract.';
const DECLARATION_AR =
  'أقرّ بأن البيانات المقدمة مني صحيحة ودقيقة، وأن جميع المستندات المقدمة لقناة QBC أصلية وصحيحة. وأعرف أن تقديم أي معلومات غير صحيحة قد يؤدي إلى الرفض الفوري لطلبي، أو خضوعي لإجراءات تأديبية، بما في ذلك على سبيل المثال لا الحصر إنهاء عقدي.';

// Wording follows HR's standard "missing documents prior to your starting
// date" email to new freelancers. `note` is the highlighted (red) part.
interface RequiredDocLine { en: string; enNote?: string; ar: string; arNote?: string }

function residencyDocLine(key: ResidencyDocKey): RequiredDocLine {
  switch (key) {
    case 'noc':
      return {
        en: 'NOC Letter from your sponsor',
        enNote: '(addressed to Qatar Media Corporation stating no objection for you to work at QBC as a freelancer)',
        ar: 'خطاب عدم ممانعة من الكفيل',
        arNote: '(موجّه إلى المؤسسة القطرية للإعلام، يفيد بعدم الممانعة من عملك لدى QBC كمتعاون)',
      };
    case 'establishmentCard':
      return {
        en: 'Copy of your sponsor establishment card to be attached with your NOC letter.',
        ar: 'نسخة من بطاقة قيد المنشأة الخاصة بالكفيل، مرفقة مع خطاب عدم الممانعة.',
      };
    case 'sponsorQid':
      return {
        en: 'Copy of your Sponsor QID to be attached with your NOC letter.',
        ar: 'نسخة من البطاقة الشخصية القطرية للكفيل، مرفقة مع خطاب عدم الممانعة.',
      };
  }
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_EDUCATION_ENTRIES = 3;
const MAX_CERTIFICATE_ENTRIES = 5;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
// Server cap is 100,000,000 bytes including multipart overhead.
const MAX_TOTAL_BYTES = 90 * 1024 * 1024;
const formatMb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`;

const TAB_ORDER = ['personal', 'education', 'experience', 'certificates', 'bank', 'declaration'] as const;
type TabKey = (typeof TAB_ORDER)[number];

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

const LANGUAGE_OPTIONS = ['English', 'Arabic', 'Hindi', 'Urdu', 'Filipino/Tagalog', 'Nepali', 'Bengali', 'Malayalam', 'Tamil', 'Sinhala', 'French', 'Indonesian', 'Other'];

// Shared red-border style applied to a field once its tab has failed
// validation and that specific field is the (or a) reason why — this is
// what actually tells someone which field to fix, instead of a generic
// toast that doesn't say which of 25+ fields is empty.
const ERROR_CLASS = 'border-destructive ring-1 ring-destructive/40 focus-visible:ring-destructive';

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  // Server dates arrive as "2000-01-16T00:00:00" (no zone). new Date() would
  // read that as local time and toISOString() would shift it back a day, so
  // take the calendar part straight from the string.
  if (/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso.slice(0, 10);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const emptyFields: FreelanceProfileFormFields = {
  title: '', fullNameEn: '', fullNameAr: '', qid: '', qidExpiry: '', passportNumber: '', passportExpiry: '',
  nationality: '', dob: '', employer: '', residencyType: '', canProvideResidencyDocs: null, residencyDocsNote: '', gender: '', bloodType: '', maritalStatus: '', phoneCountryCode: '+974', phoneNumber: '',
  personalEmail: '', address: '', residenceCountry: '', languages: '',
  emergencyContactName: '', emergencyContactRelationship: '', emergencyContactPhoneCountryCode: '+974', emergencyContactPhone: '',
  hasRelativesAtQbc: null, relativeFullName: '', relativeRelationship: '', relativeDepartment: '',
  bankBeneficiaryName: '', bankName: '', bankBranch: '', bankAccountNumber: '', bankIban: '', salaryPaymentMethod: '',
  declarationAccepted: false,
};

const emptyFiles: FreelanceProfileFormFiles = {
  qidImage: null, passportImage: null, photo: null, cv: null, employerNocLetter: null, employerEstablishmentCard: null, sponsorQid: null, bankCertificate: null,
};

function Req() {
  return <span className="text-destructive">*</span>;
}

function FileInputButton({
  label, docName, file, onSelect, accept = 'image/jpeg,image/png,image/webp,application/pdf', disabled, error, buttonText, buttonClassName,
}: {
  label: string; docName?: string; file: File | null; onSelect: (file: File | null) => void; accept?: string; disabled?: boolean; error?: boolean;
  /** Fixed button text (e.g. "Change CV") instead of the file name once a file is chosen. */
  buttonText?: string;
  buttonClassName?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();
  const [sizeError, setSizeError] = useState<string | null>(null);
  const name = docName ?? label.replace(/\s*(\*|\(optional\))\s*$/, '');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (f && f.size > MAX_FILE_BYTES) {
      setSizeError(`"${f.name}" is ${formatMb(f.size)}. The maximum is 15 MB — please compress it and upload again.`);
      showToast(`${name}: file is too large (${formatMb(f.size)}). Maximum 15 MB — please upload a compressed copy.`, 'error');
      return;
    }
    setSizeError(null);
    onSelect(f);
  };

  return (
    <div>
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={handleChange} />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => ref.current?.click()}
        disabled={disabled}
        className={cn('gap-1.5 max-w-full', buttonClassName, ((error && !file) || sizeError) && 'border-destructive text-destructive ring-1 ring-destructive/40')}
      >
        <UploadCloud size={buttonClassName ? 13 : 14} />
        <span className="truncate">{buttonText ?? (file ? file.name : label)}</span>
      </Button>
      {sizeError && <p className="mt-1 max-w-xs text-xs font-medium text-destructive">{sizeError}</p>}
    </div>
  );
}

/**
 * Renders a preview of an uploaded CV / photo inside a fixed frame: images
 * as-is, PDFs as their first page (pdf.js, loaded only when needed), other
 * files (Word) as a type badge. Clicking the frame opens the file.
 */
function UploadPreviewFrame({ file, variant, error }: { file: File | null; variant: 'document' | 'photo'; error?: boolean }) {
  const [pdfPage, setPdfPage] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const fileUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl); }, [fileUrl]);

  const isImage = !!file && file.type.startsWith('image/');
  const isPdf = !!file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));

  useEffect(() => {
    setPdfPage(null);
    if (!file || !isPdf) return;
    let cancelled = false;
    let pageUrl: string | null = null;
    setRendering(true);
    (async () => {
      try {
        const pdfjsLib = await import('pdfjs-dist');
        const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
        const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
        const page = await doc.getPage(1);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 320 / base.width });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
        const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (cancelled || !blob) return;
        pageUrl = URL.createObjectURL(blob);
        setPdfPage(pageUrl);
      } catch {
        // Unreadable / protected PDF — the frame falls back to the type badge.
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();
    return () => { cancelled = true; if (pageUrl) URL.revokeObjectURL(pageUrl); };
  }, [file, isPdf]);

  const previewSrc = isImage ? fileUrl : pdfPage;
  const ext = file?.name.includes('.') ? file.name.split('.').pop()?.toUpperCase() : null;

  return (
    <button
      type="button"
      onClick={() => { if (fileUrl) window.open(fileUrl, '_blank', 'noopener'); }}
      disabled={!file}
      title={file ? 'Open file' : undefined}
      className={cn(
        'relative flex h-[4.5rem] w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted/40',
        file ? 'border-border bg-card shadow-sm transition-shadow hover:shadow-md cursor-pointer' : 'border-dashed border-border cursor-default',
        error && !file && 'border-destructive',
      )}
    >
      {previewSrc ? (
        <img
          src={previewSrc}
          alt={variant === 'photo' ? 'Photograph preview' : 'CV first page'}
          className={cn('h-full w-full', variant === 'photo' ? 'object-cover' : cn('object-contain bg-card', !isImage && 'object-top'))}
        />
      ) : file && rendering ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : file ? (
        <div className="flex flex-col items-center gap-1">
          <FileText size={18} className="text-primary" />
          {ext && <span className="text-[9px] font-semibold tracking-wide text-primary">{ext}</span>}
        </div>
      ) : variant === 'photo' ? (
        <User size={22} className="text-muted-foreground/50" />
      ) : (
        <FileText size={22} className="text-muted-foreground/50" />
      )}
    </button>
  );
}

/** Compact upload tile (CV / photo / passport): small preview, title, file name or hint, Upload/Replace. */
function ProfileUploadCard({
  title, hint, variant, required = true, file, onSelect, accept, disabled, error,
}: {
  title: string; hint: string; variant: 'document' | 'photo'; required?: boolean; file: File | null;
  onSelect: (file: File | null) => void; accept?: string; disabled?: boolean; error?: boolean;
}) {
  const missing = error && !file;
  return (
    <div className={cn('flex min-w-0 items-center gap-3 rounded-lg border bg-card p-3', missing ? 'border-destructive' : 'border-border')}>
      <UploadPreviewFrame file={file} variant={variant} error={error} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {title} {required ? <Req /> : <span className="text-xs font-normal text-muted-foreground">(optional)</span>}
        </p>
        {file ? (
          <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-foreground" title={file.name}>
            <CheckCircle2 size={12} className="shrink-0 text-success" />
            <span className="truncate">{file.name}</span>
            <span className="shrink-0 text-muted-foreground">· {formatFileSize(file.size)}</span>
          </p>
        ) : (
          <p className={cn('mt-0.5 truncate text-xs', missing ? 'font-medium text-destructive' : 'text-muted-foreground')}>
            {missing ? 'Required' : hint}
          </p>
        )}
        <div className="mt-2">
          <FileInputButton
            label="Upload"
            docName={title}
            buttonText={file ? 'Replace' : 'Upload'}
            buttonClassName="h-7 px-2.5 text-xs"
            file={file}
            onSelect={(f) => { if (f) onSelect(f); }}
            accept={accept}
            disabled={disabled}
            error={error}
          />
        </div>
      </div>
    </div>
  );
}

export function FreelanceProfileFormPage() {
  return (
    <HrLanguageProvider>
      <FreelanceProfileFormContent />
    </HrLanguageProvider>
  );
}

function FreelanceProfileFormContent() {
  const { showToast } = useToast();
  const [successOpen, setSuccessOpen] = useState(false);
  const { token: hiringRequestToken } = useParams<{ token?: string }>();
  // A token means this is a brand-new candidate arriving via a New
  // Freelancer Hiring link — not hired yet, so employer/bank details (which
  // only make sense for someone already working) don't apply here. The
  // no-token route (/employee-profile) is for existing staff
  // updating their own full profile, where these still show.
  const isPreHireCandidate = Boolean(hiringRequestToken);

  const [activeTab, setActiveTab] = useState<TabKey>('personal');
  const [showErrors, setShowErrors] = useState<Partial<Record<TabKey, boolean>>>({});
  const [fields, setFields] = useState<FreelanceProfileFormFields>(emptyFields);
  const [files, setFiles] = useState<FreelanceProfileFormFiles>(emptyFiles);
  const [noQid, setNoQid] = useState(false);
  const [language1, setLanguage1] = useState('');
  const [language2, setLanguage2] = useState('');
  const [language3, setLanguage3] = useState('');

  const [education, setEducation] = useState<FreelanceProfileEducationDraft[]>([{ qualificationLevel: '', major: '', attested: null, file: null, translatedFile: null }]);
  const [experience, setExperience] = useState<FreelanceProfileExperienceDraft[]>([{ companyName: '', country: '', jobTitle: '', file: null }]);
  const [certificates, setCertificates] = useState<FreelanceProfileCertificateDraft[]>([{ title: '', file: null }]);

  const [qidPreview, setQidPreview] = useState<string | null>(null);
  const [scanningQid, setScanningQid] = useState(false);
  const [qidScanResult, setQidScanResult] = useState<HrQidScanResult | null>(null);

  const [scanningBank, setScanningBank] = useState(false);
  const [bankScanApplied, setBankScanApplied] = useState(false);
  const [bankScanWarnings, setBankScanWarnings] = useState<string[]>([]);
  const [bankNameOther, setBankNameOther] = useState(false);
  // Only flag a wrong IBAN once the person leaves the field (or submits),
  // not on every keystroke while they are still typing it.
  const [ibanBlurred, setIbanBlurred] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submittedCount, setSubmittedCount] = useState(0);

  const update = <K extends keyof FreelanceProfileFormFields>(key: K, value: FreelanceProfileFormFields[K]) =>
    setFields((prev) => ({ ...prev, [key]: value }));

  const setFile = <K extends keyof FreelanceProfileFormFiles>(key: K, file: File | null) =>
    setFiles((prev) => ({ ...prev, [key]: file }));

  const resetForm = () => {
    setFields(emptyFields);
    setFiles(emptyFiles);
    setNoQid(false);
    setShowErrors({});
    setLanguage1(''); setLanguage2(''); setLanguage3('');
    setEducation([{ qualificationLevel: '', major: '', attested: null, file: null, translatedFile: null }]);
    setExperience([{ companyName: '', country: '', jobTitle: '', file: null }]);
    setCertificates([{ title: '', file: null }]);
    setQidPreview((prev) => { if (prev) URL.revokeObjectURL(prev); return null; });
    setQidScanResult(null);
    setBankScanApplied(false);
    setBankScanWarnings([]);
    setBankNameOther(false);
    setIbanBlurred(false);
    setActiveTab('personal');
  };

  const handleQidFileSelect = (file: File | null) => {
    if (file && !ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showToast('Only JPG, PNG, or WEBP images are allowed.', 'error');
      return;
    }
    setFile('qidImage', file);
    setQidScanResult(null);
    setQidPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
  };

  const handleNoQidChange = (checked: boolean) => {
    setNoQid(checked);
    if (checked) {
      // Nothing from the QID path applies any more — drop it so a stale
      // image/number can't be submitted alongside the passport route.
      handleQidFileSelect(null);
      setFields((prev) => ({
        ...prev, qid: '', qidExpiry: '', residencyType: '', canProvideResidencyDocs: null, residencyDocsNote: '', employer: '',
      }));
      clearResidencyFiles();
    }
  };

  // Residency documents depend on the residency type — drop them whenever
  // the type changes (or the QID path is abandoned) so files picked for a
  // different type are never submitted.
  const clearResidencyFiles = () =>
    setFiles((prev) => ({ ...prev, employerNocLetter: null, employerEstablishmentCard: null, sponsorQid: null }));

  const handleResidencyTypeChange = (type: ResidencyType) => {
    setFields((prev) => ({ ...prev, residencyType: type, canProvideResidencyDocs: null, residencyDocsNote: '', employer: '' }));
    clearResidencyFiles();
  };

  const handleScanQid = async () => {
    if (!files.qidImage) return;
    setScanningQid(true);
    try {
      const result = await freelanceProfilePublicApi.scanQid(files.qidImage);
      setQidScanResult(result);

      setFields((prev) => {
        const next = { ...prev };
        if (result.fullNameEn) { next.fullNameEn = result.fullNameEn; }
        if (result.fullNameAr) { next.fullNameAr = result.fullNameAr; }
        if (result.qid) { next.qid = result.qid; }
        if (result.qidExpiry) { next.qidExpiry = toDateInputValue(result.qidExpiry); }
        if (result.passportNumber) { next.passportNumber = result.passportNumber; }
        if (result.passportExpiry) { next.passportExpiry = toDateInputValue(result.passportExpiry); }
        if (result.nationality) { next.nationality = matchNationality(result.nationality); }
        if (result.dob) { next.dob = toDateInputValue(result.dob); }
        if (result.employer) next.employer = result.employer;
        return next;
      });
    } catch (error) {
      showToast(getApiErrorMessage(error, 'Failed to scan QID.'), 'error');
    } finally {
      setScanningQid(false);
    }
  };

  const handleSalaryPaymentMethodChange = (method: SalaryPaymentMethod) => {
    if (method === 'Cheque') {
      setFields((prev) => ({
        ...prev, bankBeneficiaryName: '', bankName: '', bankBranch: '', bankAccountNumber: '', bankIban: '', salaryPaymentMethod: method,
      }));
      setFile('bankCertificate', null);
      setBankScanApplied(false);
      setBankScanWarnings([]);
      setBankNameOther(false);
      return;
    }
    setFields((prev) => ({
      ...prev,
      bankBeneficiaryName: prev.bankBeneficiaryName.trim() ? prev.bankBeneficiaryName : prev.fullNameEn.trim(),
      salaryPaymentMethod: method,
    }));
  };

  const handleBankCertificateSelect = (file: File | null) => {
    if (file && !ALLOWED_IMAGE_TYPES.includes(file.type) && file.type !== 'application/pdf') {
      showToast('Only JPG, PNG, WEBP or PDF files are allowed.', 'error');
      return;
    }
    setFile('bankCertificate', file);
    setBankScanApplied(false);
    setBankScanWarnings([]);
  };

  const handleScanBankCertificate = async () => {
    if (!files.bankCertificate) return;
    setScanningBank(true);
    try {
      const result = await freelanceProfilePublicApi.scanBankCertificate(files.bankCertificate);

      setFields((prev) => {
        const next = { ...prev };
        // Never overwrite a name already entered; prefer the name as the bank
        // printed it, else fall back to the Full Name from Personal Info.
        if (!prev.bankBeneficiaryName.trim()) { next.bankBeneficiaryName = result.beneficiaryName?.trim() || prev.fullNameEn.trim(); }
        if (result.bankName) { next.bankName = result.bankName; }
        if (result.branch) { next.bankBranch = result.branch; }
        if (result.accountNumber) { next.bankAccountNumber = result.accountNumber; }
        if (result.iban) { next.bankIban = normalizeIban(result.iban); }
        return next;
      });
      if (result.bankName) setBankNameOther(!QATAR_BANKS.some((b) => b.name === result.bankName));
      setBankScanApplied(true);
      setBankScanWarnings(result.warnings);
    } catch (error) {
      showToast(getApiErrorMessage(error, 'Failed to scan bank certificate.'), 'error');
    } finally {
      setScanningBank(false);
    }
  };

  // ---- Per-tab completeness (drives tab-gating, final submit, AND which
  // fields get a red border once shown) ----

  // Anyone already in Qatar (QID present) states their residency type.
  // Candidates (hiring link) only declare whether they can provide the
  // residency documents before starting; existing staff (/employee-profile)
  // upload them now.
  const showResidency = !noQid;
  const residencyDocs = fields.residencyType ? RESIDENCY_TYPES[fields.residencyType].docs : [];
  const askResidencyDeclaration = showResidency && isPreHireCandidate && residencyDocs.length > 0;
  const uploadResidencyDocs = showResidency && !isPreHireCandidate;

  const personalMissing = {
    title: !fields.title,
    fullNameEn: !fields.fullNameEn.trim(),
    fullNameAr: !fields.fullNameAr.trim(),
    qidImage: !noQid && !files.qidImage,
    qid: !noQid && !fields.qid.trim(),
    qidExpiry: !noQid && !fields.qidExpiry,
    passportImage: noQid && !files.passportImage,
    passportNumber: !fields.passportNumber.trim(),
    passportExpiry: !fields.passportExpiry,
    nationality: !fields.nationality.trim(),
    dob: !fields.dob,
    gender: !fields.gender,
    bloodType: !fields.bloodType,
    maritalStatus: !fields.maritalStatus,
    phoneNumber: !fields.phoneNumber.trim(),
    personalEmail: !fields.personalEmail.trim(),
    address: !fields.address.trim(),
    residenceCountry: !fields.residenceCountry.trim(),
    language1: !language1,
    photo: !files.photo,
    cv: !files.cv,
    residencyType: showResidency && !fields.residencyType,
    canProvideResidencyDocs: askResidencyDeclaration && fields.canProvideResidencyDocs === null,
    residencyDocsNote: askResidencyDeclaration && fields.canProvideResidencyDocs === false && !fields.residencyDocsNote.trim(),
    employer: uploadResidencyDocs && fields.residencyType === 'Company' && !fields.employer.trim(),
    employerNocLetter: uploadResidencyDocs && residencyDocs.includes('noc') && !files.employerNocLetter,
    employerEstablishmentCard: uploadResidencyDocs && residencyDocs.includes('establishmentCard') && !files.employerEstablishmentCard,
    sponsorQid: uploadResidencyDocs && residencyDocs.includes('sponsorQid') && !files.sponsorQid,
    emergencyContactName: !fields.emergencyContactName.trim(),
    emergencyContactRelationship: !fields.emergencyContactRelationship.trim(),
    emergencyContactPhone: !fields.emergencyContactPhone.trim(),
  };
  const isPersonalComplete = () => !Object.values(personalMissing).some(Boolean);

  const educationMissing = (e: FreelanceProfileEducationDraft) => ({
    qualificationLevel: !e.qualificationLevel, major: !e.major.trim(), attested: e.attested === null, file: !e.file,
  });
  const isEducationComplete = () =>
    education.length > 0 && education.every((e) => !Object.values(educationMissing(e)).some(Boolean));

  const experienceMissing = (e: FreelanceProfileExperienceDraft) => ({
    companyName: !e.companyName.trim(), country: !e.country.trim(), jobTitle: !e.jobTitle.trim(), file: !e.file,
  });
  const isExperienceComplete = () =>
    experience.length > 0 && experience.every((e) => !Object.values(experienceMissing(e)).some(Boolean));

  const isCertificatesComplete = () =>
    certificates.every((c) => c.file || (!c.title.trim() && !c.file));

  const isCheque = fields.salaryPaymentMethod === 'Cheque';
  const ibanInvalid = !isCheque && fields.bankIban.trim() !== '' && !isValidIban(fields.bankIban);
  const bankMissing = {
    salaryPaymentMethod: !fields.salaryPaymentMethod,
    bankBeneficiaryName: !isCheque && !fields.bankBeneficiaryName.trim(),
    bankName: !isCheque && !fields.bankName.trim(),
    bankAccountNumber: !isCheque && !fields.bankAccountNumber.trim(),
    bankIban: !isCheque && (!fields.bankIban.trim() || ibanInvalid),
    bankCertificate: !isCheque && !files.bankCertificate,
  };
  const isBankComplete = () => !Object.values(bankMissing).some(Boolean);

  const isDeclarationComplete = () => {
    if (fields.hasRelativesAtQbc === null) return false;
    if (fields.hasRelativesAtQbc && !(fields.relativeFullName.trim() && fields.relativeRelationship.trim() && fields.relativeDepartment.trim())) return false;
    return fields.declarationAccepted;
  };

  const TAB_VALIDATORS: Record<TabKey, () => boolean> = {
    personal: isPersonalComplete,
    education: isEducationComplete,
    experience: isExperienceComplete,
    certificates: isCertificatesComplete,
    bank: isBankComplete,
    declaration: isDeclarationComplete,
  };

  const TAB_LABELS: Record<TabKey, string> = {
    personal: 'Personal Info', education: 'Education', experience: 'Experience',
    certificates: 'Certificates', bank: 'Bank Account', declaration: 'Relatives & Declaration',
  };

  // Pre-hire candidates never see the Bank Account tab, so it must be
  // skipped here too — otherwise submit would wait forever on a tab that
  // was never shown.
  const tabOrder = isPreHireCandidate ? TAB_ORDER.filter((t) => t !== 'bank') : TAB_ORDER;

  const err = (tab: TabKey, missing: boolean) => (showErrors[tab] && missing ? ERROR_CLASS : undefined);

  // TESTING ONLY: wizard-style forward-gating disabled below so QA can jump
  // between tabs freely. Re-enable by restoring the block that early-returns
  // when TAB_VALIDATORS[activeTab]() fails before advancing.
  const handleTabChange = (next: string) => {
    // People may fill the tabs out of order — if Full Name was entered after
    // choosing Bank transfer, pre-fill the beneficiary when they come back.
    if (next === 'bank') {
      setFields((prev) =>
        prev.salaryPaymentMethod === 'BankTransfer' && !prev.bankBeneficiaryName.trim() && prev.fullNameEn.trim()
          ? { ...prev, bankBeneficiaryName: prev.fullNameEn.trim() }
          : prev);
    }
    setActiveTab(next as TabKey);
  };

  const handleSubmit = async () => {
    const firstIncomplete = tabOrder.find((t) => !TAB_VALIDATORS[t]());
    if (firstIncomplete) {
      setShowErrors((prev) => ({ ...prev, [firstIncomplete]: true }));
      showToast(`Please complete every highlighted field in "${TAB_LABELS[firstIncomplete]}" first.`, 'error');
      setActiveTab(firstIncomplete);
      return;
    }

    const totalBytes =
      Object.values(files).reduce((sum, f) => sum + (f?.size ?? 0), 0) +
      education.reduce((sum, e) => sum + (e.file?.size ?? 0) + (e.translatedFile?.size ?? 0), 0) +
      experience.reduce((sum, x) => sum + (x.file?.size ?? 0), 0) +
      certificates.reduce((sum, c) => sum + (c.file?.size ?? 0), 0);
    if (totalBytes > MAX_TOTAL_BYTES) {
      showToast(`All your files together are ${formatMb(totalBytes)}. The maximum total is 90 MB — please compress the larger files and try again.`, 'error');
      return;
    }

    setSubmitting(true);
    try {
      const languages = [language1, language2, language3].filter(Boolean).join(', ');
      await freelanceProfilePublicApi.submit({ ...fields, languages }, files, education, experience, certificates.filter((c) => c.file), hiringRequestToken);
      setSubmittedCount((c) => c + 1);
      setSuccessOpen(true);
      resetForm();
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 413) {
        showToast('All your files together are too large. The maximum total is 90 MB — please compress the larger files and try again.', 'error');
      } else {
        showToast(getApiErrorMessage(error, 'Failed to submit. Please try again.'), 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-screen overflow-y-auto bg-muted/30 py-8 px-4">
      <QidScanningModal open={scanningQid} imageUrl={qidPreview} />

      <Dialog open={successOpen} onOpenChange={setSuccessOpen}>
        <DialogContent className="text-center">
          <DialogHeader className="items-center sm:text-center">
            <CheckCircle2 size={48} className="text-success" />
            <DialogTitle>Thank you — your form has been submitted</DialogTitle>
            <DialogDescription>
              We have received your details and documents. Our HR team will review them and contact you by email or phone if anything else is needed.
            </DialogDescription>
          </DialogHeader>
          <div dir="rtl" lang="ar" className="text-right space-y-1 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">شكراً لك — تم إرسال النموذج بنجاح</p>
            <p>لقد استلمنا بياناتك ومستنداتك. سيقوم فريق الموارد البشرية بمراجعتها والتواصل معك عبر البريد الإلكتروني أو الهاتف إذا لزم أي شيء آخر.</p>
          </div>
          <DialogFooter>
            <Button className="w-full" onClick={() => setSuccessOpen(false)}>OK</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-border">
          <img src={qbcLogoEn} alt="QBC" className="h-10 sm:h-12 w-auto object-contain" />
          <img src={qbcLogoAr} alt="كيوبي سي" className="h-10 sm:h-12 w-auto object-contain" />
        </div>

        <div>
          <h1 className="text-2xl font-bold text-foreground">{isPreHireCandidate ? 'Job Application Form' : 'Employee Information Form'}</h1>
          <p className="text-lg font-semibold text-foreground mt-0.5" dir="rtl" lang="ar">{isPreHireCandidate ? 'استمارة طلب التوظيف' : 'نموذج بيانات الموظف'}</p>
          <p className="text-sm text-muted-foreground mt-1">
            Complete each section fully before moving to the next — every field is required, unless marked optional.
            {submittedCount > 0 && <span className="ml-1 font-medium text-foreground">{submittedCount} submitted this session.</span>}
          </p>
        </div>

        <div className="bg-card rounded-lg border border-border p-6">
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="personal" className="gap-1.5"><User size={14} /> Personal Info</TabsTrigger>
              <TabsTrigger value="education" className="gap-1.5"><GraduationCap size={14} /> Education</TabsTrigger>
              <TabsTrigger value="experience" className="gap-1.5"><Briefcase size={14} /> Experience</TabsTrigger>
              <TabsTrigger value="certificates" className="gap-1.5"><Award size={14} /> Certificates</TabsTrigger>
              {!isPreHireCandidate && (
                <TabsTrigger value="bank" className="gap-1.5"><Landmark size={14} /> Bank Account</TabsTrigger>
              )}
              <TabsTrigger value="declaration" className="gap-1.5"><Users2 size={14} /> Relatives &amp; Declaration</TabsTrigger>
            </TabsList>

            {/* ============ 1. PERSONAL INFORMATION ============ */}
            <TabsContent value="personal" className="mt-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <ProfileUploadCard
                  title="Updated CV"
                  hint="PDF or image · max 15 MB"
                  variant="document"
                  file={files.cv}
                  onSelect={(f) => setFile('cv', f)}
                  disabled={submitting}
                  error={showErrors.personal && personalMissing.cv}
                />
                <ProfileUploadCard
                  title="Photograph"
                  hint="Passport-size, plain background"
                  variant="photo"
                  file={files.photo}
                  onSelect={(f) => setFile('photo', f)}
                  disabled={submitting}
                  error={showErrors.personal && personalMissing.photo}
                />
                <ProfileUploadCard
                  title="Passport copy"
                  hint="Photo page · PDF or image"
                  variant="document"
                  required={noQid}
                  file={files.passportImage}
                  onSelect={(f) => setFile('passportImage', f)}
                  disabled={submitting}
                  error={showErrors.personal && personalMissing.passportImage}
                />
              </div>

              {!noQid && (
                <div className={cn('rounded-lg border border-dashed border-border p-4', showErrors.personal && personalMissing.qidImage && 'border-destructive')}>
                  <div className="flex items-center gap-2 mb-2">
                    <ScanLine size={16} className="text-destructive" />
                    <Label className="text-sm font-medium text-destructive">Scan your QID (front &amp; back, one photo, as exported by Metrash) <Req /></Label>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-4">
                    <img src={qidPreview ?? qidSample} alt="QID preview" className="shrink-0 w-28 rounded-md border border-border object-contain bg-black" />
                    <div className="flex-1 space-y-3 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileInputButton label="Choose QID image" file={files.qidImage} onSelect={handleQidFileSelect} accept="image/jpeg,image/png,image/webp" disabled={submitting} error={showErrors.personal && personalMissing.qidImage} />
                        <Button type="button" size="sm" disabled={!files.qidImage || scanningQid || submitting} onClick={handleScanQid} className="gap-1.5">
                          {scanningQid ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Scanning…</> : <><ScanLine size={14} /> Scan QID</>}
                        </Button>
                      </div>
                      {qidScanResult && (
                        <div className="text-xs space-y-1 rounded-md bg-muted/50 p-2.5">
                          <p className="text-foreground font-medium flex items-center gap-1.5"><ShieldCheck size={13} className="text-success" /> Details scanned and filled in below — please check them.</p>
                          {qidScanResult.warnings.length > 0 && <p className="text-warning">Couldn't read (fill manually): {qidScanResult.warnings.join(', ')}</p>}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2.5 cursor-pointer">
                <Checkbox checked={noQid} onCheckedChange={(v) => handleNoQidChange(v === true)} disabled={submitting} />
                <span className="text-sm font-semibold text-foreground">I don't have a Qatar ID yet</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <Label className="mb-1.5 block text-xs">Title <Req /></Label>
                  <Select value={fields.title} onValueChange={(v) => update('title', v)} disabled={submitting}>
                    <SelectTrigger className={err('personal', personalMissing.title)}><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>{['Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Eng.'].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label className="mb-1.5 block text-xs">Full Name (English) <Req /></Label>
                  <Input className={err('personal', personalMissing.fullNameEn)} value={fields.fullNameEn} onChange={(e) => update('fullNameEn', e.target.value)} disabled={submitting} />
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Full Name (Arabic) <Req /></Label>
                  <Input className={err('personal', personalMissing.fullNameAr)} value={fields.fullNameAr} onChange={(e) => update('fullNameAr', e.target.value)} disabled={submitting} dir="rtl" />
                </div>
                {!noQid && (
                  <>
                    <div>
                      <Label className="mb-1.5 block text-xs">QID No. <Req /></Label>
                      <Input className={err('personal', personalMissing.qid)} value={fields.qid} onChange={(e) => update('qid', e.target.value)} disabled={submitting} />
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-xs">QID Expiry Date <Req /></Label>
                      <Input className={err('personal', personalMissing.qidExpiry)} type="date" value={fields.qidExpiry} onChange={(e) => update('qidExpiry', e.target.value)} disabled={submitting} />
                    </div>
                  </>
                )}
                <div>
                  <Label className="mb-1.5 block text-xs">Passport No. <Req /></Label>
                  <Input className={err('personal', personalMissing.passportNumber)} value={fields.passportNumber} onChange={(e) => update('passportNumber', e.target.value)} disabled={submitting} />
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Passport Expiry Date <Req /></Label>
                  <Input className={err('personal', personalMissing.passportExpiry)} type="date" value={fields.passportExpiry} onChange={(e) => update('passportExpiry', e.target.value)} disabled={submitting} />
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Nationality <Req /></Label>
                  <NationalitySelect className={err('personal', personalMissing.nationality)} value={fields.nationality} onChange={(v) => update('nationality', v)} disabled={submitting} />
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Date of Birth <Req /></Label>
                  <Input className={err('personal', personalMissing.dob)} type="date" value={fields.dob} onChange={(e) => update('dob', e.target.value)} disabled={submitting} />
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Gender <Req /></Label>
                  <Select value={fields.gender} onValueChange={(v) => update('gender', v)} disabled={submitting}>
                    <SelectTrigger className={err('personal', personalMissing.gender)}><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent><SelectItem value="Male">Male</SelectItem><SelectItem value="Female">Female</SelectItem></SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Blood Type <Req /></Label>
                  <Select value={fields.bloodType} onValueChange={(v) => update('bloodType', v)} disabled={submitting}>
                    <SelectTrigger className={err('personal', personalMissing.bloodType)}><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Marital Status <Req /></Label>
                  <Select value={fields.maritalStatus} onValueChange={(v) => update('maritalStatus', v)} disabled={submitting}>
                    <SelectTrigger className={err('personal', personalMissing.maritalStatus)}><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>{['Single', 'Married', 'Divorced', 'Widowed'].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Phone Number <Req /></Label>
                  <div className="flex gap-1.5">
                    <CountryCodeSelect value={fields.phoneCountryCode} onChange={(v) => update('phoneCountryCode', v)} disabled={submitting} />
                    <Input className={err('personal', personalMissing.phoneNumber)} value={fields.phoneNumber} onChange={(e) => update('phoneNumber', e.target.value)} disabled={submitting} />
                  </div>
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Personal Email <Req /></Label>
                  <Input className={err('personal', personalMissing.personalEmail)} type="email" value={fields.personalEmail} onChange={(e) => update('personalEmail', e.target.value)} disabled={submitting} />
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Residence Country <Req /></Label>
                  <CountrySelect className={err('personal', personalMissing.residenceCountry)} value={fields.residenceCountry} onChange={(v) => update('residenceCountry', v)} disabled={submitting} />
                </div>
                <div className="sm:col-span-2">
                  <Label className="mb-1.5 block text-xs">Address <Req /></Label>
                  <Input className={err('personal', personalMissing.address)} value={fields.address} onChange={(e) => update('address', e.target.value)} disabled={submitting} />
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Language 1 <Req /></Label>
                  <Select value={language1} onValueChange={setLanguage1} disabled={submitting}>
                    <SelectTrigger className={err('personal', personalMissing.language1)}><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>{LANGUAGE_OPTIONS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Language 2 (optional)</Label>
                  <Select value={language2} onValueChange={setLanguage2} disabled={submitting}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>{LANGUAGE_OPTIONS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Language 3 (optional)</Label>
                  <Select value={language3} onValueChange={setLanguage3} disabled={submitting}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>{LANGUAGE_OPTIONS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>

              <div className="rounded-lg border border-border p-4 space-y-3">
                <Label className="text-sm font-medium">Emergency Contact <Req /></Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <Label className="mb-1.5 block text-xs">Name</Label>
                    <Input className={err('personal', personalMissing.emergencyContactName)} value={fields.emergencyContactName} onChange={(e) => update('emergencyContactName', e.target.value)} disabled={submitting} />
                  </div>
                  <div>
                    <Label className="mb-1.5 block text-xs">Relationship</Label>
                    <Input className={err('personal', personalMissing.emergencyContactRelationship)} value={fields.emergencyContactRelationship} onChange={(e) => update('emergencyContactRelationship', e.target.value)} disabled={submitting} />
                  </div>
                  <div>
                    <Label className="mb-1.5 block text-xs">Phone Number</Label>
                    <div className="flex gap-1.5">
                      <CountryCodeSelect value={fields.emergencyContactPhoneCountryCode} onChange={(v) => update('emergencyContactPhoneCountryCode', v)} disabled={submitting} />
                      <Input className={err('personal', personalMissing.emergencyContactPhone)} value={fields.emergencyContactPhone} onChange={(e) => update('emergencyContactPhone', e.target.value)} disabled={submitting} />
                    </div>
                  </div>
                </div>
              </div>

              {showResidency && (
                <div className="rounded-lg border border-border p-4 space-y-3">
                  <Label className="text-sm font-medium">Residency &amp; Required Documents / الإقامة والمستندات المطلوبة <Req /></Label>
                  <div>
                    <Label className="mb-1.5 block text-xs">Residency type / نوع الإقامة</Label>
                    <Select
                      value={fields.residencyType}
                      onValueChange={(v) => handleResidencyTypeChange(v as ResidencyType)}
                      disabled={submitting}
                    >
                      <SelectTrigger className={err('personal', personalMissing.residencyType)}><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>
                        {(Object.keys(RESIDENCY_TYPES) as ResidencyType[]).map((type) => (
                          <SelectItem key={type} value={type}>{RESIDENCY_TYPES[type].labelEn} / {RESIDENCY_TYPES[type].labelAr}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {fields.residencyType && residencyDocs.length > 0 && (
                    <div className="space-y-2">
                      <div className="rounded-md border border-border bg-muted/40 p-3 text-sm text-foreground">
                        {isPreHireCandidate ? (
                          <p className="mb-2">You are kindly requested to provide the following documents <span className="font-semibold text-destructive">prior to your starting date</span>:</p>
                        ) : (
                          <p className="mb-2">Please upload the following documents below:</p>
                        )}
                        <ol className="list-decimal space-y-1 pl-5">
                          {residencyDocs.map(residencyDocLine).map((d) => (
                            <li key={d.en}>{d.en}{d.enNote && <> <span className="text-destructive">{d.enNote}</span></>}</li>
                          ))}
                        </ol>
                        {residencyDocs.includes('noc') && (
                          <p className="mt-2 italic font-bold text-destructive">Please note that the NOC is essential, and you cannot start working without this letter.</p>
                        )}
                      </div>
                      <div dir="rtl" lang="ar" className="rounded-md border border-border bg-muted/40 p-3 text-right text-sm leading-relaxed text-foreground">
                        {isPreHireCandidate ? (
                          <p className="mb-2">يُرجى التكرم بتقديم المستندات التالية <span className="font-semibold text-destructive">قبل تاريخ مباشرة العمل</span>:</p>
                        ) : (
                          <p className="mb-2">يرجى إرفاق المستندات التالية أدناه:</p>
                        )}
                        <ol className="list-decimal space-y-1 pr-5">
                          {residencyDocs.map(residencyDocLine).map((d) => (
                            <li key={d.ar}>{d.ar}{d.arNote && <> <span className="text-destructive">{d.arNote}</span></>}</li>
                          ))}
                        </ol>
                        {residencyDocs.includes('noc') && (
                          <p className="mt-2 italic font-bold text-destructive">يرجى العلم بأن خطاب عدم الممانعة إلزامي، ولا يمكنك مباشرة العمل بدونه.</p>
                        )}
                      </div>
                    </div>
                  )}
                  {uploadResidencyDocs && fields.residencyType && residencyDocs.length > 0 && (
                    <div className="space-y-3">
                      {fields.residencyType === 'Company' && (
                        <div>
                          <Label className="mb-1.5 block text-xs">Sponsoring company name / اسم الشركة الكفيلة <Req /></Label>
                          <Input className={err('personal', personalMissing.employer)} value={fields.employer} onChange={(e) => update('employer', e.target.value)} disabled={submitting} />
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {residencyDocs.includes('noc') && (
                          <FileInputButton
                            label={fields.residencyType === 'Family' ? "Upload sponsor's NOC letter *" : 'Upload NOC letter *'}
                            file={files.employerNocLetter}
                            onSelect={(f) => setFile('employerNocLetter', f)}
                            disabled={submitting}
                            error={showErrors.personal && personalMissing.employerNocLetter}
                          />
                        )}
                        {residencyDocs.includes('establishmentCard') && (
                          <FileInputButton
                            label="Upload establishment card *"
                            file={files.employerEstablishmentCard}
                            onSelect={(f) => setFile('employerEstablishmentCard', f)}
                            disabled={submitting}
                            error={showErrors.personal && personalMissing.employerEstablishmentCard}
                          />
                        )}
                        {residencyDocs.includes('sponsorQid') && (
                          <FileInputButton
                            label="Upload sponsor's QID *"
                            file={files.sponsorQid}
                            onSelect={(f) => setFile('sponsorQid', f)}
                            disabled={submitting}
                            error={showErrors.personal && personalMissing.sponsorQid}
                          />
                        )}
                      </div>
                    </div>
                  )}
                  {askResidencyDeclaration && (
                    <div className="space-y-3">
                      <Label className="text-sm font-medium block">
                        Will you be able to provide these documents prior to your starting date? / هل ستتمكن من تقديم هذه المستندات قبل تاريخ مباشرة العمل؟ <Req />
                      </Label>
                      <div className="flex gap-2">
                        <Button type="button" size="sm" variant={fields.canProvideResidencyDocs === true ? 'default' : 'outline'} onClick={() => update('canProvideResidencyDocs', true)} disabled={submitting}>Yes</Button>
                        <Button type="button" size="sm" variant={fields.canProvideResidencyDocs === false ? 'default' : 'outline'} onClick={() => update('canProvideResidencyDocs', false)} disabled={submitting}>No</Button>
                      </div>
                      {showErrors.personal && personalMissing.canProvideResidencyDocs && (
                        <p className="text-xs text-destructive">Please answer Yes or No.</p>
                      )}
                      {fields.canProvideResidencyDocs === false && (
                        <div>
                          <Label className="mb-1.5 block text-xs">Please explain why / يرجى توضيح السبب</Label>
                          <Textarea
                            rows={3}
                            maxLength={1000}
                            className={err('personal', personalMissing.residencyDocsNote)}
                            value={fields.residencyDocsNote}
                            onChange={(e) => update('residencyDocsNote', e.target.value)}
                            disabled={submitting}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {showErrors.personal && !isPersonalComplete() && (
                <p className="text-sm text-destructive font-medium">Please fill in every field outlined in red above.</p>
              )}

              <Button className="w-full gap-1.5" onClick={() => handleTabChange('education')}>Next: Education</Button>
            </TabsContent>

            {/* ============ 2. EDUCATION ============ */}
            <TabsContent value="education" className="mt-6 space-y-4">
              <p className="text-sm font-semibold text-destructive">Upload each qualification separately — don't merge them into one file. You can add up to {MAX_EDUCATION_ENTRIES} (e.g. Bachelor's, Master's, Doctorate).</p>
              <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3 text-sm text-foreground">
                <p>A copy of your highest level of <span className="font-bold">education certificate</span> <span className="text-destructive">(TRANSLATED into Arabic from approved company)</span></p>
                <p dir="rtl" lang="ar" className="text-right">نسخة من <span className="font-bold">شهادة أعلى مؤهل علمي</span> <span className="text-destructive">(مترجمة إلى اللغة العربية من مكتب ترجمة معتمد)</span></p>
              </div>
              {education.map((entry, i) => {
                const missing = educationMissing(entry);
                return (
                  <div key={i} className="rounded-lg border border-border p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium">Qualification {i + 1} <Req /></Label>
                      {education.length > 1 && (
                        <Button type="button" variant="ghost" size="sm" className="text-destructive gap-1" onClick={() => setEducation((prev) => prev.filter((_, idx) => idx !== i))} disabled={submitting}>
                          <Trash2 size={13} /> Remove
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <Label className="mb-1.5 block text-xs">Qualification Level</Label>
                        <Select value={entry.qualificationLevel} onValueChange={(v) => setEducation((prev) => prev.map((e, idx) => idx === i ? { ...e, qualificationLevel: v } : e))} disabled={submitting}>
                          <SelectTrigger className={err('education', missing.qualificationLevel)}><SelectValue placeholder="Select" /></SelectTrigger>
                          <SelectContent>{QUALIFICATION_LEVELS.map((q) => <SelectItem key={q} value={q}>{q}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="mb-1.5 block text-xs">Major</Label>
                        <Input className={err('education', missing.major)} value={entry.major} onChange={(e) => setEducation((prev) => prev.map((x, idx) => idx === i ? { ...x, major: e.target.value } : x))} disabled={submitting} />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex flex-wrap items-start gap-4">
                        <div>
                          <Label className={cn('mb-1.5 block text-xs', err('education', missing.attested) && 'text-destructive')}>Attested?</Label>
                          <div className="flex gap-2">
                            <Button type="button" size="sm" variant={entry.attested === true ? 'default' : 'outline'} onClick={() => setEducation((prev) => prev.map((x, idx) => idx === i ? { ...x, attested: true } : x))} disabled={submitting}>Yes</Button>
                            <Button type="button" size="sm" variant={entry.attested === false ? 'default' : 'outline'} onClick={() => setEducation((prev) => prev.map((x, idx) => idx === i ? { ...x, attested: false } : x))} disabled={submitting}>No</Button>
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <Label className="mb-1.5 block text-xs">Attach qualification file</Label>
                          <FileInputButton label="Attach file" docName={`Qualification ${i + 1}`} file={entry.file} onSelect={(f) => setEducation((prev) => prev.map((e, idx) => idx === i ? { ...e, file: f } : e))} disabled={submitting} error={showErrors.education && missing.file} />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <Label className="mb-1.5 block text-xs">Arabic translated copy (optional)</Label>
                        <FileInputButton label="Attach file" docName={`Qualification ${i + 1} (Arabic translation)`} file={entry.translatedFile} onSelect={(f) => setEducation((prev) => prev.map((e, idx) => idx === i ? { ...e, translatedFile: f } : e))} disabled={submitting} />
                      </div>
                    </div>
                  </div>
                );
              })}
              {education.length < MAX_EDUCATION_ENTRIES && (
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setEducation((prev) => [...prev, { qualificationLevel: '', major: '', attested: null, file: null, translatedFile: null }])} disabled={submitting}>
                  <Plus size={14} /> Add Qualification
                </Button>
              )}
              {showErrors.education && !isEducationComplete() && (
                <p className="text-sm text-destructive font-medium">Please fill in every field outlined in red above.</p>
              )}
              <Button className="w-full gap-1.5" onClick={() => handleTabChange('experience')}>Next: Experience</Button>
            </TabsContent>

            {/* ============ 3. WORK EXPERIENCE ============ */}
            <TabsContent value="experience" className="mt-6 space-y-4">
              <p className="text-sm font-semibold text-destructive">Please upload your official experience certificate issued by the employer — a summary from your CV is not accepted — and it must include an Arabic translation.</p>
              <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3 text-sm text-foreground">
                <p>A copy of your <span className="font-bold">all Working Experience letters</span> <span className="text-destructive">TRANSLATED in Arabic from approved company</span> (<span className="italic text-destructive">-After Graduation-</span> as mentioned in your CV)</p>
                <p dir="rtl" lang="ar" className="text-right">نسخة من <span className="font-bold">جميع شهادات الخبرة العملية</span> <span className="text-destructive">مترجمة إلى اللغة العربية من مكتب ترجمة معتمد</span> (<span className="italic text-destructive">بعد التخرج</span> كما هو مذكور في سيرتك الذاتية)</p>
              </div>
              {experience.map((entry, i) => {
                const missing = experienceMissing(entry);
                return (
                  <div key={i} className="rounded-lg border border-border p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium">Experience {i + 1} <Req /></Label>
                      {experience.length > 1 && (
                        <Button type="button" variant="ghost" size="sm" className="text-destructive gap-1" onClick={() => setExperience((prev) => prev.filter((_, idx) => idx !== i))} disabled={submitting}>
                          <Trash2 size={13} /> Remove
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <Label className="mb-1.5 block text-xs">Company Name</Label>
                        <Input className={err('experience', missing.companyName)} value={entry.companyName} onChange={(e) => setExperience((prev) => prev.map((x, idx) => idx === i ? { ...x, companyName: e.target.value } : x))} disabled={submitting} />
                      </div>
                      <div>
                        <Label className="mb-1.5 block text-xs">Country</Label>
                        <Input className={err('experience', missing.country)} value={entry.country} onChange={(e) => setExperience((prev) => prev.map((x, idx) => idx === i ? { ...x, country: e.target.value } : x))} disabled={submitting} />
                      </div>
                      <div>
                        <Label className="mb-1.5 block text-xs">Job Title</Label>
                        <Input className={err('experience', missing.jobTitle)} value={entry.jobTitle} onChange={(e) => setExperience((prev) => prev.map((x, idx) => idx === i ? { ...x, jobTitle: e.target.value } : x))} disabled={submitting} />
                      </div>
                    </div>
                    <FileInputButton label="Attach experience certificate" docName={`Work experience letter ${i + 1}`} file={entry.file} onSelect={(f) => setExperience((prev) => prev.map((x, idx) => idx === i ? { ...x, file: f } : x))} disabled={submitting} error={showErrors.experience && missing.file} />
                  </div>
                );
              })}
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setExperience((prev) => [...prev, { companyName: '', country: '', jobTitle: '', file: null }])} disabled={submitting}>
                <Plus size={14} /> Add Experience
              </Button>
              {showErrors.experience && !isExperienceComplete() && (
                <p className="text-sm text-destructive font-medium">Please fill in every field outlined in red above.</p>
              )}
              <Button className="w-full gap-1.5" onClick={() => handleTabChange('certificates')}>Next: Certificates</Button>
            </TabsContent>

            {/* ============ 4. CERTIFICATES & TRAINING ============ */}
            <TabsContent value="certificates" className="mt-6 space-y-4">
              <p className="text-sm font-semibold text-destructive">Certificates and training records are optional. You can add up to {MAX_CERTIFICATE_ENTRIES}.</p>
              {certificates.map((entry, i) => (
                <div key={i} className="rounded-lg border border-border p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-medium">Certificate {i + 1} <span className="text-xs font-normal text-muted-foreground">(optional)</span></Label>
                    {certificates.length > 1 && (
                      <Button type="button" variant="ghost" size="sm" className="text-destructive gap-1" onClick={() => setCertificates((prev) => prev.filter((_, idx) => idx !== i))} disabled={submitting}>
                        <Trash2 size={13} /> Remove
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input placeholder="Title (optional)" value={entry.title} onChange={(e) => setCertificates((prev) => prev.map((x, idx) => idx === i ? { ...x, title: e.target.value } : x))} disabled={submitting} />
                    <FileInputButton label="Attach file" docName={`Certificate ${i + 1}`} file={entry.file} onSelect={(f) => setCertificates((prev) => prev.map((x, idx) => idx === i ? { ...x, file: f } : x))} disabled={submitting} error={showErrors.certificates && !!entry.title.trim() && !entry.file} />
                  </div>
                </div>
              ))}
              {certificates.length < MAX_CERTIFICATE_ENTRIES && (
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setCertificates((prev) => [...prev, { title: '', file: null }])} disabled={submitting}>
                  <Plus size={14} /> Add Certificate/Training
                </Button>
              )}
              {showErrors.certificates && !isCertificatesComplete() && (
                <p className="text-sm text-destructive font-medium">Please attach a file for every certificate that has a title.</p>
              )}
              <Button className="w-full gap-1.5" onClick={() => handleTabChange(isPreHireCandidate ? 'declaration' : 'bank')}>
                {isPreHireCandidate ? 'Next: Relatives & Declaration' : 'Next: Bank Account'}
              </Button>
            </TabsContent>

            {/* ============ 5. BANK ACCOUNT ============ */}
            {!isPreHireCandidate && (
            <TabsContent value="bank" className="mt-6 space-y-4">
              <div className="rounded-lg border border-border p-4 space-y-3">
                <Label className="text-sm font-medium">How will you receive your salary? / كيف ستستلم راتبك؟ <Req /></Label>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant={fields.salaryPaymentMethod === 'BankTransfer' ? 'default' : 'outline'} onClick={() => handleSalaryPaymentMethodChange('BankTransfer')} disabled={submitting}>Bank transfer / تحويل بنكي</Button>
                  <Button type="button" size="sm" variant={fields.salaryPaymentMethod === 'Cheque' ? 'default' : 'outline'} onClick={() => handleSalaryPaymentMethodChange('Cheque')} disabled={submitting}>Cheque — I don't have a bank account / شيك — ليس لدي حساب بنكي</Button>
                </div>
                {showErrors.bank && bankMissing.salaryPaymentMethod && (
                  <p className="text-xs text-destructive">Please choose one.</p>
                )}
              </div>
              {isCheque && (
                <div className="rounded-md border border-border bg-muted/40 p-3 text-sm space-y-1">
                  <p>Your salary will be paid by cheque. Please inform HR once you open a bank account.</p>
                  <p dir="rtl" className="text-right">سيتم صرف راتبك بشيك. يرجى إبلاغ الموارد البشرية عند فتح حساب بنكي.</p>
                </div>
              )}
              {fields.salaryPaymentMethod === 'BankTransfer' && (
                <>
                  <div className="rounded-lg border border-dashed border-border p-4 space-y-3">
                    <Label className="text-sm font-medium">Bank Account Certificate (image or PDF) <Req /></Label>
                    <div className="flex flex-wrap items-center gap-2">
                      <FileInputButton label="Attach bank certificate" accept="image/jpeg,image/png,image/webp,application/pdf" file={files.bankCertificate} onSelect={handleBankCertificateSelect} disabled={submitting} error={showErrors.bank && bankMissing.bankCertificate} />
                      <Button type="button" size="sm" disabled={!files.bankCertificate || scanningBank || submitting} onClick={handleScanBankCertificate} className="gap-1.5">
                        {scanningBank ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Reading…</> : <><ScanLine size={14} /> Read Certificate</>}
                      </Button>
                    </div>
                    {bankScanApplied && (
                      <div className="text-xs space-y-1 rounded-md bg-muted/50 p-2.5">
                        <p className="text-foreground font-medium flex items-center gap-1.5"><ShieldCheck size={13} className="text-success" /> Fields the scan could read are filled in below — check them, and fill in any it couldn't read.</p>
                        {bankScanWarnings.length > 0 && <p className="text-warning">Couldn't read: {bankScanWarnings.join(', ')}</p>}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label className="mb-1.5 block text-xs">Beneficiary Name <Req /></Label>
                      <Input className={err('bank', bankMissing.bankBeneficiaryName)} value={fields.bankBeneficiaryName} onChange={(e) => update('bankBeneficiaryName', e.target.value)} disabled={submitting} />
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-xs">Bank Name <Req /></Label>
                      <Select
                        value={bankNameOther ? '__other__' : (QATAR_BANKS.some((b) => b.name === fields.bankName) ? fields.bankName : '')}
                        onValueChange={(v) => {
                          if (v === '__other__') { setBankNameOther(true); update('bankName', ''); }
                          else { setBankNameOther(false); update('bankName', v); }
                        }}
                        disabled={submitting}
                      >
                        <SelectTrigger className={err('bank', bankMissing.bankName)}><SelectValue placeholder="Select bank" /></SelectTrigger>
                        <SelectContent>
                          {QATAR_BANKS.map((b) => <SelectItem key={b.code} value={b.name}>{b.name}</SelectItem>)}
                          <SelectItem value="__other__">Other</SelectItem>
                        </SelectContent>
                      </Select>
                      {bankNameOther && (
                        <Input className={cn('mt-2', err('bank', bankMissing.bankName))} placeholder="Bank name" value={fields.bankName} onChange={(e) => update('bankName', e.target.value)} disabled={submitting} />
                      )}
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-xs">Branch (optional)</Label>
                      <Input value={fields.bankBranch} onChange={(e) => update('bankBranch', e.target.value)} disabled={submitting} />
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-xs">Account Number <Req /></Label>
                      <Input className={err('bank', bankMissing.bankAccountNumber)} value={fields.bankAccountNumber} onChange={(e) => update('bankAccountNumber', e.target.value)} disabled={submitting} />
                    </div>
                    <div className="sm:col-span-2">
                      <Label className="mb-1.5 block text-xs">IBAN Number <Req /></Label>
                      <Input
                        className={err('bank', bankMissing.bankIban)}
                        placeholder="QA00 XXXX 0000 0000 0000 0000 0000 0"
                        value={fields.bankIban}
                        onChange={(e) => {
                          const v = e.target.value;
                          update('bankIban', v);
                          const detected = bankFromIban(v);
                          if (!bankNameOther && !fields.bankName && detected) update('bankName', detected);
                        }}
                        onBlur={() => { update('bankIban', normalizeIban(fields.bankIban)); setIbanBlurred(true); }}
                        disabled={submitting}
                      />
                      {ibanInvalid && (ibanBlurred || showErrors.bank) && (
                        <p className="text-xs text-destructive mt-1">This IBAN doesn't look right — please check it.</p>
                      )}
                    </div>
                  </div>
                </>
              )}
              {showErrors.bank && !isBankComplete() && (
                <p className="text-sm text-destructive font-medium">Please fill in every field outlined in red above.</p>
              )}
              <Button className="w-full gap-1.5" onClick={() => handleTabChange('declaration')}>Next: Relatives &amp; Declaration</Button>
            </TabsContent>
            )}

            {/* ============ 6. RELATIVES & DECLARATION ============ */}
            <TabsContent value="declaration" className="mt-6 space-y-6">
              <div className="rounded-lg border border-border p-4 space-y-3">
                <Label className="text-sm font-medium">Do you have any relatives currently working at QBC? <Req /></Label>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant={fields.hasRelativesAtQbc === true ? 'default' : 'outline'} onClick={() => update('hasRelativesAtQbc', true)} disabled={submitting}>Yes</Button>
                  <Button type="button" size="sm" variant={fields.hasRelativesAtQbc === false ? 'default' : 'outline'} onClick={() => update('hasRelativesAtQbc', false)} disabled={submitting}>No</Button>
                </div>
                {fields.hasRelativesAtQbc && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                    <div>
                      <Label className="mb-1.5 block text-xs">Relative's Full Name</Label>
                      <Input className={err('declaration', !fields.relativeFullName.trim())} value={fields.relativeFullName} onChange={(e) => update('relativeFullName', e.target.value)} disabled={submitting} />
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-xs">Relationship (by degree)</Label>
                      <Input className={err('declaration', !fields.relativeRelationship.trim())} value={fields.relativeRelationship} onChange={(e) => update('relativeRelationship', e.target.value)} disabled={submitting} />
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-xs">Department at QBC</Label>
                      <Input className={err('declaration', !fields.relativeDepartment.trim())} value={fields.relativeDepartment} onChange={(e) => update('relativeDepartment', e.target.value)} disabled={submitting} />
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-border p-4">
                <Label className="text-base font-semibold mb-3 block">Document Declaration</Label>
                <div className="space-y-3 mb-4">
                  <p className="text-sm font-semibold leading-relaxed text-foreground rounded-md border border-border bg-muted/40 p-4">{DECLARATION_EN}</p>
                  <p dir="rtl" lang="ar" className="text-base font-bold leading-loose text-foreground text-right rounded-md border border-border bg-muted/40 p-4">{DECLARATION_AR}</p>
                </div>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <Checkbox checked={fields.declarationAccepted} onCheckedChange={(v) => update('declarationAccepted', v === true)} disabled={submitting} className={cn('mt-0.5', showErrors.declaration && !fields.declarationAccepted && 'border-destructive')} />
                  <span className="flex flex-col gap-1 text-sm font-semibold text-foreground">
                    <span>I have read and agree to the above declaration. <Req /></span>
                    <span dir="rtl" lang="ar" className="text-right">أقر بأنني قرأت الإقرار أعلاه وأوافق عليه.</span>
                  </span>
                </label>
              </div>

              {showErrors.declaration && !isDeclarationComplete() && (
                <p className="text-sm text-destructive font-medium">Please answer the relatives question and accept the declaration above.</p>
              )}

              <Button className="w-full gap-1.5" onClick={handleSubmit} disabled={submitting}>
                {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</> : 'Submit Profile'}
              </Button>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
