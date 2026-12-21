import { useEffect, useMemo, useRef, useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { DateRangePicker } from '@/components/DateRangePicker';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Loader2, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ListFilterBar } from '@/components/ui/list-filter-bar';
import {
  ListPaginationBar,
  getInitialPage,
  getInitialPageSize,
} from '@/components/ui/list-pagination-bar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { StatusPill } from '@/components/ui/status-pill';
import { UserAvatar } from '@/components/ui/user-avatar';
import { ViewToggle, type ViewToggleValue } from '@/components/ui/view-toggle';
import { cn } from '@/lib/utils';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getApiErrorMessage } from '../../utils/apiError';
import { getVizrtCleanupList, listCreativeRequests } from '../services/creativeApi';
import { exportVizrtCleanupList } from '../utils/vizrtCleanupExport';
import { CREATIVE_STATUS_LABEL, PRIORITY_TONES, STATUS_TONES, buildCreativeListFilters } from '../utils/creativeList';
import { CreativeBoard } from './CreativeBoard';
import { useCreativeRequestChanged } from '../hooks/useCreativeRequestChanged';
import {
  CREATIVE_REQUEST_STATUS,
  CREATIVE_REQUEST_TYPE_LABEL,
  creativePermissionsFor,
  visibleRequestTypesFor,
} from '../types/creative';

const PAGINATION_STORAGE_KEY = 'creative-request-list';
const STATUS_OPTIONS = [
  'All',
  CREATIVE_REQUEST_STATUS.Submitted,
  CREATIVE_REQUEST_STATUS.InProgress,
  CREATIVE_REQUEST_STATUS.Completed,
  CREATIVE_REQUEST_STATUS.NeedsRevision,
  CREATIVE_REQUEST_STATUS.Approved,
  CREATIVE_REQUEST_STATUS.Cancelled,
];

const headClass = 'h-10 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground';
const GRID_CLASS =
  'min-w-[1180px] [&_th]:border-r [&_td]:border-r [&_th]:border-border/70 [&_td]:border-border/70 [&_th:last-child]:border-r-0 [&_td:last-child]:border-r-0';

const VIEW_MODE_STORAGE_KEY = 'creative-view-mode';
type ViewMode = ViewToggleValue;

const FILTERS_STORAGE_KEY = 'creative-request-list:filters:v1';

interface PersistedFilters {
  searchQuery: string;
  status: string;
  requestType: string;
  dateFrom?: string;
  dateTo?: string;
}

function parseIsoDateRange(fromIso?: string, toIso?: string): DateRange | undefined {
  if (!fromIso && !toIso) return undefined;
  return {
    from: fromIso ? new Date(fromIso) : undefined,
    to: toIso ? new Date(toIso) : undefined,
  };
}

function loadPersistedFilters(): PersistedFilters {
  const defaults: PersistedFilters = { searchQuery: '', status: 'All', requestType: 'All' };
  try {
    const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedFilters>;
    return {
      searchQuery: typeof parsed.searchQuery === 'string' ? parsed.searchQuery : '',
      status: typeof parsed.status === 'string' ? parsed.status : 'All',
      requestType: typeof parsed.requestType === 'string' ? parsed.requestType : 'All',
      dateFrom: typeof parsed.dateFrom === 'string' ? parsed.dateFrom : undefined,
      dateTo: typeof parsed.dateTo === 'string' ? parsed.dateTo : undefined,
    };
  } catch {
    return defaults;
  }
}

function persistFilters(f: PersistedFilters) {
  try {
    localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(f));
  } catch {
    // storage unavailable — filters just won't persist
  }
}

