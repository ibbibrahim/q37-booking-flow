import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ClipboardSignature, Plus, Search, Trash2, UserRound, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SignaturePad } from '@/components/SignaturePad';
import { useToast } from '@/contexts/ToastContext';
import { usersApi } from '@/admin/services/usersApi';
import type { UserDto } from '@/admin/types/user';
import { getApiErrorMessage } from '@/utils/apiError';
import { cn } from '@/lib/utils';
import { apiInventoryService } from '../services/apiInventoryService';
import { apiCategoriesService } from '../services/apiCategoriesService';
import { apiStoreIssueService } from '../services/apiStoreIssueService';
import type { CreateStoreIssueDto, InsufficientStockItem, StoreIssue } from '../types/storeIssue';
import { ItemInUseDetails } from './ItemInUseDetails';
import { formatDateTime, toDateTimeLocal } from './storeIssueUtils';

type ReceiverMode = 'user' | 'other';

interface Row {
  key: number;
  kind: 'inventory' | 'custom';
  categoryId: string;
  itemId: string;
  name: string;
  qty: string;
  returnRequired: boolean;
}

interface Props {
  onBack: () => void;
  onCreated: (issue: StoreIssue) => void;
}

// Same convention as the callsheet code: the datetime-local value is sent as-is, with no timezone conversion.
const toApiDateTime = (local: string) => `${local}:00.000Z`;

function defaultExpectedReturn(): string {
  const d = new Date();
  d.setHours(23, 59, 0, 0);
  return toDateTimeLocal(d);
}

let rowSeq = 0;
const newRow = (kind: Row['kind'] = 'inventory'): Row => ({
  key: ++rowSeq,
  kind,
  categoryId: '',
  itemId: '',
  name: '',
  qty: '1',
  returnRequired: true,
});

