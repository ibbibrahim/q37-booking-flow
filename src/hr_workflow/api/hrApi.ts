import axios from 'axios';
import apiClient from '@/utils/apiClient';
import type {
  HrDepartment,
  HrDepartmentUnitType,
  HrSection,
  HrEmployee,
  HrEmployeeQuery,
  HrEmployeeListResult,
  CreateHrEmployeeDto,
  UpdateHrEmployeeStatusDto,
  ConvertToPermanentDto,
  HrQidScanResult,
  HrContract,
  HrEmployeeConductRecord,
  SaveConductRecordPayload,
  HrContractBatch,
  HrContractBatchKind,
  HrContractBatchDetail,
  HrContractSignerRole,
  HrSignatureMethod,
  HrContractAuditSummary,
  HrContractIntegrity,
  HrContractUploadVerification,
  HrDepartmentHead,
  CreateHrDepartmentHeadDto,
  HrDepartmentHeadSignature,
  HrFinalSignatorySignature,
  HrDepartmentCoordinator,
  CreateHrDepartmentCoordinatorDto,
  HrEligibleUser,
  HrEmployeeDocumentSlot,
  DocumentBundleItem,
} from '../types/hrApi';
import type { ProfileEntryType, ProfileEntryPayload } from '../types/freelanceProfile';

const API_BASE = '/api/hr';

function isNotFoundError(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404;
}

