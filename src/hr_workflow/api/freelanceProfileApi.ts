import apiClient from '@/utils/apiClient';
import type { HrQidScanResult } from '../types/hrApi';
import type {
  FreelanceProfileEducationDraft,
  FreelanceProfileExperienceDraft,
  FreelanceProfileCertificateDraft,
  FreelanceProfileFormFields,
  FreelanceProfileFormFiles,
  FreelanceProfileSubmission,
  FreelanceProfileSubmissionSummary,
  HrBankCertificateScanResult,
  FreelanceProfileDocumentSlot,
  ProfileEntryType,
  ProfileEntryPayload,
  UpdateFreelanceProfileDetailsDto,
} from '../types/freelanceProfile';

// apiClient's response interceptor reads this custom flag (see
// utils/apiClient.ts) but AxiosRequestConfig doesn't declare it.
declare module 'axios' {
  export interface AxiosRequestConfig {
    skipAuthRedirect?: boolean;
  }
}

const API_BASE = '/api/hr/freelance-profile';

// ---- Public, unauthenticated side — used by FreelanceProfileFormPage ----

export const freelanceProfilePublicApi = {
  scanQid: async (image: File): Promise<HrQidScanResult> => {
    const formData = new FormData();
    formData.append('image', image);
    const { data } = await apiClient.post(`${API_BASE}/scan-qid`, formData, {
      headers: { 'Content-Type': undefined },
      skipAuthRedirect: true,
    });
    return data;
  },

  scanBankCertificate: async (image: File): Promise<HrBankCertificateScanResult> => {
    const formData = new FormData();
    formData.append('image', image);
    const { data } = await apiClient.post(`${API_BASE}/scan-bank-certificate`, formData, {
      headers: { 'Content-Type': undefined },
      skipAuthRedirect: true,
    });
    return data;
  },

  submit: async (
    fields: FreelanceProfileFormFields,
    files: FreelanceProfileFormFiles,
    education: FreelanceProfileEducationDraft[],
    experience: FreelanceProfileExperienceDraft[],
    certificates: FreelanceProfileCertificateDraft[],
    hiringRequestToken?: string
  ): Promise<FreelanceProfileSubmission> => {
    const formData = new FormData();

    const payload = {
      ...fields,
      qid: fields.qid.trim() || null,
      qidExpiry: fields.qidExpiry || null,
      residencyType: fields.residencyType || null,
      salaryPaymentMethod: fields.salaryPaymentMethod || null,
      residencyDocsNote: fields.residencyDocsNote.trim() || null,
      phoneNumber: fields.phoneNumber ? `${fields.phoneCountryCode} ${fields.phoneNumber}`.trim() : '',
      emergencyContactPhone: fields.emergencyContactPhone
        ? `${fields.emergencyContactPhoneCountryCode} ${fields.emergencyContactPhone}`.trim()
        : '',
      hasRelativesAtQbc: fields.hasRelativesAtQbc === true,
      education: education.map((e, i) => ({
        qualificationLevel: e.qualificationLevel, major: e.major, attested: e.attested === true, fileKey: `education_${i}`,
        translatedFileKey: e.translatedFile ? `education_${i}_translated` : null,
      })),
      experience: experience.map((e, i) => ({ companyName: e.companyName, country: e.country, jobTitle: e.jobTitle, fileKey: `experience_${i}` })),
      certificates: certificates.map((c, i) => ({ title: c.title, fileKey: `certificates_${i}` })),
    };
    formData.append('payload', JSON.stringify(payload));
    if (hiringRequestToken) formData.append('hiringRequestToken', hiringRequestToken);

    const singleFiles: Array<[string, File | null]> = [
      ['qidImage', files.qidImage],
      ['passportImage', files.passportImage],
      ['photo', files.photo],
      ['cv', files.cv],
      ['employerNocLetter', files.employerNocLetter],
      ['employerEstablishmentCard', files.employerEstablishmentCard],
      ['sponsorQid', files.sponsorQid],
      ['bankCertificate', files.bankCertificate],
    ];
    for (const [key, file] of singleFiles) {
      if (file) formData.append(key, file);
    }

    education.forEach((e, i) => {
      if (e.file) formData.append(`education_${i}`, e.file);
      if (e.translatedFile) formData.append(`education_${i}_translated`, e.translatedFile);
    });
    experience.forEach((e, i) => { if (e.file) formData.append(`experience_${i}`, e.file); });
    certificates.forEach((c, i) => { if (c.file) formData.append(`certificates_${i}`, c.file); });

    const { data } = await apiClient.post(`${API_BASE}/submit`, formData, {
      headers: { 'Content-Type': undefined },
      skipAuthRedirect: true,
    });
    return data;
  },
};

// ---- Authenticated (HRAdmin) review side ----

export const freelanceProfileReviewApi = {
  getAll: async (): Promise<FreelanceProfileSubmissionSummary[]> => {
    const { data } = await apiClient.get(API_BASE);
    return data;
  },

  getById: async (id: number): Promise<FreelanceProfileSubmission> => {
    const { data } = await apiClient.get(`${API_BASE}/${id}`);
    return data;
  },

  approve: async (id: number, targetEmployeeId: number | null, reviewNotes: string | null): Promise<FreelanceProfileSubmission> => {
    const { data } = await apiClient.post(`${API_BASE}/${id}/approve`, {
      targetEmployeeId,
      reviewNotes,
    });
    return data;
  },

  reject: async (id: number, reason: string): Promise<FreelanceProfileSubmission> => {
    const { data } = await apiClient.post(`${API_BASE}/${id}/reject`, { reason });
    return data;
  },

  // ---- HRAdmin edits while the linked hiring request is still in progress ----

  updateDetails: async (id: number, dto: UpdateFreelanceProfileDetailsDto): Promise<FreelanceProfileSubmission> => {
    const { data } = await apiClient.put(`${API_BASE}/${id}`, dto);
    return data;
  },

  replaceDocument: async (id: number, slot: FreelanceProfileDocumentSlot, file: File): Promise<FreelanceProfileSubmission> => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await apiClient.post(`${API_BASE}/${id}/documents/${slot}`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  removeDocument: async (id: number, slot: FreelanceProfileDocumentSlot): Promise<FreelanceProfileSubmission> => {
    const { data } = await apiClient.delete(`${API_BASE}/${id}/documents/${slot}`);
    return data;
  },

  addEntry: async (id: number, type: ProfileEntryType, payload: ProfileEntryPayload, file?: File | null, translatedFile?: File | null): Promise<FreelanceProfileSubmission> => {
    const formData = new FormData();
    formData.append('payload', JSON.stringify(payload));
    if (file) formData.append('file', file);
    if (translatedFile) formData.append('translatedFile', translatedFile);
    const { data } = await apiClient.post(`${API_BASE}/${id}/entries/${type}`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  updateEntry: async (id: number, type: ProfileEntryType, entryId: number, payload: ProfileEntryPayload, file?: File | null, translatedFile?: File | null): Promise<FreelanceProfileSubmission> => {
    const formData = new FormData();
    formData.append('payload', JSON.stringify(payload));
    if (file) formData.append('file', file);
    if (translatedFile) formData.append('translatedFile', translatedFile);
    const { data } = await apiClient.put(`${API_BASE}/${id}/entries/${type}/${entryId}`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  deleteEntry: async (id: number, type: ProfileEntryType, entryId: number): Promise<FreelanceProfileSubmission> => {
    const { data } = await apiClient.delete(`${API_BASE}/${id}/entries/${type}/${entryId}`);
    return data;
  },
};
