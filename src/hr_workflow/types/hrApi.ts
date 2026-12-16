export type HrContractType = 'Permanent' | 'Freelance';

export type HrEmployeeStatus =
  | 'Active'
  | 'External Secondment'
  | 'On Leave'
  | 'Retired'
  | 'End of Service'
  | 'Onboarding'
  | 'Did Not Join';

export interface HrSection {
  id: number;
  departmentId: number;
  nameEn: string;
  nameAr: string;
  icon: string | null;
  sortOrder: number;
}

export type HrDepartmentUnitType = 'Department' | 'GmOffice';

export interface HrDepartment {
  id: number;
  nameEn: string;
  nameAr: string;
  unitType: HrDepartmentUnitType;
  icon: string | null;
  sortOrder: number;
  sections: HrSection[];
}

export type HrHistoryEventType =
  | 'Hired'
  | 'ContractType'
  | 'Department'
  | 'Section'
  | 'JobTitle'
  | 'Grade'
  | 'Status';

export interface HrEmployeeHistoryEvent {
  id: number;
  eventType: HrHistoryEventType;
  changeDate: string;

  fromContractType: HrContractType | null;
  toContractType: HrContractType | null;

  fromDepartmentId: number | null;
  fromDepartmentNameEn: string | null;
  fromDepartmentNameAr: string | null;
  toDepartmentId: number | null;
  toDepartmentNameEn: string | null;
  toDepartmentNameAr: string | null;

  fromSectionId: number | null;
  fromSectionNameEn: string | null;
  fromSectionNameAr: string | null;
  toSectionId: number | null;
  toSectionNameEn: string | null;
  toSectionNameAr: string | null;

  fromJobTitleEn: string | null;
  fromJobTitleAr: string | null;
  toJobTitleEn: string | null;
  toJobTitleAr: string | null;

  fromGrade: string | null;
  toGrade: string | null;

  fromStatus: string | null;
  toStatus: string | null;

  reason: string | null;
  note: string | null;
}

export interface HrContractAttachment {
  id: number;
  fileUrl: string;
  fileName: string;
  contentType: string | null;
  fileSizeBytes: number | null;
  createdAt: string;
}

export interface HrEmployeeHiringDocuments {
  hiringRequestId: number;
  applicationRef: string | null;
  interviewPdfUrl: string | null;
  ceoApprovalLetterUrl: string | null;
  startingDatePdfUrl: string | null;
}

export interface HrEmployeeContractDocument {
  contractId: number;
  applicationRef: string | null;
  /** Batch kind ("New" / "Renewal"), or "Contract" when there is no batch. */
  kind: string;
  batchLabel: string | null;
  status: string;
  startDate: string | null;
  endDate: string | null;
  pdfUrl: string | null;
  approvalLetterUrl: string | null;
  certificateUrl: string | null;
}

export interface HrEmployee {
  id: number;
  contractType: HrContractType;

  qmcJobNo: string | null;
  mawaredJobNo: string | null;
  associateJobNo: string | null;

  fullNameEn: string;
  fullNameAr: string;
  jobTitleEn: string;
  jobTitleAr: string;

  departmentId: number;
  departmentNameEn: string | null;
  departmentNameAr: string | null;
  sectionId: number | null;
  sectionNameEn: string | null;
  sectionNameAr: string | null;

  jobGroup: string | null;
  grade: string | null;
  joinDate: string | null;
  employmentBasis: string | null;
  employer: string | null;

  gender: string | null;
  nationality: string | null;
  isQatari: boolean | null;
  dob: string | null;
  age: number | null;
  maritalStatus: string | null;
  educationLevel: string | null;
  fieldOfStudy: string | null;

  qid: string | null;
  qidExpiry: string | null;
  passportNumber: string | null;
  passportExpiry: string | null;
  mobileNumber: string | null;
  emergencyNumber: string | null;
  emailWork: string | null;
  emailPersonal: string | null;

  monthlyRate: number | null;

  status: HrEmployeeStatus;
  statusNote: string | null;
  statusEffectiveDate: string | null;

  reward: string | null;
  profilePictureUrl: string | null;
  recentlyConvertedToPermanent: boolean;
  /** Set when this employee was created by converting a candidate through
   * the New Freelancer Hiring pipeline — null otherwise. The Contract
   * module's "New" vs "Renewal" picker is scoped by this field. */
  sourceHiringRequestId: number | null;

  // ---- Extended profile — populated when a freelance profile submission
  // was approved and merged; null for employees added directly via
  // "Add Employee" ----
  title: string | null;
  bloodType: string | null;
  address: string | null;
  residenceCountry: string | null;
  languages: string | null;
  cvUrl: string | null;
  qidImageUrl: string | null;
  passportImageUrl: string | null;
  employerNocLetterUrl: string | null;
  employerEstablishmentCardUrl: string | null;
  residencyType: string | null;
  sponsorQidUrl: string | null;
  emergencyContactName: string | null;
  emergencyContactRelationship: string | null;
  emergencyContactPhone: string | null;
  hasRelativesAtQbc: boolean | null;
  relativeFullName: string | null;
  relativeRelationship: string | null;
  relativeDepartment: string | null;
  bankCertificateUrl: string | null;
  bankBeneficiaryName: string | null;
  bankName: string | null;
  bankBranch: string | null;
  bankAccountNumber: string | null;
  bankIban: string | null;
  salaryPaymentMethod: 'BankTransfer' | 'Cheque' | null;
  declarationAccepted: boolean | null;
  declarationAcceptedAt: string | null;

