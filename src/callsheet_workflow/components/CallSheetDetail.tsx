import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, Clock, User, FileText, Mail, Edit, Copy, Check, Minus, XCircle, AlertTriangle, Info, Users, Package, DatabaseIcon, Search, UserPlus } from 'lucide-react';
import { callSheetApi } from '../services/mockCallSheetApi';
import { useAuth } from '@/contexts/AuthContext';
import { useSignalR } from '@/contexts/SignalRContext';
import { CallSheetForm } from './CallSheetForm';
import { CallSheetEmailModal } from './CallSheetEmailModal';
import { CancelCallSheetModal } from './CancelCallSheetModal';
import { ManageEditorsDialog } from './ManageEditorsDialog';
import { UnifiedWorkflowDocument, getPrintStyles } from './UnifiedWorkflowDocument';
import type { CallSheetRequest } from '../types/callsheet';
import { formatQatarDateTime } from '../utils/timezone';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { StatusPill } from '@/components/ui/status-pill';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { formatDateTime, formatTime } from '@/studio_booking/utils/timeUtils';
import { useToast } from '@/hooks/use-toast';
import { CallSheetPageLoader } from './CallSheetPageLoader';

const EQUIPMENT_HEAD_CLASS = 'h-10 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground';

export const CallSheetDetail: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { listen, isConnected } = useSignalR();
  const { toast } = useToast();
  const [callSheet, setCallSheet] = useState<CallSheetRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showEditorsDialog, setShowEditorsDialog] = useState(false);
  const [equipmentSearch, setEquipmentSearch] = useState('');
  const printRef = useRef<HTMLDivElement>(null);

  // Check if user has TechnicalStore role
  const isTechnicalStore = user?.roles?.includes('TechnicalStore') || false;

  // Check if user has CallSheet role
  const hasCallSheetRole = user?.roles?.includes('Callsheet') || false;
  const isAdmin = user?.roles?.includes('Admin') ?? false;

  useEffect(() => {
    const loadCallSheet = async () => {
      if (!id) return;
      setLoading(true);
      try {
        const data = await callSheetApi.getCallSheetById(Number(id));
        if (data) {
          setCallSheet(data);
        }
      } catch (error) {
        console.error('Failed to load call sheet:', error);
      } finally {
        setLoading(false);
      }
    };

    loadCallSheet();
  }, [id]);

  // SignalR listeners for real-time updates
  useEffect(() => {
    if (!isConnected || !id) {
      return;
    }

    // Listen for updates to this specific call sheet
    const unsubscribeUpdatedByTechnicalStore = listen('CallSheetUpdatedByTechnicalStore', (updatedCallSheet: CallSheetRequest) => {
      // Only update if it's the call sheet we're currently viewing
      if (updatedCallSheet.id === Number(id)) {
        console.log('Current call sheet updated by Technical Store:', updatedCallSheet);
        setCallSheet(updatedCallSheet);
      }
    });

    return () => {
      unsubscribeUpdatedByTechnicalStore();
    };
  }, [isConnected, listen, id]);

  const handlePrint = () => {
    const printContent = printRef.current;
    if (!printContent) return;

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const printHTML = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <title>QMC Workflow - Unified Forms</title>
          <style>
            ${getPrintStyles()}
          </style>
        </head>
        <body>
          ${printContent.innerHTML}
        </body>
      </html>
    `;

    printWindow.document.write(printHTML);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  if (loading) {
    return <CallSheetPageLoader message="Loading call sheet..." className="text-center py-16" />;
  }

  if (!callSheet) {
    return (
      <div className="text-center py-16">
        <p className="text-muted-foreground">Call sheet not found</p>
      </div>
    );
  }

  const statusColors: Record<string, string> = {
    'Draft': 'bg-slate-100 text-slate-700',
    'Pending Approval': 'bg-yellow-100 text-yellow-700',
    'Approved': 'bg-green-100 text-green-700',
    'In Progress': 'bg-blue-100 text-blue-700',
    'Completed': 'bg-purple-100 text-purple-700',
    'Cancelled': 'bg-red-100 text-red-700'
  };

  // Handler for Technical Store update
  const handleTechnicalStoreSubmit = async (data: Partial<CallSheetRequest>) => {
    if (!id) return;

    try {
      const updateData = {
        driverName: data.transportRequest?.driverName || '',
        driverNo: data.transportRequest?.driverNo || '',
        equipment: data.equipment || []
      };

      await callSheetApi.updateTechnicalStore(Number(id), updateData);
      alert('Driver and equipment updated successfully');
      navigate('/callsheet');
    } catch (error) {
      console.error('Failed to update technical store data:', error);
      alert('Failed to update. Please try again.');
    }
  };

  // If TechnicalStore user and the call sheet is not yet completed, render the editable form
  if (isTechnicalStore && callSheet.status !== 'Completed') {
    return (
      <CallSheetForm
        initialCallSheet={callSheet || undefined}
        mode="technicalStore"
        onSubmit={handleTechnicalStoreSubmit}
      />
    );
  }

  const isCancelled = callSheet.status === 'Cancelled';
  const isStoreCompleted = callSheet.status === 'Completed';

  const creatorId =
    callSheet.createdByUser?.id ??
    (typeof callSheet.createdBy === 'number'
      ? callSheet.createdBy
      : parseInt(String(callSheet.createdBy), 10));
  const isCallSheetCreator =
    user != null &&
    !Number.isNaN(Number(creatorId)) &&
    user.id === Number(creatorId);

  const isEditor =
    user != null &&
    (!!callSheet.editorUserIds?.includes(user.id) ||
      !!callSheet.editors?.some((e) => e.id === user.id));
  const canFullEditCallSheet = isCallSheetCreator || isAdmin;
  const canEditCallSheet = canFullEditCallSheet || isEditor;
  const canManageEditors = canFullEditCallSheet;
  const canCancelCallSheet = isAdmin || isCallSheetCreator;

  return (
    <div className="max-w-6xl mx-auto">
      {isCancelled && (
        <div className="px-6 mb-4">
          <div className="bg-destructive/10 border-2 border-destructive rounded-lg p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 text-destructive mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <h2 className="text-lg font-bold text-destructive mb-1">CALL SHEET CANCELLED</h2>
                {callSheet.cancellationReason && (
                  <div className="mt-2">
                    <p className="text-sm font-semibold text-foreground mb-1">Cancellation Reason:</p>
                    <p className="text-sm text-muted-foreground">{callSheet.cancellationReason}</p>
                  </div>
                )}
                {callSheet.cancelledAt && (
                  <p className="text-xs text-muted-foreground mt-2">
                    Cancelled on: {new Date(callSheet.cancelledAt).toLocaleString()}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="px-6 mb-6">
        <div className="flex gap-4">
          {/* Back button */}
          <Button
            variant="outline"
            size="icon"
            className="shrink-0 mt-1"
            onClick={() => navigate('/callsheet')}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>

          {/* Title block + all actions */}
          <div className="flex-1 min-w-0">

            {/* Top: title/badges left, destructive/export actions right */}
            <div className="flex flex-col sm:flex-row sm:items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap mb-1">
                  <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{callSheet.title}</h1>
                  <Badge className={statusColors[callSheet.status]}>{callSheet.status}</Badge>
                  {callSheet.alreadyAnnouncedEmail ? (
                    <Badge className="bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 flex items-center gap-1.5">
                      <Check className="h-3 w-3" />
                      Email Sent
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="flex items-center gap-1.5">
                      <Minus className="h-3 w-3" />
                      Email Not Sent
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <span className="font-mono">{callSheet.id}</span>
                  <span>·</span>
                  <Badge variant="outline">{callSheet.department}</Badge>
                </div>
              </div>

              {/* Cancel + Download — top-right on desktop only; hidden on mobile (moved below) */}
              <div className="hidden sm:flex items-center gap-2 shrink-0 flex-wrap">
                {!isTechnicalStore && canCancelCallSheet && !isCancelled && (
                  <Button
                    onClick={() => setShowCancelModal(true)}
                    variant="destructive"
                    size="sm"
                    className="gap-1.5"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel Call Sheet
                  </Button>
                )}
                <Button onClick={handlePrint} size="sm" className="gap-1.5">
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </Button>
              </div>
            </div>

            {/* Bottom: secondary actions — hidden for Technical Store users */}
            {!isTechnicalStore && (
              <div className="flex flex-wrap items-center gap-2 mt-3">
                {/* Row 1 on mobile: Edit + Duplicate — Edit: creator or Admin (full), editor (crew & equipment only) */}
                {canEditCallSheet && (
                  <Button
                    onClick={() => navigate(`/callsheet/edit/${callSheet.id}`, {
                      state: canFullEditCallSheet
                        ? { editData: callSheet }
                        : { editData: callSheet, crewEquipmentOnly: true }
                    })}
                    variant="default"
                    size="sm"
                    className="gap-1.5 flex-1 sm:flex-none"
                    disabled={isCancelled}
                  >
                    <Edit className="h-3.5 w-3.5" />
                    {canFullEditCallSheet ? 'Edit' : 'Edit Crew & Equipment'}
                  </Button>
                )}
                {canManageEditors && !isCancelled && (
                  <Button
                    onClick={() => setShowEditorsDialog(true)}
                    variant="outline"
                    size="sm"
                    className="gap-1.5 flex-1 sm:flex-none"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Manage editors
                  </Button>
                )}
                <Button
                  onClick={() => navigate('/callsheet/new', {
                    state: { duplicateData: callSheet }
                  })}
                  variant="outline"
                  size="sm"
                  className="gap-1.5 flex-1 sm:flex-none"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate
                </Button>
                {/* Row 2 on mobile: Announce / Send Email full-width */}
                {hasCallSheetRole && (
                  <div className="w-full sm:w-auto flex">
                    <TooltipProvider delayDuration={0}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className={`flex w-full sm:w-auto${(!isStoreCompleted || isCancelled) ? ' cursor-not-allowed' : ''}`}>
                            <Button
                              onClick={() => setShowEmailModal(true)}
                              variant="outline"
                              size="sm"
                              className="gap-1.5 w-full sm:w-auto"
                              disabled={isCancelled || !isStoreCompleted}
                            >
                              <Mail className="h-3.5 w-3.5" />
                              Announce / Send Email
                            </Button>
                          </span>
                        </TooltipTrigger>
                        {!isStoreCompleted && !isCancelled && (
                          <TooltipContent side="bottom" className="max-w-xs text-center">
                            <div className="flex items-start gap-1.5">
                              <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                              <p>Announcement emails can only be sent once the Technical Store has confirmed the call sheet. Current status: <strong>{callSheet.status}</strong></p>
                            </div>
                          </TooltipContent>
                        )}
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                )}
              </div>
            )}

            {/* Row 3 on mobile: Cancel + Download (desktop version is top-right, above) */}
            <div className="flex sm:hidden items-center gap-2 mt-2 flex-wrap">
              {!isTechnicalStore && canCancelCallSheet && !isCancelled && (
                <Button
                  onClick={() => setShowCancelModal(true)}
                  variant="destructive"
                  size="sm"
                  className="gap-1.5 flex-1"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancel Call Sheet
                </Button>
              )}
              <Button onClick={handlePrint} size="sm" className="gap-1.5 flex-1">
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </Button>
            </div>

          </div>
        </div>
      </div>


      <div className="px-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-card rounded-lg border border-border overflow-hidden">
              <div className="flex items-center gap-2 px-6 py-4 border-b border-border bg-muted/30">
                <div className="flex items-center justify-center w-7 h-7 rounded-md bg-primary/10">
                  <FileText className="h-4 w-4 text-primary" />
                </div>
                <h2 className="text-base font-semibold text-card-foreground">Call Sheet Details</h2>
              </div>

              <div className="p-6 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Department</div>
                  <div className="text-card-foreground font-medium">{callSheet.department}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Start Date & Time</div>
                  <div className="text-card-foreground font-medium">
                    {formatDateTime(callSheet.startDateTime)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Return Date & Time</div>
                  <div className="text-card-foreground font-medium">
                    {formatDateTime(callSheet.returnDateTime)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Location</div>
                  <div className="text-card-foreground font-medium">{callSheet.location || 'N/A'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Focal Point</div>
                  <div className="text-card-foreground font-medium">{callSheet.focalPoint || 'N/A'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Contact</div>
                  <div className="text-card-foreground font-medium">{callSheet.focalPointContact || 'N/A'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Call Time</div>
                  <div className="text-card-foreground font-medium">
                    {formatTime(callSheet.startDateTime)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Wrap Time</div>
                  <div className="text-card-foreground font-medium">
                    {formatTime(callSheet.returnDateTime)}
                  </div>
                </div>
                
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Driver Needed</div>
                  <div className="text-card-foreground font-medium">{callSheet.driverNeeded ? 'Yes' : 'No'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Email Sent</div>
                  <div className="text-card-foreground font-medium">
                    {callSheet.alreadyAnnouncedEmail ? (
                      <span className="inline-flex items-center gap-1.5 text-green-700 dark:text-green-400">
                        <Check className="h-4 w-4" />
                        Yes
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <Minus className="h-4 w-4" />
                        No
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {callSheet.crewAssignments.length > 0 && (
              <div className="bg-card rounded-lg border border-border overflow-hidden">
                <div className="flex items-center gap-2 px-6 py-4 border-b border-border bg-muted/30">
                  <div className="flex items-center justify-center w-7 h-7 rounded-md bg-primary/10">
                    <Users className="h-4 w-4 text-primary" />
                  </div>
                  <h2 className="text-base font-semibold text-card-foreground">Crew Assignments</h2>
                  <Badge variant="secondary" className="ml-auto text-xs">{callSheet.crewAssignments.length}</Badge>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/20 hover:bg-muted/20">
                      <TableHead className="w-[200px] font-semibold text-card-foreground">Role</TableHead>
                      <TableHead className="font-semibold text-card-foreground">Name</TableHead>
                      <TableHead className="font-semibold text-card-foreground">Phone</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {callSheet.crewAssignments.map((crew) => (
                      <TableRow key={crew.id} className="hover:bg-muted/30 transition-colors">
                        <TableCell>
                          <Badge variant="outline" className="text-xs font-medium border-primary/30 text-primary bg-primary/5">
                            {crew.role}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium text-card-foreground">{crew.name}</TableCell>
                        <TableCell className="text-muted-foreground">{crew.phone || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {callSheet.equipment.length > 0 && (
              <div className="bg-card rounded-lg border border-border overflow-hidden">
                <div className="flex items-center gap-2 px-6 py-4 border-b border-border bg-muted/30">
                  <div className="flex items-center justify-center w-7 h-7 rounded-md bg-primary/10">
                    <Package className="h-4 w-4 text-primary" />
                  </div>
                  <h2 className="text-base font-semibold text-card-foreground">Equipment List</h2>
                  <div className="relative ml-auto w-44 sm:w-56">
                    <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={equipmentSearch}
                      onChange={(e) => setEquipmentSearch(e.target.value)}
                      placeholder="Search equipment…"
                      aria-label="Search equipment"
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <Badge variant="secondary" className="text-xs">{callSheet.equipment.length} items</Badge>
                </div>
                {(() => {
                  const q = equipmentSearch.trim().toLowerCase();
                  const rows = callSheet.equipment
                    .map((eq, i) => ({ eq, no: i + 1 }))
                    .filter(({ eq }) => !q || eq.item.toLowerCase().includes(q) || eq.category.toLowerCase().includes(q));
                  return (
                    <Table className="[&_th]:border-r [&_td]:border-r [&_th]:border-border/70 [&_td]:border-border/70 [&_th:last-child]:border-r-0 [&_td:last-child]:border-r-0">
                      <TableHeader>
                        <TableRow className="bg-muted/50 hover:bg-muted/50">
                          <TableHead className={cn(EQUIPMENT_HEAD_CLASS, 'w-[56px] text-center')}>#</TableHead>
                          <TableHead className={cn(EQUIPMENT_HEAD_CLASS, 'w-[200px]')}>Category</TableHead>
                          <TableHead className={EQUIPMENT_HEAD_CLASS}>Item</TableHead>
                          <TableHead className={cn(EQUIPMENT_HEAD_CLASS, 'w-[80px] text-center')}>Qty</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.length === 0 ? (
                          <TableRow className="hover:bg-transparent">
                            <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                              No equipment matches “{equipmentSearch.trim()}”
                            </TableCell>
                          </TableRow>
                        ) : (
                          rows.map(({ eq, no }) => (
                            <TableRow key={eq.id} className="transition-colors hover:bg-muted/30">
                              <TableCell className="py-3 text-center font-mono text-xs tabular-nums text-muted-foreground">
                                {no}
                              </TableCell>
                              <TableCell className="py-3">
                                <StatusPill tone="muted" ping={false}>
                                  {eq.category}
                                </StatusPill>
                              </TableCell>
                              <TableCell className="py-3 text-sm text-card-foreground">{eq.item}</TableCell>
                              <TableCell className="py-3 text-center text-sm font-semibold tabular-nums text-card-foreground">
                                {eq.quantity}
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  );
                })()}
              </div>
            )}

            {callSheet.driverNeeded && callSheet.transportRequest && (
              <div className="bg-card rounded-lg border border-border overflow-hidden">
                <div className="flex items-center gap-2 px-6 py-4 border-b border-border bg-muted/30">
                  <div className="flex items-center justify-center w-7 h-7 rounded-md bg-primary/10">
                    <Clock className="h-4 w-4 text-primary" />
                  </div>
                  <h2 className="text-base font-semibold text-card-foreground">Transportation</h2>
                </div>
                <div className="p-6 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Reason</div>
                    <div className="text-card-foreground font-medium">{callSheet.transportRequest.reason}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Driver</div>
                    <div className="text-card-foreground font-medium">{callSheet.transportRequest.driverName}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Driver Number</div>
                    <div className="text-card-foreground font-medium">{callSheet.transportRequest.driverNo}</div>
                  </div>
                  {/* <div>
                    <div className="text-xs text-muted-foreground mb-1">Requested By</div>
                    <div className="text-card-foreground font-medium">{callSheet.transportRequest.requestedBy}</div>
                  </div> */}
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Start Time</div>
                    <div className="text-card-foreground font-medium">
                      {new Date(callSheet.transportRequest.startDateTime).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Return Time</div>
                    <div className="text-card-foreground font-medium">
                      {new Date(callSheet.transportRequest.returnDateTime).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* {callSheet.departmentAcknowledgements.length > 0 && (
              <div className="bg-card rounded-lg border border-border p-6">
                <h2 className="text-lg font-semibold text-card-foreground mb-4">Department Acknowledgements</h2>
                <div className="space-y-3">
                  {callSheet.departmentAcknowledgements.map((ack) => (
                    <div key={ack.department} className="p-3 bg-muted rounded-lg">
                      <h3 className="font-semibold text-card-foreground mb-1">{ack.department}</h3>
                      <div className="text-sm text-muted-foreground">
                        Acknowledged: {ack.acknowledged ? '✓ Yes' : '✗ No'} |
                        Approved: {ack.approved ? '✓ Yes' : '✗ No'}
                      </div>
                      {ack.comment && (
                        <div className="text-sm text-muted-foreground mt-1 italic">
                          Comment: {ack.comment}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )} */}
          </div>

          <div className="space-y-6">
            <div className="bg-card rounded-lg border border-border overflow-hidden">
              <div className="flex items-center gap-2 px-6 py-4 border-b border-border bg-muted/30">
                <div className="flex items-center justify-center w-7 h-7 rounded-md bg-primary/10">
                  <DatabaseIcon className="h-4 w-4 text-primary" />
                </div>
                <h2 className="text-base font-semibold text-card-foreground">Metadata</h2>
              </div>
              <div className="p-6 space-y-4">
                {callSheet.createdByUser && (
                  <div className="flex items-start gap-3">
                    <div className="flex items-center justify-center w-7 h-7 rounded-full bg-muted shrink-0 mt-0.5">
                      <User className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground mb-0.5">Created by</div>
                      <div className="text-sm font-medium text-card-foreground">
                        {callSheet.createdByUser.displayName || callSheet.createdByUser.username}
                      </div>
                      {callSheet.createdByUser.email && (
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {callSheet.createdByUser.email}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <div className="flex items-center justify-center w-7 h-7 rounded-full bg-muted shrink-0 mt-0.5">
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-0.5">Created at</div>
                    <div className="text-sm text-card-foreground">
                      {new Date(callSheet.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                {callSheet.editors && callSheet.editors.length > 0 && (
                  <div className="flex items-start gap-3">
                    <div className="flex items-center justify-center w-7 h-7 rounded-full bg-muted shrink-0 mt-0.5">
                      <Users className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground mb-0.5">Editors</div>
                      <div className="text-sm text-card-foreground">
                        {callSheet.editors.map((e) => e.displayName || e.username).join(', ')}
                      </div>
                    </div>
                  </div>
                )}
                {callSheet.updatedBy && (
                  <div className="flex items-start gap-3">
                    <div className="flex items-center justify-center w-7 h-7 rounded-full bg-muted shrink-0 mt-0.5">
                      <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground mb-0.5">Last edited</div>
                      <div className="text-sm text-card-foreground">
                        {new Date(callSheet.updatedAt).toLocaleString()}
                      </div>
                      {callSheet.updatedByUser && (
                        <div className="text-xs text-muted-foreground mt-0.5">
                          by {callSheet.updatedByUser.displayName || callSheet.updatedByUser.username}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {callSheet && (
        <CallSheetEmailModal
          open={showEmailModal}
          onClose={() => setShowEmailModal(false)}
          callSheet={callSheet}
          onSuccess={(updatedCallSheet) => {
            setCallSheet(updatedCallSheet);
            setShowEmailModal(false);
          }}
        />
      )}

      {callSheet && (
        <CancelCallSheetModal
          open={showCancelModal}
          onClose={() => setShowCancelModal(false)}
          callSheet={callSheet}
          onSuccess={(updatedCallSheet) => {
            setCallSheet(updatedCallSheet);
            setShowCancelModal(false);
            toast({
              title: 'Call Sheet Cancelled',
              description: 'The call sheet has been successfully cancelled.',
            });
          }}
        />
      )}

      {callSheet && (
        <ManageEditorsDialog
          open={showEditorsDialog}
          onOpenChange={setShowEditorsDialog}
          callSheet={callSheet}
          onSaved={async () => {
            try {
              const data = await callSheetApi.getCallSheetById(callSheet.id);
              if (data) setCallSheet(data);
            } catch (error) {
              console.error('Failed to reload call sheet:', error);
            }
          }}
        />
      )}

      {callSheet && (
        <div ref={printRef} style={{ position: 'absolute', left: '-9999px', top: '-9999px' }}>
          <UnifiedWorkflowDocument callSheet={callSheet} />
        </div>
      )}
    </div>
  );
};