export const hrApi = {
  // Departments
  getDepartments: async (): Promise<HrDepartment[]> => {
    const { data } = await apiClient.get(`${API_BASE}/departments`);
    return data;
  },

  updateDepartment: async (id: number, dto: { nameEn: string; nameAr: string; sortOrder: number; unitType?: HrDepartmentUnitType }): Promise<HrDepartment> => {
    const { data } = await apiClient.put(`${API_BASE}/departments/${id}`, dto);
    return data;
  },

  // Sections
  getSections: async (departmentId?: number): Promise<HrSection[]> => {
    const { data } = await apiClient.get(`${API_BASE}/sections`, {
      params: departmentId ? { departmentId } : undefined,
    });
    return data;
  },

  // Employees
  searchEmployees: async (query: HrEmployeeQuery): Promise<HrEmployeeListResult> => {
    const { data } = await apiClient.get(`${API_BASE}/employees`, { params: query });
    return data;
  },

  getEmployee: async (id: number): Promise<HrEmployee> => {
    const { data } = await apiClient.get(`${API_BASE}/employees/${id}`);
    return data;
  },

  createEmployee: async (dto: CreateHrEmployeeDto): Promise<HrEmployee> => {
    const { data } = await apiClient.post(`${API_BASE}/employees`, dto);
    return data;
  },

  updateEmployee: async (id: number, dto: CreateHrEmployeeDto): Promise<HrEmployee> => {
    const { data } = await apiClient.put(`${API_BASE}/employees/${id}`, dto);
    return data;
  },

  updateEmployeeStatus: async (id: number, dto: UpdateHrEmployeeStatusDto): Promise<HrEmployee> => {
    const { data } = await apiClient.patch(`${API_BASE}/employees/${id}/status`, dto);
    return data;
  },

  convertToPermanent: async (id: number, dto: ConvertToPermanentDto): Promise<HrEmployee> => {
    const { data } = await apiClient.patch(`${API_BASE}/employees/${id}/convert-to-permanent`, dto);
    return data;
  },

  // Documents — uploaded via the backend (multipart -> Blob Storage), not signed URLs.
  // apiClient defaults Content-Type to application/json for every request, so it must be
  // explicitly cleared here — otherwise the browser can't attach the multipart boundary
  // and the backend rejects the request with 415 Unsupported Media Type.
  uploadProfilePicture: async (id: number, file: File): Promise<HrEmployee> => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await apiClient.post(`${API_BASE}/employees/${id}/profile-picture`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  uploadContractAttachment: async (id: number, file: File): Promise<HrEmployee> => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await apiClient.post(`${API_BASE}/employees/${id}/contracts`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  deleteContractAttachment: async (id: number, attachmentId: number): Promise<void> => {
    await apiClient.delete(`${API_BASE}/employees/${id}/contracts/${attachmentId}`);
  },

  // HRAdmin document edits on the employee record (multipart -> Blob Storage).
  replaceEmployeeDocument: async (id: number, slot: HrEmployeeDocumentSlot, file: File): Promise<HrEmployee> => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await apiClient.post(`${API_BASE}/employees/${id}/documents/${slot}`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  removeEmployeeDocument: async (id: number, slot: HrEmployeeDocumentSlot): Promise<HrEmployee> => {
    const { data } = await apiClient.delete(`${API_BASE}/employees/${id}/documents/${slot}`);
    return data;
  },

  addEmployeeEntry: async (id: number, type: ProfileEntryType, payload: ProfileEntryPayload, file?: File | null, translatedFile?: File | null): Promise<HrEmployee> => {
    const formData = new FormData();
    formData.append('payload', JSON.stringify(payload));
    if (file) formData.append('file', file);
    if (translatedFile) formData.append('translatedFile', translatedFile);
    const { data } = await apiClient.post(`${API_BASE}/employees/${id}/entries/${type}`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  updateEmployeeEntry: async (id: number, type: ProfileEntryType, entryId: number, payload: ProfileEntryPayload, file?: File | null, translatedFile?: File | null): Promise<HrEmployee> => {
    const formData = new FormData();
    formData.append('payload', JSON.stringify(payload));
    if (file) formData.append('file', file);
    if (translatedFile) formData.append('translatedFile', translatedFile);
    const { data } = await apiClient.put(`${API_BASE}/employees/${id}/entries/${type}/${entryId}`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  deleteEmployeeEntry: async (id: number, type: ProfileEntryType, entryId: number): Promise<HrEmployee> => {
    const { data } = await apiClient.delete(`${API_BASE}/employees/${id}/entries/${type}/${entryId}`);
    return data;
  },

  // "Download all" — ordered list of the documents that exist, then each
  // file's raw bytes proxied through our API (never a client-supplied URL).
  getDocumentBundle: async (id: number): Promise<DocumentBundleItem[]> => {
    const { data } = await apiClient.get(`${API_BASE}/employees/${id}/documents/bundle`);
    return data;
  },

  getDocumentFile: async (id: number, key: string): Promise<{ bytes: ArrayBuffer; contentType: string }> => {
    const response = await apiClient.get(`${API_BASE}/employees/${id}/documents/file`, {
      params: { key },
      responseType: 'arraybuffer',
    });
    const contentType = String(response.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    return { bytes: response.data, contentType };
  },

  // HR-only conduct & recognition records. The file is proxied through the API
  // (the stored URL is never exposed to the browser).
  getConductRecords: async (id: number): Promise<HrEmployeeConductRecord[]> => {
    const { data } = await apiClient.get(`${API_BASE}/employees/${id}/conduct-records`);
    return data;
  },

  getConductRecordFile: async (id: number, recordId: number): Promise<{ bytes: ArrayBuffer; contentType: string }> => {
    const response = await apiClient.get(`${API_BASE}/employees/${id}/conduct-records/${recordId}/file`, {
      responseType: 'arraybuffer',
    });
    const contentType = String(response.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    return { bytes: response.data, contentType };
  },

  addConductRecord: async (id: number, payload: SaveConductRecordPayload, file: File): Promise<HrEmployeeConductRecord> => {
    const formData = new FormData();
    formData.append('payload', JSON.stringify(payload));
    formData.append('file', file);
    const { data } = await apiClient.post(`${API_BASE}/employees/${id}/conduct-records`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  updateConductRecord: async (id: number, recordId: number, payload: SaveConductRecordPayload, file?: File | null): Promise<HrEmployeeConductRecord> => {
    const formData = new FormData();
    formData.append('payload', JSON.stringify(payload));
    if (file) formData.append('file', file);
    const { data } = await apiClient.put(`${API_BASE}/employees/${id}/conduct-records/${recordId}`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  deleteConductRecord: async (id: number, recordId: number): Promise<void> => {
    await apiClient.delete(`${API_BASE}/employees/${id}/conduct-records/${recordId}`);
  },

  // OCR scan of a single QID photo (front and back stacked in one image, matching the
  // Qatar app export) — returns extracted fields to pre-fill the form. Doesn't save
  // anything; the caller decides what to apply.
  scanQid: async (image: File): Promise<HrQidScanResult> => {
    const formData = new FormData();
    formData.append('image', image);
    const { data } = await apiClient.post(`${API_BASE}/employees/qid-scan`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  // Contract signing — the PDF itself is generated/stamped client-side
  // (pdf-lib); the backend just stores the working copy and the audit trail.
  // Pass batchId (from createContractBatch) to link this contract to a
  // batch — the backend then uses THAT batch's term/approval letter and
  // startDate/endDate/approvalLetter here are ignored. Without a batchId,
  // startDate/endDate/approvalLetter are only meaningful for the first
  // contract in a cycle — all optional.
  createContract: async (
    employeeId: number,
    pdf: Blob,
    options?: { startDate?: string; endDate?: string; approvalLetter?: File; batchId?: number }
  ): Promise<HrContract> => {
    const formData = new FormData();
    formData.append('employeeId', String(employeeId));
    formData.append('pdf', pdf, 'contract.pdf');
    if (options?.batchId) {
      formData.append('batchId', String(options.batchId));
    } else {
      if (options?.startDate) formData.append('startDate', options.startDate);
      if (options?.endDate) formData.append('endDate', options.endDate);
      if (options?.approvalLetter) formData.append('approvalLetter', options.approvalLetter);
    }
    const { data } = await apiClient.post(`${API_BASE}/contracts`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  // Creates the shared batch header for a "Start Contract Renewal" (or
  // "Start New Contract") submission — one term + one approval letter
  // upload. Call this once, then createContract(..., { batchId }) once per
  // selected employee.
  createContractBatch: async (
    startDate: string,
    endDate: string,
    employeeCount: number,
    kind: HrContractBatchKind,
    approvalLetter?: File
  ): Promise<HrContractBatch> => {
    const formData = new FormData();
    formData.append('startDate', startDate);
    formData.append('endDate', endDate);
    formData.append('employeeCount', String(employeeCount));
    formData.append('kind', kind);
    if (approvalLetter) formData.append('approvalLetter', approvalLetter);
    const { data } = await apiClient.post(`${API_BASE}/contract-batches`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  // Most recent first — the Contract page's "Batches" view. kind scopes to
  // one of the two Contract sub-menus (New/Renewal); omitted returns both.
  getContractBatches: async (kind?: HrContractBatchKind): Promise<HrContractBatch[]> => {
    const { data } = await apiClient.get(`${API_BASE}/contract-batches`, { params: kind ? { kind } : undefined });
    return data;
  },

  // Call once, right after every member contract in the batch has been
  // created (i.e. after the per-employee createContract loop finishes) —
  // emails each department's Coordinator(s) their own slice of the batch.
  notifyContractBatchCreated: async (batchId: number): Promise<void> => {
    await apiClient.post(`${API_BASE}/contract-batches/${batchId}/notify`);
  },

  // The batch plus its member contracts — the batch detail drill-down.
  getContractBatchDetail: async (batchId: number): Promise<HrContractBatchDetail> => {
    const { data } = await apiClient.get(`${API_BASE}/contract-batches/${batchId}`);
    return data;
  },

  // Coordinator's "Save" while filling the remaining fields directly on the
  // document, before it's sent to the employee for signature.
  updateContract: async (contractId: number, pdf: Blob): Promise<HrContract> => {
    const formData = new FormData();
    formData.append('pdf', pdf, 'contract.pdf');
    const { data } = await apiClient.put(`${API_BASE}/contracts/${contractId}`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  // The current working copy's raw bytes, proxied through our own API
  // rather than fetching the blob URL directly from the browser.
  getContractPdfBytes: async (contractId: number): Promise<ArrayBuffer> => {
    const { data } = await apiClient.get(`${API_BASE}/contracts/${contractId}/pdf`, {
      responseType: 'arraybuffer',
    });
    return data;
  },

  // The most recent contract for an employee, if any — used to resume an
  // in-progress renewal instead of starting a duplicate.
  getLatestContractForEmployee: async (employeeId: number): Promise<HrContract | null> => {
    try {
      const { data } = await apiClient.get(`${API_BASE}/contracts/by-employee/${employeeId}`);
      return data;
    } catch (error) {
      if (isNotFoundError(error)) return null;
      throw error;
    }
  },

  // One latest contract per employee (only for those that have one) — for
  // the Contract Renewal list's status column.
  getLatestContractsForEmployees: async (employeeIds: number[]): Promise<HrContract[]> => {
    if (employeeIds.length === 0) return [];
    const { data } = await apiClient.get(`${API_BASE}/contracts/by-employees`, {
      params: { ids: employeeIds.join(',') },
    });
    return data;
  },

  // "Discard & Restart" — deletes a still-in-progress draft entirely so the
  // coordinator can start clean. Backend rejects this once the employee has
  // signed (nothing left to discard at that point, it's part of the record).
  discardContract: async (contractId: number): Promise<void> => {
    await apiClient.delete(`${API_BASE}/contracts/${contractId}`);
  },

  signContract: async (
    contractId: number,
    pdf: Blob,
    role: HrContractSignerRole,
    signedByName: string,
    signatureMethod: HrSignatureMethod,
    verificationId: string,
    signedByEmail?: string | null,
    signatureImage?: { bytes: Uint8Array; type: 'png' | 'jpeg' } | null
  ): Promise<HrContract> => {
    const formData = new FormData();
    formData.append('pdf', pdf, 'contract-signed.pdf');
    formData.append('role', role);
    formData.append('signedByName', signedByName);
    if (signedByEmail) formData.append('signedByEmail', signedByEmail);
    formData.append('signatureMethod', signatureMethod);
    formData.append('verificationId', verificationId);
    if (signatureImage) {
      const blob = new Blob([new Uint8Array(signatureImage.bytes)], { type: `image/${signatureImage.type}` });
      formData.append('signatureImage', blob, `signature.${signatureImage.type === 'jpeg' ? 'jpg' : 'png'}`);
    }
    const { data } = await apiClient.post(`${API_BASE}/contracts/${contractId}/sign`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  // Full lifecycle timeline (Created, Saved, Viewed, Signed, Completed,
  // Discarded) — what an in-app audit-trail view and the Certificate of
  // Completion are both built from.
  getContractAuditSummary: async (contractId: number): Promise<HrContractAuditSummary> => {
    const { data } = await apiClient.get(`${API_BASE}/contracts/${contractId}/audit`);
    return data;
  },

  // Recomputes the stored PDF's SHA-256 and compares it against the hash
  // recorded at the last write — the actual tamper check.
  verifyContractIntegrity: async (contractId: number): Promise<HrContractIntegrity> => {
    const { data } = await apiClient.get(`${API_BASE}/contracts/${contractId}/integrity`);
    return data;
  },

  // Testing/validation utility — hashes a user-uploaded PDF and compares it
  // against this contract's trusted hash on record, to prove (or disprove)
  // that the uploaded file is byte-for-byte what the system produced.
  verifyUploadedContractPdf: async (contractId: number, pdf: File): Promise<HrContractUploadVerification> => {
    const formData = new FormData();
    formData.append('pdf', pdf, pdf.name);
    const { data } = await apiClient.post(`${API_BASE}/contracts/${contractId}/verify-upload`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  // Stores a client-generated Certificate of Completion PDF against a
  // Completed contract (as a separate document, not appended to it).
  saveContractCertificate: async (contractId: number, pdf: Blob): Promise<HrContract> => {
    const formData = new FormData();
    formData.append('pdf', pdf, 'certificate-of-completion.pdf');
    const { data } = await apiClient.post(`${API_BASE}/contracts/${contractId}/certificate`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  // Department Head or GM sending a contract back instead of signing —
  // terminal status (like Completed), reason required.
  returnContract: async (contractId: number, reason: string): Promise<HrContract> => {
    const { data } = await apiClient.post(`${API_BASE}/contracts/${contractId}/return`, { reason });
    return data;
  },

  getContractCertificateBytes: async (contractId: number): Promise<ArrayBuffer> => {
    const { data } = await apiClient.get(`${API_BASE}/contracts/${contractId}/certificate`, {
      responseType: 'arraybuffer',
    });
    return data;
  },

  // Department Heads — which department a user leads, scoping their
  // approval queue, and their saved signature (captured once, reused for
  // every contract they approve).
  getMyDepartmentHead: async (): Promise<HrDepartmentHead | null> => {
    try {
      const { data } = await apiClient.get(`${API_BASE}/department-heads/me`);
      return data;
    } catch (error) {
      if (isNotFoundError(error)) return null;
      throw error;
    }
  },

  // Department Coordinators — which department(s) a user coordinates
  // (requests new hires, runs interviews, handles leave requests). A user
  // can coordinate more than one department.
  getMyDepartmentCoordinatorIds: async (): Promise<number[]> => {
    const { data } = await apiClient.get(`${API_BASE}/department-coordinators/me`);
    return data;
  },

  getDepartmentCoordinators: async (): Promise<HrDepartmentCoordinator[]> => {
    const { data } = await apiClient.get(`${API_BASE}/department-coordinators`);
    return data;
  },

  getEligibleCoordinatorUsers: async (): Promise<HrEligibleUser[]> => {
    const { data } = await apiClient.get(`${API_BASE}/department-coordinators/eligible-users`);
    return data;
  },

  createDepartmentCoordinator: async (dto: CreateHrDepartmentCoordinatorDto): Promise<HrDepartmentCoordinator> => {
    const { data } = await apiClient.post(`${API_BASE}/department-coordinators`, dto);
    return data;
  },

  deleteDepartmentCoordinator: async (id: number): Promise<void> => {
    await apiClient.delete(`${API_BASE}/department-coordinators/${id}`);
  },

  getDepartmentHeads: async (): Promise<HrDepartmentHead[]> => {
    const { data } = await apiClient.get(`${API_BASE}/department-heads`);
    return data;
  },

  createDepartmentHead: async (dto: CreateHrDepartmentHeadDto): Promise<HrDepartmentHead> => {
    const { data } = await apiClient.post(`${API_BASE}/department-heads`, dto);
    return data;
  },

  deleteDepartmentHead: async (id: number): Promise<void> => {
    await apiClient.delete(`${API_BASE}/department-heads/${id}`);
  },

  getMyDepartmentHeadSignature: async (): Promise<HrDepartmentHeadSignature | null> => {
    try {
      const { data } = await apiClient.get(`${API_BASE}/department-heads/signature/me`);
      return data;
    } catch (error) {
      if (isNotFoundError(error)) return null;
      throw error;
    }
  },

  saveMyDepartmentHeadSignature: async (image: Blob, signatureMethod: HrSignatureMethod): Promise<HrDepartmentHeadSignature> => {
    const formData = new FormData();
    formData.append('image', image, 'signature.png');
    formData.append('signatureMethod', signatureMethod);
    const { data } = await apiClient.post(`${API_BASE}/department-heads/signature`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  // GM (Final Signatory) — same signature capture/reuse pattern as
  // Department Head, no department mapping (role membership alone scopes
  // the approval queue).
  getMyFinalSignatorySignature: async (): Promise<HrFinalSignatorySignature | null> => {
    try {
      const { data } = await apiClient.get(`${API_BASE}/final-signatories/signature/me`);
      return data;
    } catch (error) {
      if (isNotFoundError(error)) return null;
      throw error;
    }
  },

  saveMyFinalSignatorySignature: async (image: Blob, signatureMethod: HrSignatureMethod): Promise<HrFinalSignatorySignature> => {
    const formData = new FormData();
    formData.append('image', image, 'signature.png');
    formData.append('signatureMethod', signatureMethod);
    const { data } = await apiClient.post(`${API_BASE}/final-signatories/signature`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },
};