  educations: HrEmployeeEducation[];
  experiences: HrEmployeeExperience[];
  certificates: HrEmployeeCertificate[];

  historyEvents: HrEmployeeHistoryEvent[];
  contractAttachments: HrContractAttachment[];

  /** Detail endpoint only — list endpoints don't send these. */
  hiringDocuments?: HrEmployeeHiringDocuments | null;
  contractDocuments?: HrEmployeeContractDocument[];

  createdAt: string;
  updatedAt: string;
}

export type HrEmployeeDocumentSlot =
  | 'cv' | 'employer-noc' | 'establishment-card' | 'sponsor-qid' | 'bank-certificate' | 'qid-image' | 'passport';

/** One downloadable document in the "Download all" bundle, in HR's order. */
export interface DocumentBundleItem {
  key: string;
  group: string;
  label: string;
  fileName: string;
}

export interface HrEmployeeEducation {
  id: number;
  qualificationLevel: string;
  major: string | null;
  attested: boolean;
  fileUrl: string;
  translatedFileUrl?: string | null;
}

export interface HrEmployeeExperience {
  id: number;
  companyName: string;
  country: string | null;
  jobTitle: string | null;
  fileUrl: string;
}

export interface HrEmployeeCertificate {
  id: number;
  title: string | null;
  fileUrl: string;
}

export interface CreateHrEmployeeDto {
  contractType: HrContractType;
  qmcJobNo?: string | null;
  mawaredJobNo?: string | null;
  associateJobNo?: string | null;
  fullNameEn: string;
  fullNameAr: string;
  jobTitleEn: string;
  jobTitleAr: string;
  departmentId: number;
  sectionId?: number | null;
  jobGroup?: string | null;
  grade?: string | null;
  joinDate?: string | null;
  employmentBasis?: string | null;
  employer?: string | null;
  gender?: string | null;
  nationality?: string | null;
  dob?: string | null;
  maritalStatus?: string | null;
  educationLevel?: string | null;
  fieldOfStudy?: string | null;
  qid: string;
  qidExpiry?: string | null;
  passportNumber?: string | null;
  passportExpiry?: string | null;
  mobileNumber?: string | null;
  emergencyNumber?: string | null;
  emailWork?: string | null;
  emailPersonal?: string | null;
  monthlyRate?: number | null;
  status: HrEmployeeStatus;
  statusNote?: string | null;
  statusEffectiveDate?: string | null;
  reward?: string | null;
}

