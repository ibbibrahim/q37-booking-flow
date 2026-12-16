export interface HrBankCertificateScanResult {
  beneficiaryName: string | null;
  bankName: string | null;
  branch: string | null;
  accountNumber: string | null;
  iban: string | null;
  warnings: string[];
}

export interface FreelanceProfileEntry {
  id: number;
  title: string | null;
  companyName: string | null;
  country: string | null;
  jobTitle: string | null;
  qualificationLevel: string | null;
  major: string | null;
  attested: boolean;
  fileUrl: string;
  translatedFileUrl?: string | null;
}

export type FreelanceProfileStatus = 'Pending' | 'Approved' | 'Rejected';

export interface FreelanceProfileSubmission {
  id: number;
  status: FreelanceProfileStatus;
  title: string | null;
  fullNameEn: string;
  fullNameAr: string | null;
  qid: string | null;
  qidExpiry: string | null;
  qidImageUrl: string | null;
  passportImageUrl: string | null;
  passportNumber: string | null;
  passportExpiry: string | null;
  nationality: string | null;
  dob: string | null;
  employer: string | null;
  employerNocLetterUrl: string | null;
  employerEstablishmentCardUrl: string | null;
  residencyType: ResidencyType | null;
  /** Candidate's declaration: can they provide the residency documents before joining? null = not asked / none needed. */
  canProvideResidencyDocs: boolean | null;
  residencyDocsNote: string | null;
  sponsorQidUrl: string | null;
  gender: string | null;
  bloodType: string | null;
  maritalStatus: string | null;
  phoneNumber: string | null;
  personalEmail: string | null;
  address: string | null;
  residenceCountry: string | null;
  languages: string | null;
  photoUrl: string | null;
  cvUrl: string | null;
  emergencyContactName: string | null;
  emergencyContactRelationship: string | null;
  emergencyContactPhone: string | null;
  education: FreelanceProfileEntry[];
  experience: FreelanceProfileEntry[];
  certificates: FreelanceProfileEntry[];
  hasRelativesAtQbc: boolean;
  relativeFullName: string | null;
  relativeRelationship: string | null;
  relativeDepartment: string | null;
  /** Not every candidate has a bank account yet — Cheque means the bank
   * certificate/fields below are deliberately empty, not missing data. */
  paymentMethod: 'BankTransfer' | 'Cheque';
  bankCertificateUrl: string | null;
  bankBeneficiaryName: string | null;
  bankName: string | null;
  bankBranch: string | null;
  bankAccountNumber: string | null;
  bankIban: string | null;
  salaryPaymentMethod: SalaryPaymentMethod | null;
  declarationAccepted: boolean;
  declarationAcceptedAt: string | null;
  matchedEmployeeId: number | null;
  matchedEmployeeName: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  createdAt: string;
}

export interface FreelanceProfileSubmissionSummary {
  id: number;
  status: FreelanceProfileStatus;
  fullNameEn: string;
  qid: string | null;
  matchedEmployeeId: number | null;
  matchedEmployeeName: string | null;
  createdAt: string;
}

// ---- Form-side working state (before submission) ----

export interface FreelanceProfileEducationDraft {
  qualificationLevel: string;
  major: string;
  attested: boolean | null; // null = not yet chosen — an explicit answer is required
  file: File | null;
  translatedFile: File | null; // optional Arabic translated copy
}

export interface FreelanceProfileExperienceDraft {
  companyName: string;
  country: string;
  jobTitle: string;
  file: File | null;
}

export interface FreelanceProfileCertificateDraft {
  title: string;
  file: File | null;
}

export interface FreelanceProfileFormFields {
  title: string;
  fullNameEn: string;
  fullNameAr: string;
  qid: string;
  qidExpiry: string;
  passportNumber: string;
  passportExpiry: string;
  nationality: string;
  dob: string;
  employer: string;
  residencyType: ResidencyType | ''; // '' = not yet chosen
  canProvideResidencyDocs: boolean | null; // null = not yet chosen (or no documents needed)
  residencyDocsNote: string;
  gender: string;
  bloodType: string;
  maritalStatus: string;
  phoneCountryCode: string;
  phoneNumber: string;
  personalEmail: string;
  address: string;
  residenceCountry: string;
  languages: string;
  emergencyContactName: string;
  emergencyContactRelationship: string;
  emergencyContactPhoneCountryCode: string;
  emergencyContactPhone: string;
  hasRelativesAtQbc: boolean | null; // null = not yet chosen — an explicit answer is required
  relativeFullName: string;
  relativeRelationship: string;
  relativeDepartment: string;
  bankBeneficiaryName: string;
  bankName: string;
  bankBranch: string;
  bankAccountNumber: string;
  bankIban: string;
  salaryPaymentMethod: SalaryPaymentMethod | '';
  declarationAccepted: boolean;
}

