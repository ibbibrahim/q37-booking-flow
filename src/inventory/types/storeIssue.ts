export type StoreIssueStatus = 'Issued' | 'PartiallyReturned' | 'Returned' | 'Completed';

export interface StoreIssueItem {
  id: number;
  inventoryItemId?: number | null;
  itemName: string;
  model?: string | null;
  categoryName?: string | null;
  quantity: number;
  returnRequired: boolean;
  returnedQty: number;
  outstandingQty: number;
  returnedAt?: string | null;
  returnedByName?: string | null;
}

export interface StoreIssue {
  id: number;
  issueNo: string;
  receiverUserId?: number | null;
  receiverName: string;
  receiverDepartment?: string | null;
  receiverPhone?: string | null;
  receiverEmail?: string | null;
  purpose?: string | null;
  expectedReturnAt?: string | null;
  status: StoreIssueStatus;
  issuedBy: number;
  issuedByName: string;
  issuedAt: string;
  signatureImageUrl: string;
  signatureMethod: string;
  verificationId: string;
  receiptPdfUrl: string;
  reminderCount: number;
  lastReminderAt?: string | null;
  lastReminderByName?: string | null;
  outstandingQty: number;
  isOverdue: boolean;
  items: StoreIssueItem[];
}

export interface StoreIssueSummary {
  issuedToday: number;
  itemsOutNow: number;
  overdueIssues: number;
  returnedToday: number;
}

export interface StoreIssuesListParams {
  from?: string;
  to?: string;
  search?: string;
  status?: string;
  outstandingOnly?: boolean;
  overdueOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export interface StoreIssuesListResponse {
  items: StoreIssue[];
  totalItems: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CreateStoreIssueItemDto {
  inventoryItemId?: number;
  itemName?: string;
  quantity: number;
  returnRequired: boolean;
}

export interface CreateStoreIssueDto {
  receiverUserId?: number;
  receiverName?: string;
  receiverDepartment?: string;
  receiverPhone?: string;
  receiverEmail?: string;
  purpose?: string;
  expectedReturnAt?: string;
  items: CreateStoreIssueItemDto[];
}

export interface ReturnStoreIssueLineDto {
  issueItemId: number;
  quantity: number;
}

export interface OutstandingIssue {
  issueId: number;
  issueNo?: string;
  receiverName: string;
  issuedAt: string;
  expectedReturnAt?: string | null;
  quantity: number;
}

export interface OverlappingCallsheet {
  callsheetId: number;
  title: string;
  startDateTime: string;
  endDateTime: string;
  quantity: number;
}

export interface InsufficientStockItem {
  inventoryItemId: number;
  itemName: string;
  requested: number;
  available: number;
  overlappingCallsheets: OverlappingCallsheet[];
  outstandingIssues: OutstandingIssue[];
}

/** Item row of GET /api/inventory/items/availability (inventory-module view of the shared endpoint). */
export interface StoreAvailabilityItem {
  inventoryItemId: number;
  itemName: string;
  model?: string | null;
  totalOwned: number;
  availableQty: number;
  issuedOutQty: number;
  overlappingCallsheets?: OverlappingCallsheet[];
  outstandingIssues?: OutstandingIssue[];
}
