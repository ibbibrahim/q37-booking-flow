import { useEffect, useMemo, useRef, useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { format, formatDistanceToNowStrict } from 'date-fns';
import { DateRangePicker } from '@/components/DateRangePicker';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Download, ListChecks, Loader2, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { useSignalR } from '../../contexts/SignalRContext';
import { useToast } from '../../contexts/ToastContext';
import { getApiErrorMessage } from '../../utils/apiError';
import { getVizrtCleanupList, listCreativeRequests } from '../services/creativeApi';
import { exportVizrtCleanupList } from '../utils/vizrtCleanupExport';
import { CREATIVE_STATUS_LABEL, PRIORITY_TONES, STATUS_TONES, buildCreativeListFilters } from '../utils/creativeList';
import { CreativeBoard } from './CreativeBoard';
import { UnreadMessagesPill } from './UnreadMessagesPill';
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

const PENDING_POPUP_LIMIT = 50;
const PENDING_STATUSES = [
  CREATIVE_REQUEST_STATUS.Submitted,
  CREATIVE_REQUEST_STATUS.InProgress,
  CREATIVE_REQUEST_STATUS.NeedsRevision,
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
  onlyMine: boolean;
  claimedByMe: boolean;
}

function parseIsoDateRange(fromIso?: string, toIso?: string): DateRange | undefined {
  if (!fromIso && !toIso) return undefined;
  return {
    from: fromIso ? new Date(fromIso) : undefined,
    to: toIso ? new Date(toIso) : undefined,
  };
}

function loadPersistedFilters(): PersistedFilters {
  // onlyMine defaults ON (mirrors the booking list's "Show my requests only").
  const defaults: PersistedFilters = { searchQuery: '', status: 'All', requestType: 'All', onlyMine: true, claimedByMe: false };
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
      onlyMine: typeof parsed.onlyMine === 'boolean' ? parsed.onlyMine : true,
      claimedByMe: typeof parsed.claimedByMe === 'boolean' ? parsed.claimedByMe : false,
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
  // Requesters (Social Media / producers) get a "my requests only" switch; the fulfilling teams
  // (Graphics / Motion, and Admin) always see the whole queue.
  const canFilterMine =
    (perms.canCreateSocialMediaHeadline || perms.canCreateProducerRequest) &&
    !perms.canFulfillGraphicsRequest &&
    !perms.canFulfillMotionGraphicsRequest;
  const [onlyMine, setOnlyMine] = useState<boolean>(persisted.onlyMine);
  const mine = canFilterMine && onlyMine;
  // Fulfilling teams (Graphics / Motion, and Admin) get an "All requests | Claimed by me" tab.
  const canFilterClaimed = perms.canFulfillGraphicsRequest || perms.canFulfillMotionGraphicsRequest;
  const [claimedTab, setClaimedTab] = useState<boolean>(persisted.claimedByMe);
  const claimedByMe = canFilterClaimed && claimedTab;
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
      onlyMine,
      claimedByMe: claimedTab,
    });
  }, [searchInput, status, requestType, dateRange, onlyMine, claimedTab]);

  const sharedFilters = useMemo(
    () => buildCreativeListFilters({ search, requestType, dateRange, mine, claimedByMe }),
    [search, requestType, dateRange, mine, claimedByMe]
  );

  const { data, isLoading, isError } = useQuery({
    queryKey: ['creative-requests', page, pageSize, search, status, requestType, dateRange?.from, dateRange?.to, mine, claimedByMe],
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

  // A new thread message (CreativeCommentCreated notification) changes the unread badge counts.
  const { listen } = useSignalR();
  useEffect(() => {
    const unsubscribe = listen('NotificationCreated', (data: { entityType?: string; type?: string }) => {
      if (data?.entityType === 'CreativeRequest' && data?.type === 'CreativeCommentCreated') {
        queryClient.invalidateQueries({ queryKey: ['creative-requests'] });
        queryClient.invalidateQueries({ queryKey: ['creative', 'board'] });
      }
    });
    return unsubscribe;
  }, [listen, queryClient]);

  useCreativeRequestChanged(() => {
    queryClient.invalidateQueries({ queryKey: ['creative-requests'] });
    queryClient.invalidateQueries({ queryKey: ['creative', 'board'] });
  });

  const showPending = perms.canFulfillGraphicsRequest || perms.canFulfillMotionGraphicsRequest;
  const [pendingOpen, setPendingOpen] = useState(false);
  const [pendingSearch, setPendingSearch] = useState('');

  const { data: pendingData, isLoading: pendingLoading } = useQuery({
    queryKey: ['creative-requests', 'pending'],
    enabled: showPending,
    queryFn: async () => {
      const results = await Promise.all(
        PENDING_STATUSES.map((s) => listCreativeRequests({ page: 1, perPage: PENDING_POPUP_LIMIT, status: s }))
      );
      const merged = results
        .flatMap((r) => r.items)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, PENDING_POPUP_LIMIT);
      const total = results.reduce((sum, r) => sum + r.totalItems, 0);
      return { items: merged, total };
    },
  });
  const pendingItems = useMemo(() => pendingData?.items ?? [], [pendingData]);
  const pendingTotal = pendingData?.total ?? 0;

  const filteredPendingItems = useMemo(() => {
    const q = pendingSearch.trim().toLowerCase();
    if (!q) return pendingItems;
    return pendingItems.filter((r) =>
      [r.title, r.program, r.createdByName, r.claimedByName].some((v) => v?.toLowerCase().includes(q))
    );
  }, [pendingItems, pendingSearch]);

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
        {showPending && (
          <button
            type="button"
            onClick={() => setPendingOpen(true)}
            className="relative flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-400 dark:hover:bg-amber-900/30 transition-colors font-medium whitespace-nowrap"
          >
            {pendingTotal > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-3.5 w-3.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-red-500" />
              </span>
            )}
            <ListChecks size={18} />
            Pending Requests
            <Badge className="bg-amber-600 text-white hover:bg-amber-600">{pendingTotal}</Badge>
          </button>
        )}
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

        {canFilterClaimed && (
          <Tabs
            value={claimedTab ? 'claimed' : 'all'}
            onValueChange={(v) => {
              setPage(1);
              setClaimedTab(v === 'claimed');
            }}
            className="pt-1"
          >
            <TabsList>
              <TabsTrigger value="all">All requests</TabsTrigger>
              <TabsTrigger value="claimed">Claimed by me</TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {canFilterMine && (
          <div className="flex items-center gap-2.5 pt-1">
            <Switch
              id="creative-only-mine"
              checked={onlyMine}
              onCheckedChange={(checked) => {
                setPage(1);
                setOnlyMine(checked);
              }}
            />
            <Label htmlFor="creative-only-mine" className="text-sm font-normal text-muted-foreground cursor-pointer">
              Show my requests only
            </Label>
          </div>
        )}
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
                <TableHead className={cn(headClass, 'w-[200px]')}>Working on it</TableHead>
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
                    className={cn(
                      'group cursor-pointer transition-colors',
                      (r.unreadMessageCount ?? 0) > 0 ? 'animate-row-attention' : 'hover:bg-muted/30',
                    )}
                    onClick={() => navigate(`/creative-requests/${r.id}`)}
                  >
                    <TableCell className="py-3 font-mono text-xs tabular-nums text-muted-foreground">
                      {r.id}
                    </TableCell>
                    <TableCell className="max-w-[360px] py-3">
                      <div className="flex items-center gap-2">
                        <p
                          dir="auto"
                          className={cn('min-w-0 truncate text-card-foreground', (r.unreadMessageCount ?? 0) > 0 ? 'font-semibold' : 'font-medium')}
                          title={r.title}
                        >
                          {r.title}
                        </p>
                        {(r.unreadMessageCount ?? 0) > 0 && <UnreadMessagesPill count={r.unreadMessageCount!} />}
                      </div>
                      {r.program && <p className="truncate text-xs text-muted-foreground">{r.program}</p>}
                    </TableCell>
                    <TableCell className="py-3 text-sm">
                      {CREATIVE_REQUEST_TYPE_LABEL[r.requestType] ?? r.requestType}
                    </TableCell>
                    <TableCell className="py-3">
                      <StatusPill tone={STATUS_TONES[r.status] ?? 'muted'} ping={r.status === CREATIVE_REQUEST_STATUS.InProgress} className={r.status === CREATIVE_REQUEST_STATUS.InProgress ? 'animate-pulse' : r.status === CREATIVE_REQUEST_STATUS.Cancelled ? 'opacity-60' : undefined}>{CREATIVE_STATUS_LABEL[r.status] ?? r.status}</StatusPill>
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

      <Dialog
        open={pendingOpen}
        onOpenChange={(open) => {
          setPendingOpen(open);
          if (!open) setPendingSearch('');
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ListChecks className="h-5 w-5 text-amber-600" />
              Pending Requests
            </DialogTitle>
            <DialogDescription>
              Requests not yet completed — submitted, in progress, or sent back for revision.
            </DialogDescription>
          </DialogHeader>

          {pendingItems.length > 8 && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Filter by title, program, or requester…"
                value={pendingSearch}
                onChange={(e) => setPendingSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          )}

          <div className="max-h-[60vh] overflow-y-auto -mx-1 px-1 space-y-2">
            {pendingLoading ? (
              <div className="py-10 text-center text-sm text-muted-foreground">Loading…</div>
            ) : pendingItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                Nothing pending — you're all caught up.
              </div>
            ) : filteredPendingItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No pending requests match &quot;{pendingSearch}&quot;.
              </div>
            ) : (
              filteredPendingItems.map((request, index) => (
                <button
                  key={request.id}
                  type="button"
                  onClick={() => {
                    setPendingOpen(false);
                    navigate(`/creative-requests/${request.id}`);
                  }}
                  className="w-full flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-left hover:bg-muted/50 transition-colors"
                >
                  <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                    {index + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-card-foreground truncate">{request.title}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {[request.program, request.createdByName, CREATIVE_REQUEST_TYPE_LABEL[request.requestType] ?? request.requestType]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="tabular-nums" title={format(new Date(request.createdAt), 'd MMM yyyy, HH:mm')}>
                        Created {format(new Date(request.createdAt), 'd MMM, HH:mm')} ·{' '}
                        {formatDistanceToNowStrict(new Date(request.createdAt), { addSuffix: true })}
                      </span>
                      {request.claimedByName && (
                        <span className="truncate font-medium text-card-foreground">
                          · Working on it: {request.claimedByName}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <StatusPill tone={STATUS_TONES[request.status] ?? 'muted'} className="px-1.5 text-[11px]">
                      {CREATIVE_STATUS_LABEL[request.status] ?? request.status}
                    </StatusPill>
                    <StatusPill tone={PRIORITY_TONES[request.priority] ?? 'muted'} className="px-1.5 text-[11px]">
                      {request.priority}
                    </StatusPill>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                </button>
              ))
            )}
          </div>

          {pendingTotal > pendingItems.length && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20 px-3 py-2.5 text-sm">
              <span className="text-amber-800 dark:text-amber-400">
                Showing the first {pendingItems.length} of {pendingTotal} pending — the rest are still there.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="flex-shrink-0 gap-1.5"
                onClick={() => {
                  setPendingOpen(false);
                  setPage(1);
                  setStatus(CREATIVE_REQUEST_STATUS.Submitted);
                }}
              >
                View full list
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
