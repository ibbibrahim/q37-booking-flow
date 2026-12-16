import type { ContractType, EmployeeStatus, LeaveRequestStatus } from '../types/hr';
import type { HrContractStatus, HrEmployeeStatus, HrConductRecordType, HrDisciplinaryLevel } from '../types/hrApi';
import type { HrTranslationKey } from '../i18n/translations';
import { QATAR_BANKS } from '../types/freelanceProfile';

/** Seeded PRNG (mulberry32) so demo data is stable across reloads within a session. */
export function createSeededRandom(seed: number) {
  let a = seed;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function calcAge(dob: string, asOf: Date = new Date()): number {
  const birth = new Date(dob);
  let age = asOf.getFullYear() - birth.getFullYear();
  const m = asOf.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && asOf.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age;
}

export function formatDate(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function daysUntil(iso: string): number {
  const target = new Date(iso).getTime();
  const now = Date.now();
  return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
}

export function formatCurrencyQAR(amount: number): string {
  return `QAR ${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

export function contractTypeBadgeClass(type: ContractType): string {
  return type === 'Permanent'
    ? 'border-transparent bg-primary/15 text-primary'
    : 'border-transparent bg-violet-500/15 text-violet-600 dark:text-violet-300';
}

export function statusBadgeClass(status: EmployeeStatus): string {
  switch (status) {
    case 'Active':
      return 'border-transparent bg-success/15 text-success';
    case 'Retired':
      return 'border-transparent bg-muted text-muted-foreground';
    case 'End of Service':
      return 'border-transparent bg-destructive/15 text-destructive';
  }
}

export function leaveStatusBadgeClass(status: LeaveRequestStatus): string {
  switch (status) {
    case 'Approved':
      return 'border-transparent bg-success/15 text-success';
    case 'Rejected':
      return 'border-transparent bg-destructive/15 text-destructive';
    case 'Pending HR':
      return 'border-transparent bg-warning/15 text-warning';
    case 'Pending Department':
      return 'border-transparent bg-muted text-muted-foreground';
  }
}

export function hrEmployeeStatusBadgeClass(status: HrEmployeeStatus): string {
  switch (status) {
    case 'Active':
      return 'border-transparent bg-success/15 text-success';
    case 'On Leave':
      return 'border-transparent bg-warning/15 text-warning';
    case 'External Secondment':
      return 'border-transparent bg-primary/15 text-primary';
    case 'Retired':
      return 'border-transparent bg-muted text-muted-foreground';
    case 'End of Service':
      return 'border-transparent bg-destructive/15 text-destructive';
  }
}

export const CONTRACT_STATUS_LABEL: Record<HrContractStatus, string> = {
  AwaitingEmployeeSignature: 'Awaiting Employee',
  AwaitingDepartmentHeadSignature: 'Awaiting Dept. Head',
  AwaitingFinalSignature: 'Awaiting GM',
  Completed: 'Completed',
  Returned: 'Returned',
};

export const CONTRACT_STATUS_BADGE_CLASS: Record<HrContractStatus, string> = {
  AwaitingEmployeeSignature: 'border-transparent bg-warning/15 text-warning',
  AwaitingDepartmentHeadSignature: 'border-transparent bg-warning/15 text-warning',
  AwaitingFinalSignature: 'border-transparent bg-warning/15 text-warning',
  Completed: 'border-transparent bg-success/15 text-success',
  Returned: 'border-transparent bg-destructive/15 text-destructive',
};

export const CONDUCT_TYPE_LABEL_KEY: Record<HrConductRecordType, HrTranslationKey> = {
  Commendation: 'conductTypeCommendation',
  Disciplinary: 'conductTypeDisciplinary',
};

export const CONDUCT_LEVEL_LABEL_KEY: Record<HrDisciplinaryLevel, HrTranslationKey> = {
  VerbalWarning: 'conductLevelVerbalWarning',
  WrittenWarning: 'conductLevelWrittenWarning',
  FinalWarning: 'conductLevelFinalWarning',
  Deduction: 'conductLevelDeduction',
  Suspension: 'conductLevelSuspension',
};

export const CONDUCT_TYPE_BADGE_CLASS: Record<HrConductRecordType, string> = {
  Commendation: 'border-transparent bg-success/15 text-success',
  Disciplinary: 'border-transparent bg-destructive/15 text-destructive',
};

export function conductLevelBadgeClass(level: HrDisciplinaryLevel): string {
  switch (level) {
    case 'VerbalWarning':
      return 'border-transparent bg-muted text-muted-foreground';
    case 'WrittenWarning':
      return 'border-transparent bg-warning/15 text-warning';
    case 'FinalWarning':
    case 'Deduction':
    case 'Suspension':
      return 'border-transparent bg-destructive/15 text-destructive';
  }
}

/** Removes spaces, dashes and dots and upper-cases an IBAN. */
export function normalizeIban(v: string): string {
  return v.replace(/[\s\-.]/g, '').toUpperCase();
}

/** ISO 13616 mod-97 check; QA IBANs must be exactly 29 characters. */
export function isValidIban(v: string): boolean {
  const s = normalizeIban(v);
  if (s.length < 15 || s.length > 34) return false;
  if (s.startsWith('QA') && s.length !== 29) return false;
  const rearranged = s.slice(4) + s.slice(0, 4);
  let remainder = 0;
  for (const c of rearranged) {
    if (c >= '0' && c <= '9') remainder = (remainder * 10 + Number(c)) % 97;
    else if (c >= 'A' && c <= 'Z') remainder = (remainder * 100 + (c.charCodeAt(0) - 55)) % 97;
    else return false;
  }
  return remainder === 1;
}

/** Looks up the bank name from the 4-letter bank code of a Qatari IBAN. */
export function bankFromIban(v: string): string | null {
  const s = normalizeIban(v);
  if (!s.startsWith('QA') || s.length < 8) return null;
  const code = s.slice(4, 8);
  return QATAR_BANKS.find((b) => b.code === code)?.name ?? null;
}