export function CreativeRequestListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const perms = creativePermissionsFor(user?.roles ?? []);
  const visibleTypes = visibleRequestTypesFor(user?.roles ?? []);

  const { showToast } = useToast();
  const [exporting, setExporting] = useState(false);
  const persisted = useMemo(() => loadPersistedFilters(), []);
  const [searchInput, setSearchInput] = useState(persisted.searchQuery);
  const [search, setSearch] = useState(persisted.searchQuery);
  const [status, setStatus] = useState(() => (STATUS_OPTIONS.includes(persisted.status) ? persisted.status : 'All'));
  const [requestType, setRequestType] = useState(() =>
    persisted.requestType === 'All' || (visibleTypes as string[]).includes(persisted.requestType)
      ? persisted.requestType
      : 'All'
  );
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() =>
    parseIsoDateRange(persisted.dateFrom, persisted.dateTo)
  );
  const [page, setPage] = useState(() => getInitialPage(PAGINATION_STORAGE_KEY));
  const [pageSize, setPageSize] = useState(() => getInitialPageSize(PAGINATION_STORAGE_KEY, 10));

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'grid' ? 'grid' : 'list';
    } catch {
      return 'list';
    }
  });

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // storage unavailable — the choice just won't persist
    }
  };

  const skipSearchPageReset = useRef(true);
  useEffect(() => {
    const handle = setTimeout(() => setSearch(searchInput), 350);
    return () => clearTimeout(handle);
  }, [searchInput]);

  useEffect(() => {
    if (skipSearchPageReset.current) {
      skipSearchPageReset.current = false;
      return;
    }
    setPage(1);
  }, [search]);

  useEffect(() => {
    persistFilters({
      searchQuery: searchInput,
      status,
      requestType,
      dateFrom: dateRange?.from?.toISOString(),
      dateTo: dateRange?.to?.toISOString(),
    });
  }, [searchInput, status, requestType, dateRange]);

  const sharedFilters = useMemo(
    () => buildCreativeListFilters({ search, requestType, dateRange }),
    [search, requestType, dateRange]
  );

  const { data, isLoading, isError } = useQuery({
    queryKey: ['creative-requests', page, pageSize, search, status, requestType, dateRange?.from, dateRange?.to],
    queryFn: () =>
      listCreativeRequests({
        ...sharedFilters,
        page,
        perPage: pageSize,
        status: status === 'All' ? undefined : status,
      }),
    placeholderData: (prev) => prev,
    enabled: viewMode === 'list',
  });

  useCreativeRequestChanged(() => {
    queryClient.invalidateQueries({ queryKey: ['creative-requests'] });
    queryClient.invalidateQueries({ queryKey: ['creative', 'board'] });
  });

  const items = data?.items ?? [];
  const totalItems = data?.totalItems ?? 0;
  const canCreate = perms.canCreateSocialMediaHeadline || perms.canCreateProducerRequest;
  const isAdmin = user?.roles?.includes('Admin') ?? false;

  async function handleExportCleanup() {
    setExporting(true);
    try {
      const list = await getVizrtCleanupList();
      if (list.length === 0) {
        showToast('Nothing to clean up — no expired images.', 'success');
        return;
      }
      await exportVizrtCleanupList(list);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Could not export the Vizrt cleanup list'), 'error');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <ViewToggle value={viewMode} onChange={handleViewModeChange} />
        <div className="flex-1" />
        {isAdmin && (
          <Button type="button" variant="outline" onClick={handleExportCleanup} disabled={exporting}>
            {exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
            Export Vizrt Cleanup
          </Button>
        )}
        {canCreate && (
          <button
            type="button"
            onClick={() => navigate('/creative-requests/new')}
            className="flex items-center gap-2 px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors font-medium whitespace-nowrap"
          >
            <Plus size={18} />
            New Request
          </button>
        )}
      </div>

      <ListFilterBar>
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-4">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search program…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>
          {viewMode === 'list' && (
            <Select
              value={status}
              onValueChange={(v) => {
                setPage(1);
                setStatus(v);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s === 'All' ? 'All statuses' : (CREATIVE_STATUS_LABEL[s] ?? s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select
            value={requestType}
            onValueChange={(v) => {
              setPage(1);
              setRequestType(v);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All types</SelectItem>
              {visibleTypes.map((t) => (
                <SelectItem key={t} value={t}>
                  {CREATIVE_REQUEST_TYPE_LABEL[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DateRangePicker
            value={dateRange}
            onChange={(r) => {
              setPage(1);
              setDateRange(r);
            }}
            className="w-full"
          />
        </div>
      </ListFilterBar>

      {viewMode === 'list' && (
        <ListPaginationBar
          currentPage={page}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(n) => {
            setPage(1);
            setPageSize(n);
          }}
          storageKey={PAGINATION_STORAGE_KEY}
          disabled={isLoading}
        />
      )}

      {viewMode === 'grid' ? (
        <CreativeBoard filters={sharedFilters} onOpen={(r) => navigate(`/creative-requests/${r.id}`)} />
      ) : (
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <Table className={GRID_CLASS}>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className={cn(headClass, 'w-[80px]')}>ID</TableHead>
                <TableHead className={cn(headClass, 'w-[320px]')}>Title</TableHead>
                <TableHead className={cn(headClass, 'w-[170px]')}>Type</TableHead>
                <TableHead className={cn(headClass, 'w-[150px]')}>Status</TableHead>
                <TableHead className={cn(headClass, 'w-[110px]')}>Priority</TableHead>
                <TableHead className={cn(headClass, 'w-[170px]')}>Air date</TableHead>
                <TableHead className={cn(headClass, 'w-[200px]')}>Requested by</TableHead>
                <TableHead className={cn(headClass, 'w-[200px]')}>Claimed by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={8} className="py-16 text-center">
                    <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-primary border-r-transparent" />
                  </TableCell>
                </TableRow>
              ) : isError ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={8} className="py-16 text-center text-destructive">
                    Could not load requests. Check your connection and try again.
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={8} className="py-16 text-center text-muted-foreground">
                    No requests found.
                  </TableCell>
                </TableRow>
              ) : (
                items.map((r) => (
                  <TableRow
                    key={r.id}
                    className="group cursor-pointer transition-colors hover:bg-muted/30"
                    onClick={() => navigate(`/creative-requests/${r.id}`)}
                  >
                    <TableCell className="py-3 font-mono text-xs tabular-nums text-muted-foreground">
                      {r.id}
                    </TableCell>
                    <TableCell className="max-w-[360px] py-3">
                      <p dir="auto" className="truncate font-medium text-card-foreground" title={r.title}>
                        {r.title}
                      </p>
                      {r.program && <p className="truncate text-xs text-muted-foreground">{r.program}</p>}
                    </TableCell>
                    <TableCell className="py-3 text-sm">
                      {CREATIVE_REQUEST_TYPE_LABEL[r.requestType] ?? r.requestType}
                    </TableCell>
                    <TableCell className="py-3">
                      <StatusPill tone={STATUS_TONES[r.status] ?? 'muted'} ping={r.status === CREATIVE_REQUEST_STATUS.InProgress} className={r.status === CREATIVE_REQUEST_STATUS.InProgress ? 'animate-pulse' : undefined}>{CREATIVE_STATUS_LABEL[r.status] ?? r.status}</StatusPill>
                    </TableCell>
                    <TableCell className="py-3">
                      <StatusPill tone={PRIORITY_TONES[r.priority] ?? 'muted'} ping={r.priority === 'Urgent'}>
                        {r.priority}
                      </StatusPill>
                    </TableCell>
                    <TableCell className="py-3 text-xs tabular-nums text-muted-foreground">
                      {new Date(r.airDate).toLocaleDateString()} {r.airTime}
                    </TableCell>
                    <TableCell className="py-3">
                      {r.createdByName ? (
                        <div className="flex items-center gap-2">
                          <UserAvatar name={r.createdByName} />
                          <span className="truncate text-sm">{r.createdByName}</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground/50">—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-3">
                      {r.claimedByName ? (
                        <div className="flex items-center gap-2">
                          <UserAvatar name={r.claimedByName} />
                          <span className="truncate text-sm">{r.claimedByName}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground/60">Unclaimed</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      )}
    </div>
  );
}
