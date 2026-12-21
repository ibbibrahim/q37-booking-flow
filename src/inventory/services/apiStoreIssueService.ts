import apiClient from '@/utils/apiClient';
import type {
  CreateStoreIssueDto,
  ReturnStoreIssueLineDto,
  StoreAvailabilityItem,
  StoreIssue,
  StoreIssuesListParams,
  StoreIssuesListResponse,
  StoreIssueSummary,
} from '../types/storeIssue';

const BASE = '/api/inventory/issues';

export const apiStoreIssueService = {
  async getIssues(params: StoreIssuesListParams = {}): Promise<StoreIssuesListResponse> {
    const query: Record<string, string | number | boolean> = {};
    if (params.from) query.from = params.from;
    if (params.to) query.to = params.to;
    if (params.search) query.search = params.search;
    if (params.status) query.status = params.status;
    if (params.outstandingOnly) query.outstandingOnly = true;
    if (params.overdueOnly) query.overdueOnly = true;
    if (params.page !== undefined) query.page = params.page;
    if (params.pageSize !== undefined) query.pageSize = params.pageSize;
    const { data } = await apiClient.get<StoreIssuesListResponse>(BASE, { params: query });
    return data;
  },

  async getIssue(id: number): Promise<StoreIssue> {
    const { data } = await apiClient.get<StoreIssue>(`${BASE}/${id}`);
    return data;
  },

  async getSummary(): Promise<StoreIssueSummary> {
    const { data } = await apiClient.get<StoreIssueSummary>(`${BASE}/summary`);
    return data;
  },

  async createIssue(
    payload: CreateStoreIssueDto,
    signatureImage: Blob,
    signatureMethod: string,
    verificationId: string
  ): Promise<StoreIssue> {
    const form = new FormData();
    form.append('payload', JSON.stringify(payload));
    form.append('signatureImage', signatureImage, 'signature.png');
    form.append('signatureMethod', signatureMethod);
    form.append('verificationId', verificationId);
    const { data } = await apiClient.post<StoreIssue>(BASE, form, {
      headers: { 'Content-Type': undefined },
    });
    return data;
  },

  async returnItems(id: number, lines: ReturnStoreIssueLineDto[]): Promise<StoreIssue> {
    const { data } = await apiClient.post<StoreIssue>(`${BASE}/${id}/returns`, { lines });
    return data;
  },

  async sendReminder(id: number): Promise<StoreIssue> {
    const { data } = await apiClient.post<StoreIssue>(`${BASE}/${id}/remind`);
    return data;
  },

  /** Live stock for all active items between start and end (local datetime, same format as the callsheet code). */
  async getAvailability(start: string, end: string): Promise<StoreAvailabilityItem[]> {
    const { data } = await apiClient.get<{ items: StoreAvailabilityItem[] }>(
      '/api/inventory/items/availability',
      { params: { start, end } }
    );
    return data.items;
  },
};