function SectionCard({ step, title, children }: { step: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card shadow-sm">
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
          {step}
        </span>
        <h2 className="text-sm font-semibold text-card-foreground">{title}</h2>
      </header>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
            value === o.value ? 'bg-card text-card-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function StoreIssueForm({ onBack, onCreated }: Props) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<ReceiverMode>('user');
  const [userSearch, setUserSearch] = useState('');
  const [debouncedUserSearch, setDebouncedUserSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<UserDto | null>(null);
  const [otherName, setOtherName] = useState('');
  const [otherDept, setOtherDept] = useState('');
  const [otherPhone, setOtherPhone] = useState('');
  const [otherEmail, setOtherEmail] = useState('');

  const [rows, setRows] = useState<Row[]>(() => [newRow()]);
  const [expectedReturn, setExpectedReturn] = useState(defaultExpectedReturn);
  const [noReturnDate, setNoReturnDate] = useState(false);
  const [purpose, setPurpose] = useState('');

  const [reviewing, setReviewing] = useState(false);
  const [signing, setSigning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [conflicts, setConflicts] = useState<InsufficientStockItem[]>([]);

  useEffect(() => {
    const h = setTimeout(() => setDebouncedUserSearch(userSearch.trim()), 300);
    return () => clearTimeout(h);
  }, [userSearch]);

  const { data: usersData, isFetching: usersLoading } = useQuery({
    queryKey: ['store-issues', 'users', debouncedUserSearch],
    queryFn: () => usersApi.getUsers({ search: debouncedUserSearch, page: 1, pageSize: 20 }),
    enabled: mode === 'user' && !selectedUser,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['inventory', 'categories', 'active'],
    queryFn: () => apiCategoriesService.getAll(false),
  });
  const { data: inventoryItems = [] } = useQuery({
    queryKey: ['inventory', 'items', 'active'],
    queryFn: () => apiInventoryService.getAll('active'),
  });

  const hasInventoryRows = rows.some((r) => r.kind === 'inventory');
  const needsReturn = rows.some((r) => r.kind === 'inventory' || r.returnRequired);
  const returnDate = expectedReturn ? new Date(expectedReturn) : null;
  const returnInFuture = !!returnDate && returnDate.getTime() > Date.now();
  // With no return date, stock is checked up to the end of today (same fallback the backend uses).
  const availabilityEnd = noReturnDate ? defaultExpectedReturn() : expectedReturn;

  const { data: availability, isError: availabilityError } = useQuery({
    queryKey: ['store-issues', 'availability', availabilityEnd],
    queryFn: () => apiStoreIssueService.getAvailability(toApiDateTime(toDateTimeLocal(new Date())), toApiDateTime(availabilityEnd)),
    enabled: hasInventoryRows && (noReturnDate || returnInFuture),
    refetchOnWindowFocus: true,
  });
  const availabilityById = useMemo(
    () => new Map((availability ?? []).map((a) => [a.inventoryItemId, a])),
    [availability]
  );

  const qtyOf = (r: Row) => Math.floor(Number(r.qty)) || 0;

  // Requested quantity per inventory item, aggregated across rows.
  const requestedById = useMemo(() => {
    const m = new Map<number, number>();
    rows.forEach((r) => {
      if (r.kind === 'inventory' && r.itemId) {
        m.set(Number(r.itemId), (m.get(Number(r.itemId)) ?? 0) + (Math.floor(Number(r.qty)) || 0));
      }
    });
    return m;
  }, [rows]);

  const shortages = useMemo<InsufficientStockItem[]>(() => {
    const out: InsufficientStockItem[] = [];
    requestedById.forEach((requested, id) => {
      const a = availabilityById.get(id);
      if (a && requested > a.availableQty) {
        out.push({
          inventoryItemId: id,
          itemName: a.itemName,
          requested,
          available: a.availableQty,
          overlappingCallsheets: a.overlappingCallsheets ?? [],
          outstandingIssues: a.outstandingIssues ?? [],
        });
      }
    });
    return out;
  }, [requestedById, availabilityById]);
  const shortageIds = new Set(shortages.map((s) => s.inventoryItemId));

  const updateRow = (key: number, patch: Partial<Row>) => {
    setConflicts([]);
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const removeRow = (key: number) => setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));

  const receiverName = mode === 'user' ? (selectedUser?.displayName || selectedUser?.username || '') : otherName.trim();
  const receiverValid = mode === 'user' ? !!selectedUser : otherName.trim().length > 0;
  const rowsValid = rows.every((r) => qtyOf(r) >= 1 && (r.kind === 'inventory' ? !!r.itemId : r.name.trim().length > 0));
  const returnValid = !needsReturn || noReturnDate || returnInFuture;
  const availabilityReady = !hasInventoryRows || (!!availability && !availabilityError);
  const canReview = receiverValid && rowsValid && returnValid && availabilityReady && shortages.length === 0;
  const itemCount = rows.reduce((sum, r) => sum + qtyOf(r), 0);

  const rowName = (r: Row) =>
    r.kind === 'inventory'
      ? inventoryItems.find((i) => String(i.id) === r.itemId)?.itemName ?? '—'
      : r.name.trim();

  const submit = async (blob: Blob, method: string) => {
    const payload: CreateStoreIssueDto = {
      ...(mode === 'user'
        ? { receiverUserId: selectedUser!.id }
        : {
            receiverName: otherName.trim(),
            receiverDepartment: otherDept.trim() || undefined,
            receiverPhone: otherPhone.trim() || undefined,
            receiverEmail: otherEmail.trim() || undefined,
          }),
      purpose: purpose.trim() || undefined,
      expectedReturnAt: needsReturn && !noReturnDate ? toApiDateTime(expectedReturn) : undefined,
      items: rows.map((r) =>
        r.kind === 'inventory'
          ? { inventoryItemId: Number(r.itemId), quantity: qtyOf(r), returnRequired: true }
          : { itemName: r.name.trim(), quantity: qtyOf(r), returnRequired: r.returnRequired }
      ),
    };

    setSubmitting(true);
    try {
      const issue = await apiStoreIssueService.createIssue(payload, blob, method, crypto.randomUUID());
      showToast(`Sign-out ${issue.issueNo} created`, 'success');
      await queryClient.invalidateQueries({ queryKey: ['store-issues'] });
      onCreated(issue);
    } catch (error) {
      const err = error as { response?: { status?: number; data?: { items?: InsufficientStockItem[] } } };
      setSigning(false);
      if (err.response?.status === 409 && err.response.data?.items) {
        setConflicts(err.response.data.items);
        setReviewing(false);
        showToast(getApiErrorMessage(error, 'Not enough stock available'), 'error');
        void queryClient.invalidateQueries({ queryKey: ['store-issues', 'availability'] });
      } else {
        showToast(getApiErrorMessage(error, 'Failed to create sign-out'), 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const backLink = (
    <button
      type="button"
      onClick={reviewing ? () => setReviewing(false) : onBack}
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" />
      {reviewing ? 'Back to edit' : 'Back to sign-outs'}
    </button>
  );

  if (reviewing) {
    return (
      <div className="space-y-4">
        {backLink}
        <SectionCard step={1} title="Review hand-over">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Receiver</p>
              <p className="mt-1 text-sm font-medium text-card-foreground">{receiverName}</p>
              {mode === 'other' && (
                <p className="text-xs text-muted-foreground">
                  {[otherDept, otherPhone, otherEmail].filter((v) => v.trim()).join(' · ')}
                </p>
              )}
              {mode === 'user' && selectedUser?.email && (
                <p className="text-xs text-muted-foreground">{selectedUser.email}</p>
              )}
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Expected return</p>
              <p className="mt-1 text-sm font-medium text-card-foreground">
                {!needsReturn
                  ? 'No return needed'
                  : noReturnDate
                    ? 'No return date'
                    : formatDateTime(new Date(expectedReturn).toISOString())}
              </p>
              {purpose.trim() && <p className="text-xs text-muted-foreground">{purpose.trim()}</p>}
            </div>
          </div>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {rows.map((r) => (
              <li key={r.key} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 truncate font-medium text-card-foreground">{rowName(r)}</span>
                <span className="flex shrink-0 items-center gap-3 text-muted-foreground">
                  <span className="text-xs">
                    {r.kind === 'inventory' || r.returnRequired ? 'Return needed' : 'Given only'}
                  </span>
                  <span className="tabular-nums">×{qtyOf(r)}</span>
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
        <div className="flex justify-end">
          <Button onClick={() => setSigning(true)} disabled={submitting}>
            <ClipboardSignature className="mr-2 h-4 w-4" />
            Sign
          </Button>
        </div>
        <SignaturePad
          open={signing}
          defaultName={receiverName}
          labels={{
            title: 'Receiver signature',
            hint: 'Sign to confirm you have received the items listed.',
            confirm: 'Confirm Signature',
            confirming: 'Saving...',
          }}
          onCancel={() => setSigning(false)}
          onConfirm={(blob, method) => void submit(blob, method)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-20">
      {backLink}

      <SectionCard step={1} title="Receiver">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'user', label: 'System user' },
            { value: 'other', label: 'Other person' },
          ]}
        />
        {mode === 'user' ? (
          selectedUser ? (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
              <div className="flex min-w-0 items-center gap-3">
                <UserRound className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-card-foreground">
                    {selectedUser.displayName || selectedUser.username}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{selectedUser.email ?? 'No email on file'}</p>
                </div>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedUser(null)}>
                <X className="mr-1 h-4 w-4" />
                Change
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search users by name or username..."
                  className="pl-10"
                />
              </div>
              <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {usersLoading && <li className="px-3 py-2 text-sm text-muted-foreground">Searching...</li>}
                {!usersLoading && (usersData?.items.length ?? 0) === 0 && (
                  <li className="px-3 py-2 text-sm text-muted-foreground">No users found</li>
                )}
                {usersData?.items.map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedUser(u)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-start text-sm hover:bg-muted/50"
                    >
                      <span className="truncate font-medium text-card-foreground">{u.displayName || u.username}</span>
                      <span className="truncate text-xs text-muted-foreground">{u.email ?? u.username}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="si-name">Name *</Label>
                <Input id="si-name" value={otherName} onChange={(e) => setOtherName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="si-dept">Department</Label>
                <Input id="si-dept" value={otherDept} onChange={(e) => setOtherDept(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="si-phone">Phone</Label>
                <Input id="si-phone" value={otherPhone} onChange={(e) => setOtherPhone(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="si-email">Email</Label>
                <Input id="si-email" type="email" value={otherEmail} onChange={(e) => setOtherEmail(e.target.value)} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              An email address is needed to send return reminders.
            </p>
          </div>
        )}
      </SectionCard>

      <SectionCard step={2} title="Items">
        <div className="space-y-3">
          {rows.map((r) => {
            const id = Number(r.itemId);
            const avail = r.kind === 'inventory' && r.itemId ? availabilityById.get(id) : undefined;
            const hasError = r.kind === 'inventory' && shortageIds.has(id);
            const catItems = inventoryItems.filter((i) => String(i.categoryId) === r.categoryId);
            return (
              <div
                key={r.key}
                className={cn(
                  'rounded-lg border p-3',
                  hasError ? 'border-destructive/50 bg-destructive/5' : 'border-border'
                )}
              >
                <div className="flex flex-wrap items-end gap-3">
                  <div className="w-full sm:w-auto">
                    <Segmented
                      value={r.kind}
                      onChange={(kind) => updateRow(r.key, { kind })}
                      options={[
                        { value: 'inventory', label: 'From inventory' },
                        { value: 'custom', label: 'Custom item' },
                      ]}
                    />
                  </div>
                  {r.kind === 'inventory' ? (
                    <>
                      <div className="min-w-[160px] flex-1 space-y-1.5">
                        <Label>Category</Label>
                        <Select
                          value={r.categoryId}
                          onValueChange={(v) => updateRow(r.key, { categoryId: v, itemId: '' })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                          <SelectContent>
                            {categories.map((c) => (
                              <SelectItem key={c.id} value={String(c.id)}>
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="min-w-[200px] flex-[2] space-y-1.5">
                        <Label>Item</Label>
                        <Select
                          value={r.itemId}
                          onValueChange={(v) => updateRow(r.key, { itemId: v })}
                          disabled={!r.categoryId}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select item" />
                          </SelectTrigger>
                          <SelectContent>
                            {catItems.map((i) => (
                              <SelectItem key={i.id} value={String(i.id)}>
                                {i.itemName}
                                {i.model ? ` · ${i.model}` : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </>
                  ) : (
                    <div className="min-w-[240px] flex-[3] space-y-1.5">
                      <Label>Item name *</Label>
                      <Input value={r.name} onChange={(e) => updateRow(r.key, { name: e.target.value })} />
                    </div>
                  )}
                  <div className="w-24 space-y-1.5">
                    <Label>Qty</Label>
                    <Input
                      type="number"
                      min={1}
                      value={r.qty}
                      onChange={(e) => updateRow(r.key, { qty: e.target.value })}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeRow(r.key)}
                    disabled={rows.length === 1}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>

                {r.kind === 'custom' && (
                  <div className="mt-3 flex items-center gap-2">
                    <Checkbox
                      id={`ret-${r.key}`}
                      checked={r.returnRequired}
                      onCheckedChange={(v) => updateRow(r.key, { returnRequired: v === true })}
                    />
                    <Label htmlFor={`ret-${r.key}`} className="text-sm font-normal">Return needed</Label>
                  </div>
                )}
                {r.kind === 'inventory' && r.itemId && (
                  <p className={cn('mt-2 text-xs', hasError ? 'font-medium text-destructive' : 'text-muted-foreground')}>
                    {avail ? `${avail.availableQty} available` : availabilityError ? 'Availability unavailable' : 'Checking availability...'}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <Button type="button" variant="outline" size="sm" onClick={() => setRows((p) => [...p, newRow()])}>
          <Plus className="mr-1.5 h-4 w-4" />
          Add item
        </Button>

        {[...shortages, ...conflicts.filter((c) => !shortageIds.has(c.inventoryItemId))].map((s) => (
          <ItemInUseDetails key={s.inventoryItemId} item={s} />
        ))}
      </SectionCard>

      <SectionCard step={3} title="Return & purpose">
        {needsReturn && (
          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="si-return">Expected return</Label>
            <Input
              id="si-return"
              type="datetime-local"
              value={noReturnDate ? '' : expectedReturn}
              disabled={noReturnDate}
              onChange={(e) => {
                setConflicts([]);
                setExpectedReturn(e.target.value);
              }}
            />
            {!noReturnDate && !returnInFuture && (
              <p className="text-xs text-destructive">Expected return must be in the future.</p>
            )}
            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="si-no-return-date"
                checked={noReturnDate}
                onCheckedChange={(v) => {
                  setConflicts([]);
                  setNoReturnDate(v === true);
                }}
              />
              <Label htmlFor="si-no-return-date" className="text-sm font-normal">No return date</Label>
            </div>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="si-purpose">Purpose / notes</Label>
          <Textarea id="si-purpose" rows={3} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
        </div>
      </SectionCard>

      <div className="sticky bottom-0 -mx-1 flex items-center justify-between gap-3 rounded-xl border border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-card-foreground tabular-nums">{itemCount}</span>{' '}
          {itemCount === 1 ? 'item' : 'items'} to sign out
        </p>
        <Button onClick={() => setReviewing(true)} disabled={!canReview}>
          <ClipboardSignature className="mr-2 h-4 w-4" />
          Review &amp; Sign
        </Button>
      </div>
    </div>
  );
}