export interface HrEmployeeQuery {
  contractType?: HrContractType;
  departmentId?: number;
  status?: HrEmployeeStatus;
  // Filters by the employee's most recent contract renewal status rather
  // than their HR status (`status` above) — 'NotStarted' means no HrContract
  // row exists for them yet.
  contractRenewalStatus?: HrContractStatus | 'NotStarted';
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface HrEmployeeListResult {
  total: number;
  page: number;
  pageSize: number;
  items: HrEmployee[];
}

export interface UpdateHrEmployeeStatusDto {
  status: HrEmployeeStatus;
  statusNote?: string | null;
  statusEffectiveDate?: string | null;
}

export interface HrQidScanResult {
  qid: string | null;
  dob: string | null;
  qidExpiry: string | null;
  nationality: string | null;
  fullNameEn: string | null;
  fullNameAr: string | null;
  // Government-listed visa occupation — reference only, never auto-applied to job title.
  occupation: string | null;
  passportNumber: string | null;
  passportExpiry: string | null;
  employer: string | null;
  residencyType: string | null;
  warnings: string[];
}

export type HrContractStatus =
  | 'AwaitingEmployeeSignature'
  | 'AwaitingDepartmentHeadSignature'
  | 'AwaitingFinalSignature'
  | 'Completed'
  | 'Returned';

export type HrContractSignerRole = 'Employee' | 'DepartmentHead' | 'GeneralManager';
export type HrSignatureMethod = 'Draw' | 'Type' | 'Upload';

export interface HrContractSignature {
  id: number;
  role: HrContractSignerRole;
  signedByName: string;
  signedByEmail: string | null;
  signatureMethod: HrSignatureMethod;
  imageUrl: string | null;
  verificationId: string | null;
  sha256Hash: string | null;
  ipAddress: string | null;
  signedAt: string;
}

export interface HrContract {
  id: number;
  /** "CON-{year}-{0000001}" — stable reference, never resets per year. */
  applicationRef: string | null;
  envelopeId: string;
  employeeId: number;
  status: HrContractStatus;
  pdfUrl: string;
  /** The contract's validity period — set once at creation (New or Start New Renewal). */
  startDate: string | null;
  endDate: string | null;
  approvalLetterUrl: string | null;
  /** Set when this contract was created as part of a "Start Contract Renewal" batch. */
  batchId: number | null;
  sha256Hash: string | null;
  certificateUrl: string | null;
  createdAt: string;
  updatedAt: string;
  signatures: HrContractSignature[];
}

/** One "Start Contract Renewal" (or "Start New Contract") submission — the
 * shared term/approval letter applied across however many employees were
 * selected together. kind is fixed at creation by which Contract sub-menu
 * started it. */
export type HrContractBatchKind = 'New' | 'Renewal';

export interface HrContractBatch {
  id: number;
  label: string;
  kind: HrContractBatchKind;
  startDate: string;
  endDate: string;
  approvalLetterUrl: string | null;
  employeeCount: number;
  createdAt: string;
  /** Current member contracts bucketed by status, e.g. { AwaitingEmployeeSignature: 8, Completed: 3 }. */
  statusCounts: Partial<Record<HrContractStatus, number>>;
}

export interface HrContractBatchMember {
  employeeId: number;
  employeeFullNameEn: string;
  employeeFullNameAr: string;
  employeeJobTitleEn: string;
  employeeJobTitleAr: string;
  employeeDepartmentNameEn: string | null;
  employeeDepartmentNameAr: string | null;
  contract: HrContract;
}

export interface HrContractBatchDetail {
  batch: HrContractBatch;
  members: HrContractBatchMember[];
}

export interface HrContractEvent {
  id: number;
  eventType: string;
  actorUserId: number | null;
  actorName: string | null;
  metadata: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface HrContractAuditSummary {
  contract: HrContract;
  events: HrContractEvent[];
}

export interface HrContractIntegrity {
  contractId: number;
  expectedHash: string | null;
  actualHash: string;
  isValid: boolean;
  checkedAt: string;
}

// Testing/validation utility result: a user-uploaded PDF's hash compared
// against the contract's trusted hash on record — distinct from
// HrContractIntegrity, which re-checks our own stored blob rather than an
// arbitrary uploaded file.
export interface HrContractUploadVerification {
  contractId: number;
  isValid: boolean;
  message: string;
  expectedHash: string | null;
  actualHash: string;
  checkedAt: string;
}

export interface HrDepartmentHead {
  id: number;
  userId: number;
  userDisplayName: string | null;
  departmentId: number;
  departmentNameEn: string;
  departmentNameAr: string;
}

export interface CreateHrDepartmentHeadDto {
  userId: number;
  departmentId: number;
}

export interface HrDepartmentCoordinator {
  id: number;
  userId: number;
  userDisplayName: string | null;
  userUsername: string | null;
  departmentId: number;
  departmentNameEn: string;
  departmentNameAr: string;
}

export interface CreateHrDepartmentCoordinatorDto {
  userId: number;
  departmentId: number;
}

export interface HrEligibleUser {
  id: number;
  displayName: string | null;
  username: string;
}

export interface HrDepartmentHeadSignature {
  userId: number;
  imageUrl: string;
  signatureMethod: HrSignatureMethod;
  updatedAt: string;
}

// GM (Final Signatory) — same shape as HrDepartmentHeadSignature, no
// department mapping since this role isn't department-scoped.
export interface HrFinalSignatorySignature {
  userId: number;
  imageUrl: string;
  signatureMethod: HrSignatureMethod;
  updatedAt: string;
}

export interface ConvertToPermanentDto {
  changeDate: string;
  reason: string;
  note?: string | null;
  qmcJobNo?: string | null;
  mawaredJobNo?: string | null;
  jobGroup?: string | null;
  grade?: string | null;
  joinDate?: string | null;
  gender?: string | null;
  nationality?: string | null;
  dob?: string | null;
  maritalStatus?: string | null;
  educationLevel?: string | null;
  fieldOfStudy?: string | null;
}

// HR-only conduct & recognition records. The file URL is never sent to the
// browser — the file is fetched through an HRAdmin-only proxy endpoint.
export type HrConductRecordType = 'Commendation' | 'Disciplinary';

export type HrDisciplinaryLevel = 'VerbalWarning' | 'WrittenWarning' | 'FinalWarning' | 'Deduction' | 'Suspension';

export const HR_CONDUCT_RECORD_TYPES: HrConductRecordType[] = ['Commendation', 'Disciplinary'];

export const HR_DISCIPLINARY_LEVELS: HrDisciplinaryLevel[] = [
  'VerbalWarning', 'WrittenWarning', 'FinalWarning', 'Deduction', 'Suspension',
];

export interface HrEmployeeConductRecord {
  id: number;
  recordType: HrConductRecordType;
  level: HrDisciplinaryLevel | null;
  recordDate: string;
  title: string;
  notes: string | null;
  fileName: string;
  contentType: string | null;
  fileSizeBytes: number | null;
  createdBy: number | null;
  createdByName: string | null;
  createdAt: string;
}

export interface SaveConductRecordPayload {
  recordType: HrConductRecordType;
  level: HrDisciplinaryLevel | null;
  recordDate: string;
  title: string;
  notes: string | null;
}