export interface FreelanceProfileFormFiles {
  qidImage: File | null;
  passportImage: File | null;
  photo: File | null;
  cv: File | null;
  employerNocLetter: File | null;
  employerEstablishmentCard: File | null;
  /** Family sponsorship only — uploaded on /employee-profile. */
  sponsorQid: File | null;
  bankCertificate: File | null;
}

export type SalaryPaymentMethod = 'BankTransfer' | 'Cheque';

// Display names must match the backend's QatarBankCodes (HrBankCertificateScanService).
export const QATAR_BANKS: { code: string; name: string }[] = [
  { code: 'QNBA', name: 'QNB' },
  { code: 'CBQA', name: 'Commercial Bank' },
  { code: 'DOHB', name: 'Doha Bank' },
  { code: 'QISB', name: 'Qatar Islamic Bank (QIB)' },
  { code: 'QIIB', name: 'QIIB' },
  { code: 'MAFR', name: 'Masraf Al Rayan' },
  { code: 'ABQQ', name: 'Ahli Bank' },
  { code: 'BRWA', name: 'Dukhan Bank' },
  { code: 'KLJI', name: 'Al Khaliji' },
  { code: 'IBOQ', name: 'International Bank of Qatar' },
  { code: 'ARAB', name: 'Arab Bank' },
  { code: 'HSBC', name: 'HSBC' },
  { code: 'SCBL', name: 'Standard Chartered' },
  { code: 'MSHQ', name: 'Mashreq' },
  { code: 'BNPA', name: 'BNP Paribas' },
  { code: 'QDBA', name: 'Qatar Development Bank' },
];

export type ResidencyType = 'Company' | 'Housing' | 'Family' | 'QatariNational';
export type ResidencyDocKey = 'noc' | 'establishmentCard' | 'sponsorQid';

export const RESIDENCY_TYPES: Record<ResidencyType, { labelEn: string; labelAr: string; hint: string; docs: ResidencyDocKey[] }> = {
  Company: { labelEn: 'Company Sponsorship', labelAr: 'إقامة على شركة', hint: 'NOC + Establishment Card', docs: ['noc', 'establishmentCard'] },
  Housing: { labelEn: 'Housing Residence', labelAr: 'إقامة سكن', hint: 'No NOC required', docs: [] },
  Family: { labelEn: 'Family Sponsorship', labelAr: 'إقامة عائلية', hint: 'Sponsor NOC + Sponsor QID', docs: ['noc', 'sponsorQid'] },
  QatariNational: { labelEn: 'Qatari National', labelAr: 'مواطن قطري', hint: 'No documents required', docs: [] },
};

// ---- Admin editing (HRAdmin) ----

export type FreelanceProfileDocumentSlot =
  | 'qid-image' | 'passport' | 'photo' | 'cv' | 'employer-noc' | 'establishment-card' | 'sponsor-qid' | 'bank-certificate';

export type ProfileEntryType = 'education' | 'experience' | 'certificates';

export interface EducationEntryPayload { qualificationLevel: string; major: string; attested: boolean; removeTranslatedFile?: boolean }
export interface ExperienceEntryPayload { companyName: string; country: string; jobTitle: string }
export interface CertificateEntryPayload { title: string }

export type ProfileEntryPayload = EducationEntryPayload | ExperienceEntryPayload | CertificateEntryPayload;

/** Dates are "yyyy-MM-dd" or null; every string is nullable except fullNameEn. */
export interface UpdateFreelanceProfileDetailsDto {
  title: string | null;
  fullNameEn: string;
  fullNameAr: string | null;
  qid: string | null;
  qidExpiry: string | null;
  passportNumber: string | null;
  passportExpiry: string | null;
  nationality: string | null;
  dob: string | null;
  gender: string | null;
  bloodType: string | null;
  maritalStatus: string | null;
  employer: string | null;
  residenceCountry: string | null;
  languages: string | null;
  phoneNumber: string | null;
  personalEmail: string | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactRelationship: string | null;
  emergencyContactPhone: string | null;
}
