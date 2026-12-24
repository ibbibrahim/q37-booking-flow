import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Building2, Calendar, Check, Clock, Copy, FileText, Flag, FolderOpen, Image as ImageIcon, Info, Link2, LibraryBig, Pencil, RotateCcw, Trash2, Undo2, User, UserCheck, XCircle } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { addMonths, format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '../../contexts/AuthContext';
import { useNotifications } from '../../contexts/NotificationContext';
import { useSignalR } from '../../contexts/SignalRContext';
import { useToast } from '../../contexts/ToastContext';
import { formatFileSize } from '@/lib/formatFileSize';
import {
  approveCreativeRequest,
  cancelCreativeRequest,
  claimCreativeRequest,
  completeCreativeRequest,
  deleteCreativeImageLibraryName,
  generateCreativeImageLibraryName,
  getCreativeRequest,
  getCreativeRequestTransitions,
  listCreativeScreens,
  releaseCreativeRequest,
  reopenCreativeRequest,
  unapproveCreativeRequest,
  updateCreativeDeliverable,
} from '../services/creativeApi';
import { useCreativeRequestChanged } from '../hooks/useCreativeRequestChanged';
import { CreativeCommentThread } from './CreativeCommentThread';
import { CreativeReasonPromptModal } from './CreativeReasonPromptModal';
import { ScreenThumb } from './CreativeScreenPicker';
import { CreativeRequestLoadError } from './CreativeRequestLoadError';
import { CREATIVE_STATUS_LABEL } from '../utils/creativeList';
import { getRequestLoadErrorMessage, shouldRetryRequestLoad } from '../utils/requestLoad';
import { isSafeFileUrl, isSafeHttpUrl, isUncPath, toSharedNetworkPath } from '../utils/safeUrl';
import { toVizrtTitle } from '../utils/vizrtTitle';
import {
  CREATIVE_REQUEST_STATUS,
  CREATIVE_REQUEST_TYPE,
  CREATIVE_REQUEST_TYPE_LABEL,
  GRAPHICS_TEAM_REQUEST_TYPES,
  IMAGE_LIBRARY_REQUEST_TYPES,
  IMAGE_VALIDITY_LABEL,
  IMAGE_VALIDITY_MONTHS,
  type ImageValidity,
  canFulfill,
  creativePermissionsFor,
  type CreativeRequest,
  type CreativeScreen,
  type FillerData,
  type LowerThirdData,
  type NewsHeadlineData,
  type ProgramVideoWallData,
  type SocialMediaHeadlineData,
  type SpecialRequestData,
  type UploadedFileRef,
  type VideoWallPresentationData,
  scheduleLabelsFor,
} from '../types/creative';
import { cn } from '@/lib/utils';

const statusColors: Record<string, string> = {
  Submitted: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
  InProgress: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',
  Completed: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',
  NeedsRevision: 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400',
  Approved: 'bg-teal-100 dark:bg-teal-900/30 text-teal-700 dark:text-teal-400',
  Cancelled: 'bg-muted text-muted-foreground',
};

const statusDotColors: Record<string, string> = {
  Submitted: 'bg-blue-500',
  InProgress: 'bg-amber-500',
  Completed: 'bg-emerald-500',
  NeedsRevision: 'bg-orange-500',
  Approved: 'bg-teal-500',
  Cancelled: 'bg-muted-foreground',
};

const priorityColors: Record<string, string> = {
  Normal: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
  Urgent: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
};

// Requires a share-folder path response, per the doc ("Response should be path on share
// folder"), rather than a drive link or an Image Library upload.
const RESPONSE_PATH_TYPES: string[] = [
  CREATIVE_REQUEST_TYPE.Filler,
  CREATIVE_REQUEST_TYPE.LowerThird,
  CREATIVE_REQUEST_TYPE.SpecialRequest,
];

// The backend rejects Complete/Approve/Unapprove with a specific, actionable reason (e.g.
// "Only a submitted or needs-revision request can be marked complete.") — surface that
// instead of a generic message so the user knows what actually went wrong.
function getApiErrorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const message = (err.response?.data as { message?: string } | undefined)?.message;
    if (message) return message;
    // A role check that fails sends an empty 403/401 with no message body — say so explicitly
    // instead of silently falling back to a generic, uninformative error.
    if (err.response?.status === 403) return "You don't have permission to do this.";
    if (err.response?.status === 401) return 'Your session has expired. Please sign in again.';
  }
  return fallback;
}

const VIZRT_IMAGE_LIBRARY_URL: string =
  import.meta.env.VITE_VIZRT_IMAGE_LIBRARY_URL ?? 'http://172.20.120.26:19390/imagelibrary/index.html#/';

// Opens the Vizrt Image Library (office network only) in a side window docked to the right half
// of the screen, so it sits beside the app. The named window is reused on repeat clicks. It can't
// be embedded in the page: it's served over HTTP and this app is HTTPS (mixed content).
function openVizrtImageLibrary() {
  const width = Math.round(window.screen.availWidth / 2);
  const height = window.screen.availHeight;
  const left = window.screen.availWidth - width;
  const win = window.open(
    VIZRT_IMAGE_LIBRARY_URL,
    'vizrt-image-library',
    `popup,width=${width},height=${height},left=${left},top=0`,
  );
  win?.focus();
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function CreativeRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const requestId = Number(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { markEntityRead } = useNotifications();
  const { listen } = useSignalR();
  const { showToast } = useToast();
  const perms = creativePermissionsFor(user?.roles ?? []);

  const [claiming, setClaiming] = useState(false);
  const [driveLink, setDriveLink] = useState('');
  const [responsePath, setResponsePath] = useState('');
  const [imageLibraryConfirmed, setImageLibraryConfirmed] = useState(false);
  const [imageFreeText, setImageFreeText] = useState('');
  const [generatingName, setGeneratingName] = useState(false);
  const [completeComment, setCompleteComment] = useState('');
  const [completing, setCompleting] = useState(false);
  const [approvalNote, setApprovalNote] = useState('');
  const [submittingApproval, setSubmittingApproval] = useState<null | 'approve' | 'unapprove'>(null);
  const [confirmAction, setConfirmAction] = useState<null | 'approve' | 'unapprove'>(null);
  // Requester / claimer lifecycle actions (cancel, release, reopen, delivery fix, name removal).
  const [reasonAction, setReasonAction] = useState<null | 'cancel' | 'reopen'>(null);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [nameToRemove, setNameToRemove] = useState<{ id: number; code: string } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const queryKey = ['creative-request', requestId];
  const { data: request, isLoading, error: loadError } = useQuery({
    queryKey,
    queryFn: () => getCreativeRequest(requestId),
    enabled: Number.isFinite(requestId),
    retry: shouldRetryRequestLoad,
  });

  const { data: transitions = [] } = useQuery({
    queryKey: ['creative-request-transitions', requestId],
    queryFn: () => getCreativeRequestTransitions(requestId),
    enabled: Number.isFinite(requestId),
  });

  const { data: screens = [] } = useQuery({ queryKey: ['creative-screens'], queryFn: listCreativeScreens });

  useCreativeRequestChanged((updated) => {
    if (updated.id === requestId) {
      queryClient.setQueryData(queryKey, updated);
      queryClient.invalidateQueries({ queryKey: ['creative-request-transitions', requestId] });
    }
  });

  // Opening the request counts as reading its thread: clear this user's unread message
  // notifications (list badge + bell), on mount and whenever a new message lands while open.
  const markThreadRead = useCallback(async () => {
    await markEntityRead('CreativeRequest', requestId);
    queryClient.invalidateQueries({ queryKey: ['creative-requests'] });
    queryClient.invalidateQueries({ queryKey: ['creative', 'board'] });
  }, [markEntityRead, queryClient, requestId]);
  const markThreadReadRef = useRef(markThreadRead);
  markThreadReadRef.current = markThreadRead;

  useEffect(() => {
    if (!Number.isFinite(requestId)) return;
    markThreadReadRef.current();
  }, [requestId]);

  useEffect(() => {
    const unsubscribe = listen('NotificationCreated', (data: { entityType?: string; type?: string; entityId?: number }) => {
      if (
        data?.entityType === 'CreativeRequest' &&
        data?.type === 'CreativeCommentCreated' &&
        data?.entityId === requestId
      ) {
        markThreadReadRef.current();
      }
    });
    return unsubscribe;
  }, [listen, requestId]);

  const typeData = useMemo(() => {
    if (!request?.typeSpecificData) return null;
    try {
      return JSON.parse(request.typeSpecificData);
    } catch {
      return null;
    }
  }, [request?.typeSpecificData]);

  // Pre-fill the drive link / response path if this request already has one (e.g. Graphics
  // Team is resubmitting after Social Media unapproved it) — seeds once per request load
  // without clobbering further edits.
  useEffect(() => {
    if (typeData?.driveLink && !driveLink) setDriveLink(typeData.driveLink);
    if (typeData?.responsePath && !responsePath) setResponsePath(typeData.responsePath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeData]);

  if (!Number.isFinite(requestId)) {
    return <CreativeRequestLoadError message="Request not found" />;
  }
  if (loadError && !request) {
    return <CreativeRequestLoadError message={getRequestLoadErrorMessage(loadError)} />;
  }
  if (isLoading || !request) {
    return (
      <div className="flex justify-center py-16">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-solid border-primary border-r-transparent" />
      </div>
    );
  }

  const canFulfillThis = canFulfill(user?.roles ?? [], request.requestType);
  const isSocialMediaHeadline = request.requestType === CREATIVE_REQUEST_TYPE.SocialMediaHeadline;
  const needsResponsePath = RESPONSE_PATH_TYPES.includes(request.requestType);
  const isImageLibraryType = IMAGE_LIBRARY_REQUEST_TYPES.includes(request.requestType);
  // Old requests have no imageValidity — they count as 1 month.
  const imageValidity: ImageValidity =
    typeData?.imageValidity && typeData.imageValidity in IMAGE_VALIDITY_MONTHS
      ? typeData.imageValidity
      : 'OneMonth';
  const imageValidityMonths = IMAGE_VALIDITY_MONTHS[imageValidity];
  const isOpenForWork =
    request.status === CREATIVE_REQUEST_STATUS.Submitted ||
    request.status === CREATIVE_REQUEST_STATUS.InProgress ||
    request.status === CREATIVE_REQUEST_STATUS.NeedsRevision;
  const isClaimedByMe = request.claimedBy != null && request.claimedBy === user?.id;
  const isClaimedByOther = request.claimedBy != null && !isClaimedByMe;
  const canClaim = canFulfillThis && isOpenForWork && request.claimedBy == null;
  const canMarkComplete = canFulfillThis && isOpenForWork && isClaimedByMe;
  const canApproveOrUnapprove =
    perms.canApproveSocialMedia && isSocialMediaHeadline && request.status === CREATIVE_REQUEST_STATUS.Completed;
  const isRequester = request.createdBy === user?.id || perms.isAdmin;
  const canEditOrCancel = isRequester && isOpenForWork;
  const canManageOwnWork = (isClaimedByMe || (perms.isAdmin && request.claimedBy != null)) && canFulfillThis;
  const isCompleted = request.status === CREATIVE_REQUEST_STATUS.Completed;
  // The Image Library types have no drive link / share path to fix, only the reopen action.
  const hasEditableDeliverable = isSocialMediaHeadline || needsResponsePath;
  const deliverableValue = (isSocialMediaHeadline ? driveLink : responsePath).trim();
  const savedDeliverableValue = ((isSocialMediaHeadline ? typeData?.driveLink : typeData?.responsePath) ?? '') as string;
  const cancelTransition = request.status === CREATIVE_REQUEST_STATUS.Cancelled
    ? [...transitions]
        .filter((t) => t.toStatus === CREATIVE_REQUEST_STATUS.Cancelled)
        .sort((a, b) => new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime())[0]
    : undefined;

  // Which department originated it, and which Creative sub-team it's routed to — both
  // derivable from the request type without any extra data.
  const departmentLabel = isSocialMediaHeadline ? 'Social Media' : 'News & Programs';
  const teamShortLabel = GRAPHICS_TEAM_REQUEST_TYPES.includes(request.requestType) ? 'Graphics' : 'Motion Graphics';

  // The single thing the requester is actually waiting on — surfaced in a prominent callout
  // at the top of the page instead of buried as one more line in the spec list below.
  const deliverable = isSocialMediaHeadline
    ? typeData?.driveLink
      ? isSafeHttpUrl(typeData.driveLink as string)
        ? { label: 'Drive Link', value: typeData.driveLink as string, icon: Link2, isLink: true,
            tooltip: 'Where the finished graphics were uploaded for Social Media to review.' }
        : { label: 'Shared Folder Path', value: typeData.driveLink as string, icon: FolderOpen, isLink: false,
            tooltip: 'Where the finished graphics were saved on the shared folder. Copy and paste into File Explorer.' }
      : null
    : needsResponsePath
      ? typeData?.responsePath
        ? { label: 'Response Path (Share Folder)', value: typeData.responsePath as string, icon: FolderOpen, isLink: false,
            tooltip: 'Where the finished files were saved on the shared folder.' }
        : null
      : null;

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    showToast('Copied to clipboard', 'success');
  }

  async function handleClaim() {
    setClaiming(true);
    try {
      applyUpdated(await claimCreativeRequest(requestId));
      showToast('Claimed — you can now work on this request', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Could not claim this request'), 'error');
    } finally {
      setClaiming(false);
    }
  }

  async function handleGenerateImageName() {
    if (!imageFreeText.trim()) {
      showToast('Add a short free-text differentiator for this image', 'error');
      return;
    }
    setGeneratingName(true);
    try {
      applyUpdated(await generateCreativeImageLibraryName(requestId, imageFreeText.trim()));
      showToast('Image Library name generated', 'success');
      setImageFreeText('');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Could not generate an Image Library name'), 'error');
    } finally {
      setGeneratingName(false);
    }
  }

  async function handleCompleteSubmit() {
    if (!request) return;
    const deliveryLink = toSharedNetworkPath(driveLink);
    if (isSocialMediaHeadline && !deliveryLink) {
      showToast('A drive link is required to mark this request complete', 'error');
      return;
    }
    if (isSocialMediaHeadline && !isSafeHttpUrl(deliveryLink) && !isUncPath(deliveryLink)) {
      showToast('Enter a OneDrive link or a shared-folder path', 'error');
      return;
    }
    if (needsResponsePath && !responsePath.trim()) {
      showToast('A share-folder path is required to mark this request complete', 'error');
      return;
    }
    if (isImageLibraryType && request.imageLibraryNames.length === 0) {
      showToast('Generate at least one Image Library name before marking this request complete', 'error');
      return;
    }
    if (isImageLibraryType && !imageLibraryConfirmed) {
      showToast('Confirm the image(s) have been uploaded to Vizrt before marking this request complete', 'error');
      return;
    }

    if (isSocialMediaHeadline) setDriveLink(deliveryLink);
    setCompleting(true);
    try {
      applyUpdated(
        await completeCreativeRequest(requestId, {
          driveLink: isSocialMediaHeadline ? deliveryLink : undefined,
          responsePath: needsResponsePath ? responsePath.trim() : undefined,
          imageLibraryConfirmed: isImageLibraryType ? imageLibraryConfirmed : undefined,
          comment: completeComment.trim() || undefined,
        }),
      );
      showToast('Marked as completed', 'success');
      setCompleteComment('');
      setImageLibraryConfirmed(false);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Could not mark this request complete'), 'error');
    } finally {
      setCompleting(false);
    }
  }

  // Both actions are a one-way handoff signal to another department, so the buttons only
  // open a confirmation dialog — the actual API call happens from there (see handleApprove /
  // handleUnapprove below).
  function requestApprove() {
    setConfirmAction('approve');
  }

  function requestUnapprove() {
    if (!approvalNote.trim()) {
      showToast('Add a note explaining what needs to change', 'error');
      return;
    }
    setConfirmAction('unapprove');
  }

  async function handleApprove() {
    setSubmittingApproval('approve');
    try {
      applyUpdated(await approveCreativeRequest(requestId, approvalNote.trim() || undefined));
      showToast('Approved', 'success');
      setApprovalNote('');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Could not approve this request'), 'error');
    } finally {
      setSubmittingApproval(null);
      setConfirmAction(null);
    }
  }

  async function handleUnapprove() {
    setSubmittingApproval('unapprove');
    try {
      applyUpdated(await unapproveCreativeRequest(requestId, approvalNote.trim()));
      showToast('Sent back for revision', 'success');
      setApprovalNote('');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Could not send this back for revision'), 'error');
    } finally {
      setSubmittingApproval(null);
      setConfirmAction(null);
    }
  }

  // Writes an action's returned request into the cache and refreshes its transitions — shared by
  // runAction and the claim/name/complete/approve handlers so the page updates without waiting
  // on SignalR.
  function applyUpdated(updated: CreativeRequest) {
    queryClient.setQueryData(queryKey, updated);
    queryClient.invalidateQueries({ queryKey });
    queryClient.invalidateQueries({ queryKey: ['creative-request-transitions', requestId] });
  }

  // Runs one lifecycle action, then refreshes the request and its transitions. Returns whether it
  // succeeded so callers can close their dialog only on success.
  async function runAction(
    action: () => Promise<CreativeRequest>,
    successMessage: string,
    errorFallback: string,
  ): Promise<boolean> {
    setActionBusy(true);
    try {
      applyUpdated(await action());
      showToast(successMessage, 'success');
      return true;
    } catch (err) {
      showToast(getApiErrorMessage(err, errorFallback), 'error');
      return false;
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReasonConfirm(reason: string) {
    if (reasonAction === 'cancel') {
      const ok = await runAction(
        () => cancelCreativeRequest(requestId, reason),
        'Request cancelled',
        'Could not cancel this request',
      );
      if (ok) setReasonAction(null);
    } else if (reasonAction === 'reopen') {
      const ok = await runAction(
        () => reopenCreativeRequest(requestId, reason),
        'Request reopened',
        'Could not reopen this request',
      );
      if (ok) setReasonAction(null);
    }
  }

  async function handleRelease() {
    const ok = await runAction(() => releaseCreativeRequest(requestId), 'Claim released', 'Could not release this request');
    if (ok) setConfirmRelease(false);
  }

  async function handleRemoveName() {
    if (!nameToRemove) return;
    const ok = await runAction(
      () => deleteCreativeImageLibraryName(requestId, nameToRemove.id),
      'Image name removed',
      'Could not remove this image name',
    );
    if (ok) setNameToRemove(null);
  }

  async function handleSaveDeliverable() {
    // The drive link may be a URL or a shared-folder path (drive letters are converted to the network
    // path); the response path is plain text.
    const link = isSocialMediaHeadline ? toSharedNetworkPath(deliverableValue) : '';
    if (isSocialMediaHeadline && !isSafeHttpUrl(link) && !isUncPath(link)) {
      showToast('Enter a OneDrive link or a shared-folder path', 'error');
      return;
    }
    if (isSocialMediaHeadline) setDriveLink(link);
    await runAction(
      () => updateCreativeDeliverable(requestId, isSocialMediaHeadline ? { driveLink: link } : { responsePath: deliverableValue }),
      'Delivery updated',
      'Could not update the delivery',
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <Button variant="outline" size="icon" onClick={() => navigate('/creative-requests')}>
        <ArrowLeft size={20} />
      </Button>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 space-y-6">
          {request.status === CREATIVE_REQUEST_STATUS.Cancelled && (
            <Card className="border-destructive/30">
              <CardContent className="flex items-start gap-3 pt-6">
                <XCircle className="h-5 w-5 shrink-0 text-destructive" />
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-card-foreground">This request was cancelled</p>
                  {cancelTransition && (
                    <p className="text-sm text-muted-foreground">
                      by {cancelTransition.changedByName || 'Unknown'} · {formatRelativeTime(cancelTransition.changedAt)}
                    </p>
                  )}
                  {cancelTransition?.comment && (
                    <p dir="auto" className="whitespace-pre-wrap text-sm text-card-foreground break-words">{cancelTransition.comment}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {deliverable && (
            <DeliveryCallout
              icon={deliverable.icon}
              label={deliverable.label}
              tooltip={deliverable.tooltip}
              value={deliverable.value}
              isLink={deliverable.isLink}
              onCopy={() => copyToClipboard(deliverable.value)}
            />
          )}

          <Card className="overflow-hidden">
            <div className={`h-1 w-full ${statusDotColors[request.status] ?? 'bg-border'}`} />
            <CardContent className="pt-6 space-y-5">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className={`${statusColors[request.status] ?? ''} gap-1.5 font-medium${request.status === CREATIVE_REQUEST_STATUS.InProgress ? ' animate-pulse' : ''}`}>
                  <span className="relative flex h-1.5 w-1.5" aria-hidden>
                    {request.status === CREATIVE_REQUEST_STATUS.InProgress && (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 bg-amber-500" />
                    )}
                    <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${statusDotColors[request.status] ?? 'bg-current'}`} />
                  </span>
                  {CREATIVE_STATUS_LABEL[request.status] ?? request.status}
                </Badge>
                <Badge className={`${priorityColors[request.priority] ?? ''} gap-1.5 font-medium`}>
                  <Flag className="h-3 w-3" />
                  {request.priority} priority
                </Badge>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {CREATIVE_REQUEST_TYPE_LABEL[request.requestType] ?? request.requestType}
                </p>
                <h1 dir="auto" className="text-xl sm:text-2xl font-bold text-card-foreground mt-1 [overflow-wrap:anywhere]">{request.title}</h1>
                <p className="text-sm text-muted-foreground mt-1.5">
                  Created {formatRelativeTime(request.createdAt)} by {request.createdByName || 'Unknown'}
                  <span className="mx-1.5 text-muted-foreground/50">·</span>
                  Routed to {teamShortLabel}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <StatTile icon={Calendar} label={scheduleLabelsFor(request.requestType, typeData?.requestKind).date} value={format(new Date(request.airDate), 'yyyy-MM-dd')} />
                <StatTile icon={Clock} label={scheduleLabelsFor(request.requestType, typeData?.requestKind).time} value={request.airTime?.slice(0, 5)} />
                <StatTile icon={Flag} label="Priority" value={request.priority} />
                <StatTile icon={User} label="Requester" value={request.createdByName || '—'} />
                <StatTile icon={Building2} label="Department" value={departmentLabel} />
              </div>

              <div className="space-y-3 pt-4 border-t border-border">
                <p className="text-sm font-semibold text-card-foreground">Request Specification</p>
                <TypeSpecificDetails
                  requestType={request.requestType}
                  program={request.program}
                  data={typeData}
                  screens={screens}
                />
              </div>
            </CardContent>
          </Card>

          {canClaim && (
            <Card className="border-primary/30">
              <CardContent className="flex flex-col items-stretch gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div>
                  <p className="text-sm font-semibold text-card-foreground">Not claimed yet</p>
                  <p className="text-sm text-muted-foreground">
                    Claim this request before working on it — only you'll be able to mark it complete afterward.
                  </p>
                </div>
                <Button onClick={handleClaim} disabled={claiming} className="w-full shrink-0 sm:w-auto">
                  <UserCheck className="h-4 w-4 mr-2" />
                  {claiming ? 'Claiming…' : 'Claim & Start Working'}
                </Button>
              </CardContent>
            </Card>
          )}

          {isClaimedByOther && isOpenForWork && (
            <Card>
              <CardContent className="flex items-center gap-3 pt-6">
                <UserCheck className="h-5 w-5 shrink-0 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  <span className="font-semibold text-card-foreground">{request.claimedByName || 'Someone'}</span>{' '}
                  claimed this request and is working on it.
                </p>
              </CardContent>
            </Card>
          )}

          {isImageLibraryType && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <ImageIcon className="h-4 w-4" />
                    Vizrt Image Library Names
                  </CardTitle>
                  <Button type="button" variant="outline" size="sm" onClick={openVizrtImageLibrary}>
                    <LibraryBig className="mr-2 h-4 w-4" />
                    Open Image Library
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">
                  One name per image produced for this request. Rename the file to this exact name (with spaces) before ingesting — it's what producers search for in Vizrt.
                </p>
                <p className="text-sm text-muted-foreground">
                  {imageValidityMonths === null
                    ? "Validity: Don't delete — kept for reuse"
                    : `Validity: ${IMAGE_VALIDITY_LABEL[imageValidity]} — delete from Vizrt after ${format(
                        addMonths(new Date(request.airDate), imageValidityMonths),
                        'yyyy-MM-dd',
                      )}`}
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {isClaimedByMe && isOpenForWork && (
                  <div className="flex flex-col items-stretch gap-2 rounded-lg border border-dashed border-border p-3 sm:flex-row sm:items-end">
                    <div className="flex-1 space-y-1.5">
                      <Label htmlFor="image-free-text">Free text for a new image</Label>
                      <Input
                        id="image-free-text"
                        placeholder="e.g. Weather"
                        value={imageFreeText}
                        onChange={(e) => setImageFreeText(e.target.value)}
                      />
                    </div>
                    <Button onClick={handleGenerateImageName} disabled={generatingName} className="w-full shrink-0 sm:w-auto">
                      {generatingName ? 'Generating…' : 'Generate'}
                    </Button>
                  </div>
                )}
                {request.imageLibraryNames.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No images generated yet.</p>
                ) : (
                  <div className="space-y-2">
                    {request.imageLibraryNames.map((n) => (
                      <div
                        key={n.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2"
                      >
                        <span className="font-mono text-sm font-semibold text-card-foreground break-all">{toVizrtTitle(n.code)}</span>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 shrink-0 sm:h-7 sm:w-7"
                            onClick={() => copyToClipboard(toVizrtTitle(n.code))}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          {canManageOwnWork && isOpenForWork && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 shrink-0 sm:h-7 sm:w-7 hover:text-destructive"
                              title="Remove name"
                              disabled={actionBusy}
                              onClick={() => setNameToRemove({ id: n.id, code: n.code })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {canManageOwnWork && isOpenForWork && (
            <Card>
              <CardContent className="flex flex-col items-stretch gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <p className="text-sm text-muted-foreground">
                  Can't take this on? Release it so another team member can claim it.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full shrink-0 sm:w-auto"
                  disabled={actionBusy}
                  onClick={() => setConfirmRelease(true)}
                >
                  <Undo2 className="h-4 w-4 mr-2" />
                  Release claim
                </Button>
              </CardContent>
            </Card>
          )}

          {canManageOwnWork && isCompleted && (
            <Card className="border-primary/30">
              <CardHeader>
                <CardTitle className="text-base">Your Delivery</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {hasEditableDeliverable
                    ? 'Fix the delivered link or path in place, or reopen the request if the work itself needs changes. Reopening goes back to open so you can change it and mark it complete again.'
                    : 'Reopening goes back to open so you can change it and mark it complete again.'}
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                {hasEditableDeliverable && (
                  <div className="space-y-1.5">
                    <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-end">
                      <div className="flex-1 space-y-1.5">
                        <Label htmlFor="delivery-value">
                          {isSocialMediaHeadline ? 'Drive Link or Shared Folder Path' : 'Response Path (share folder)'}
                        </Label>
                        <Input
                          id="delivery-value"
                          placeholder={isSocialMediaHeadline ? 'https://… or Y:\\Creative-Department\\…' : '\\\\share\\folder\\…'}
                          value={isSocialMediaHeadline ? driveLink : responsePath}
                          onChange={(e) => (isSocialMediaHeadline ? setDriveLink(e.target.value) : setResponsePath(e.target.value))}
                          disabled={actionBusy}
                        />
                      </div>
                      <Button
                        className="w-full shrink-0 sm:w-auto"
                        onClick={handleSaveDeliverable}
                        disabled={actionBusy || !deliverableValue || deliverableValue === savedDeliverableValue}
                      >
                        {actionBusy ? 'Saving…' : 'Save'}
                      </Button>
                    </div>
                    {isSocialMediaHeadline && (
                      <p className="text-xs text-muted-foreground">
                      {'Folder paths are saved as \\\\172.20.120.51\\shares\\Creative-Department\\… so they open on every PC.'}
                    </p>
                    )}
                  </div>
                )}
                <Button variant="outline" className="w-full" disabled={actionBusy} onClick={() => setReasonAction('reopen')}>
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Reopen to make changes
                </Button>
              </CardContent>
            </Card>
          )}

          {canMarkComplete && (
            <Card className="border-primary/30">
              <CardHeader>
                <CardTitle className="text-base">Complete Request</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {isSocialMediaHeadline && (
                  <div className="space-y-1.5">
                    <Label htmlFor="drive-link">Drive Link or Shared Folder Path</Label>
                    <Input
                      id="drive-link"
                      placeholder={'https://… or Y:\\Creative-Department\\…'}
                      value={driveLink}
                      onChange={(e) => setDriveLink(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      {'Folder paths are saved as \\\\172.20.120.51\\shares\\Creative-Department\\… so they open on every PC.'}
                    </p>
                  </div>
                )}
                {needsResponsePath && (
                  <div className="space-y-1.5">
                    <Label htmlFor="response-path">Response Path (share folder)</Label>
                    <Input
                      id="response-path"
                      placeholder="\\share\folder\…"
                      value={responsePath}
                      onChange={(e) => setResponsePath(e.target.value)}
                    />
                  </div>
                )}
                {isImageLibraryType && (
                  <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                    {request.imageLibraryNames.length > 0 ? (
                      <label className="flex items-start gap-2">
                        <Checkbox
                          checked={imageLibraryConfirmed}
                          onCheckedChange={(checked) => setImageLibraryConfirmed(checked === true)}
                        />
                        <span className="text-sm text-card-foreground">
                          I've uploaded the image(s) above to Vizrt's Image Library under those exact names.
                        </span>
                      </label>
                    ) : (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        Generate at least one Image Library name above before completing.
                      </p>
                    )}
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="complete-comment">Comment (optional)</Label>
                  <Textarea
                    id="complete-comment"
                    rows={2}
                    value={completeComment}
                    onChange={(e) => setCompleteComment(e.target.value)}
                  />
                </div>
                <Button className="w-full" onClick={handleCompleteSubmit} disabled={completing}>
                  {completing ? 'Saving…' : 'Mark Complete'}
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="lg:col-span-2 space-y-6 lg:sticky lg:top-6 lg:self-start">
          {canEditOrCancel && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Your Request</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    className="flex-1 sm:flex-none"
                    disabled={actionBusy}
                    onClick={() => navigate(`/creative-requests/${requestId}/edit`)}
                  >
                    <Pencil className="h-4 w-4 mr-2" />
                    Edit Request
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 sm:flex-none text-destructive hover:text-destructive"
                    disabled={actionBusy}
                    onClick={() => setReasonAction('cancel')}
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    Cancel Request
                  </Button>
                </div>
                {request.claimedBy != null && (
                  <p className="text-xs text-muted-foreground">
                    {request.claimedByName || 'The designer'} is already working on this and will be notified of any change.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {canApproveOrUnapprove && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Handoff Actions</CardTitle>
                <p className="text-sm text-muted-foreground">Available actions depend on your role.</p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="approval-note">Approval / Change Note</Label>
                  <Textarea
                    id="approval-note"
                    placeholder="If requesting changes, tell the designer what to revise."
                    rows={3}
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    disabled={submittingApproval !== null}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Button className="w-full" onClick={requestApprove} disabled={submittingApproval !== null}>
                    <Check className="h-4 w-4 mr-2" />
                    {submittingApproval === 'approve' ? 'Approving…' : 'Approve Design'}
                  </Button>
                  <Button className="w-full" variant="outline" onClick={requestUnapprove} disabled={submittingApproval !== null}>
                    {submittingApproval === 'unapprove' ? 'Sending…' : 'Request Changes with Note'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <CreativeCommentThread
            requestId={requestId}
            transitions={transitions}
            requesterName={request.createdByName}
            requesterUserId={request.createdBy}
            requesterLabel={departmentLabel}
            teamLabel={`${teamShortLabel} Team`}
          />
        </div>
      </div>

      <CreativeReasonPromptModal
        open={reasonAction === 'cancel'}
        title="Cancel this request?"
        confirmLabel="Cancel Request"
        confirmVariant="destructive"
        commentRequired
        onConfirm={handleReasonConfirm}
        onClose={() => setReasonAction(null)}
      />

      <CreativeReasonPromptModal
        open={reasonAction === 'reopen'}
        title="Reopen this request?"
        confirmLabel="Reopen"
        commentRequired
        onConfirm={handleReasonConfirm}
        onClose={() => setReasonAction(null)}
      />

      <AlertDialog open={confirmRelease} onOpenChange={(open) => !open && !actionBusy && setConfirmRelease(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Release this request?</AlertDialogTitle>
            <AlertDialogDescription>
              It goes back to the queue so another team member can claim it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleRelease();
              }}
              disabled={actionBusy}
            >
              {actionBusy ? 'Releasing…' : 'Release'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={nameToRemove != null} onOpenChange={(open) => !open && !actionBusy && setNameToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {nameToRemove ? toVizrtTitle(nameToRemove.code) : ''}?</AlertDialogTitle>
            <AlertDialogDescription>
              Only do this if the image wasn't uploaded to Vizrt under this name.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleRemoveName();
              }}
              disabled={actionBusy}
            >
              {actionBusy ? 'Removing…' : 'Remove'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmAction === 'approve'} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve this design?</AlertDialogTitle>
            <AlertDialogDescription>
              This marks the request as approved and ready to air. This can't be undone from here.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submittingApproval !== null}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleApprove} disabled={submittingApproval !== null}>
              {submittingApproval === 'approve' ? 'Approving…' : 'Approve'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmAction === 'unapprove'} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Request changes?</AlertDialogTitle>
            <AlertDialogDescription>
              This sends the request back to {teamShortLabel} Team with your note, and they'll need to resubmit it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submittingApproval !== null}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleUnapprove} disabled={submittingApproval !== null}>
              {submittingApproval === 'unapprove' ? 'Sending…' : 'Request Changes'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// The prominent "here's the actual deliverable" banner — mirrors
// booking_workflow/components/RequestDetail.tsx's "Avid MediaCentral Path" callout, so a
// finished Drive Link or Response Path reads as the headline fact of the page, not one more
// line buried in the spec list below.
function DeliveryCallout({
  icon: Icon,
  label,
  tooltip,
  value,
  isLink,
  onCopy,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  tooltip: string;
  value: string;
  isLink: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="rounded-lg border-2 border-blue-200 dark:border-blue-800 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 tracking-wide mb-2">
        <Icon className="h-4 w-4" />
        {label}
        <span title={tooltip} className="cursor-help">
          <Info className="h-3.5 w-3.5 text-blue-400" />
        </span>
      </div>
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0 text-sm font-medium text-gray-900 dark:text-gray-100 break-all">
          {isLink && isSafeHttpUrl(value) ? (
            <a href={value} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {value}
            </a>
          ) : (
            value
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={onCopy} className="h-8 px-2 shrink-0" title="Copy">
          <Copy className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
}: {
  icon?: ComponentType<{ className?: string }>;
  label: string;
  value?: string | null;
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-border/60 bg-muted/40 px-3 py-2.5">
      {Icon && (
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground">
          <Icon className="h-3.5 w-3.5" />
        </div>
      )}
      <div className="min-w-0">
        <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground mb-0.5">{label}</div>
        <div className="truncate text-sm font-semibold text-card-foreground">{value || '—'}</div>
      </div>
    </div>
  );
}

function TypeSpecificDetails({
  requestType,
  program,
  data,
  screens,
}: {
  requestType: string;
  program?: string | null;
  data: Record<string, unknown> | null;
  screens: CreativeScreen[];
}) {
  if (!data) return <p className="text-sm text-muted-foreground">No additional details.</p>;

  switch (requestType) {
    case CREATIVE_REQUEST_TYPE.SocialMediaHeadline: {
      const d = data as unknown as SocialMediaHeadlineData;
      return (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <SpecRow label="Kind" value={d.requestKind} />
            {d.requestKind === 'EventPackage' && (
              <>
                <SpecRow label="Event Name" value={d.eventName} />
                <SpecRow
                  label="Package"
                  value={d.packageItems?.map((i) => ((i as string) === 'Real Templates' ? 'Reel Templates' : i)).join(' / ')}
                />
                <SpecRow label="Platform" value={d.platform} />
                {d.eventDriveLink && <SpecRow label="OneDrive Link" value={d.eventDriveLink} link />}
                {d.eventNotes && <SpecRow label="Notes" value={d.eventNotes} emphasis />}
              </>
            )}
            {d.requestKind === 'DailyRequest' && (
              <>
                <SpecRow label="Event Name" value={d.dailyEventName} />
                <SpecRow label="Subtype" value={d.selectType} />
                {(d.selectType === 'Headline' || d.selectType === 'Reel Cover') && (
                  <>
                    <SpecRow label="Content" value={d.content} emphasis />
                    <SpecRow label="Platform" value={d.platform} />
                  </>
                )}
                {d.selectType === 'Carrousel' && <SpecRow label="Platform" value={d.platform} />}
                {d.eventDriveLink && <SpecRow label="OneDrive Link" value={d.eventDriveLink} link />}
              </>
            )}
          </div>
          {d.requestKind === 'EventPackage' && d.eventLogos && d.eventLogos.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {d.eventLogos.map((logo, i) => (
                <ImageThumb key={i} label={i === 0 ? 'Event Logo' : undefined} file={logo} />
              ))}
            </div>
          )}
          {d.requestKind === 'DailyRequest' && (d.selectType === 'Headline' || d.selectType === 'Reel Cover') && d.backgroundImage && (
            <ImageThumb label="Background Image" file={d.backgroundImage} />
          )}
          {d.requestKind === 'DailyRequest' && d.selectType === 'Carrousel' && d.sections && d.sections.length > 0 && (
            <SubsectionList label="Slides">
              {d.sections.map((s, i) => (
                <Subsection key={i} index={i} title={s.content}>
                  <div className="flex flex-wrap gap-3">
                    {s.backgroundImage && <ImageThumb label="Background" file={s.backgroundImage} />}
                    {s.icons?.map((icon, j) => <ImageThumb key={j} label="Icon" file={icon} />)}
                  </div>
                </Subsection>
              ))}
            </SubsectionList>
          )}
        </div>
      );
    }
    case CREATIVE_REQUEST_TYPE.NewsHeadline: {
      const d = data as unknown as NewsHeadlineData;
      return (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <SpecRow label="Screen" value={d.screen} />
            <SpecRow label="Headline Text" value={d.headlineText} emphasis />
          </div>
          <div className="flex flex-wrap gap-3">
            <ScreenPreview name={d.screen} screens={screens} />
            {d.referenceImage && <ImageThumb label="Reference Image" file={d.referenceImage} />}
            {d.referenceImages?.map((img, i) => <ImageThumb key={`ref-${i}`} label="Reference Image" file={img} />)}
            {d.logos?.map((logo, i) => <ImageThumb key={`logo-${i}`} label={i === 0 ? 'Logo' : undefined} file={logo} />)}
            {d.flags?.map((flag, i) => <ImageThumb key={`flag-${i}`} label={i === 0 ? 'Flag' : undefined} file={flag} />)}
          </div>
        </div>
      );
    }
    case CREATIVE_REQUEST_TYPE.ProgramVideoWall: {
      const d = data as unknown as ProgramVideoWallData;
      return (
        <div className="space-y-3">
          <div className="space-y-1.5">
            {program && <SpecRow label="Program" value={program} />}
            <SpecRow label="Screen" value={d.screen} />
          </div>
          <ScreenPreview name={d.screen} screens={screens} />
          {d.slides && d.slides.length > 0 && (
            <SubsectionList label="Slides">
              {d.slides.map((s, i) => (
                <Subsection key={i} index={i} title={s.content}>
                  <div className="flex flex-wrap gap-3">
                    {s.backgroundImage && <ImageThumb label="Background" file={s.backgroundImage} />}
                    {s.image && <ImageThumb label="Image" file={s.image} />}
                    {s.images?.map((img, j) => <ImageThumb key={j} label="Image" file={img} />)}
                  </div>
                </Subsection>
              ))}
            </SubsectionList>
          )}
        </div>
      );
    }
    case CREATIVE_REQUEST_TYPE.VideoWallPresentation: {
      const d = data as unknown as VideoWallPresentationData;
      return (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <SpecRow label="Show Name" value={program} />
            <SpecRow label="Screen" value={d.screen} />
          </div>
          <ScreenPreview name={d.screen} screens={screens} />
          {d.slides && d.slides.length > 0 && (
            <SubsectionList label="Slides">
              {d.slides.map((s, i) => (
                <Subsection key={i} index={i} title={s.content}>
                  <div className="flex flex-wrap gap-3">
                    {s.image && <ImageThumb label="Image Reference" file={s.image} />}
                    {s.images?.map((img, j) => <ImageThumb key={j} label="Image Reference" file={img} />)}
                  </div>
                </Subsection>
              ))}
            </SubsectionList>
          )}
        </div>
      );
    }
    case CREATIVE_REQUEST_TYPE.Filler: {
      const d = data as unknown as FillerData;
      return (
        <div className="space-y-3">
          {program && (
            <div className="space-y-1.5">
              <SpecRow label="Program" value={program} />
            </div>
          )}
          {d.sections && d.sections.length > 0 && (
            <SubsectionList>
              {d.sections.map((s, i) => (
                <Subsection key={i} index={i} title={s.title}>
                  <p dir="auto" className="whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]">{s.description}</p>
                  <div className="flex flex-wrap gap-3">
                    {s.image && <ImageThumb label="Image" file={s.image} />}
                    {s.images?.map((img, j) => <ImageThumb key={j} label="Image" file={img} />)}
                  </div>
                </Subsection>
              ))}
            </SubsectionList>
          )}
          {d.generalNote && (
            <div className="space-y-1.5">
              <SpecRow label="General Note" value={d.generalNote} />
            </div>
          )}
          <DocumentsBlock files={d.documents} />
        </div>
      );
    }
    case CREATIVE_REQUEST_TYPE.LowerThird: {
      const d = data as unknown as LowerThirdData;
      return (
        <div className="space-y-3">
          {program && (
            <div className="space-y-1.5">
              <SpecRow label="Program" value={program} />
            </div>
          )}
          {d.sections && d.sections.length > 0 && (
            <SubsectionList>
              {d.sections.map((s, i) => (
                <Subsection key={i} index={i} title={s.personName}>
                  <p dir="auto" className="text-sm text-muted-foreground">{s.personJobTitle}</p>
                </Subsection>
              ))}
            </SubsectionList>
          )}
          <DocumentsBlock files={d.documents} />
        </div>
      );
    }
    case CREATIVE_REQUEST_TYPE.SpecialRequest: {
      const d = data as unknown as SpecialRequestData;
      return (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <SpecRow label="Description" value={d.description} emphasis />
          </div>
          {d.imageLinks && d.imageLinks.filter(Boolean).length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Image Links</p>
              <ul className="space-y-1">
                {d.imageLinks.filter(Boolean).map((link, i) => (
                  <li key={i}>
                    {isSafeHttpUrl(link) ? (
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all text-sm text-primary hover:underline"
                      >
                        {link}
                      </a>
                    ) : (
                      <span className="break-all text-sm text-card-foreground">{link}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <DocumentsBlock files={d.documents} />
        </div>
      );
    }
    default:
      return null;
  }
}

// The selected studio screen's reference photo, looked up by name from the admin-managed
// screen list. Renders nothing when that screen has no photo (or no longer exists).
function ScreenPreview({ name, screens }: { name?: string; screens: CreativeScreen[] }) {
  const screen = screens.find((s) => s.name === name);
  if (!screen?.imageUrl) return null;
  const safeHref = isSafeFileUrl(screen.imageUrl);
  return (
    <a
      href={safeHref ? screen.imageUrl : undefined}
      target="_blank"
      rel="noopener noreferrer"
      className="group block w-full max-w-xs overflow-hidden rounded-lg border border-border transition-colors hover:border-primary/40"
    >
      <ScreenThumb screen={screen} className="aspect-video w-full rounded-none shadow-none" />
      <div className="px-2.5 py-1.5">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Screen</p>
        <p className="text-sm font-medium text-card-foreground group-hover:text-primary">{screen.name}</p>
        {screen.description && <p className="text-xs text-muted-foreground">{screen.description}</p>}
      </div>
    </a>
  );
}

// Flat "Label: value" row — matches the compact specification-list style, used for simple
// text fields. Images use ImageThumb instead so the actual file stays visible, not just a
// filename link.
function SpecRow({
  label,
  value,
  link,
  emphasis,
}: {
  label: string;
  value?: string | null;
  link?: boolean;
  // Marks fields that ARE the actual creative content (headline text, description) rather
  // than structural metadata — rendered bold so the team can't miss what's being asked for.
  emphasis?: boolean;
}) {
  if (!value) return null;
  return (
    <p className="text-sm leading-relaxed min-w-0 break-words">
      <span className="font-semibold text-card-foreground">{label}:</span>{' '}
      {link && isSafeHttpUrl(value) ? (
        <a href={value} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium break-all">
          {value}
        </a>
      ) : (
        <span
          dir="auto"
          className={cn(
            'whitespace-pre-wrap text-card-foreground [overflow-wrap:anywhere]',
            emphasis && 'font-semibold',
            // Multi-line text starts below its label so every line shares the same left edge.
            value.includes('\n') && 'block',
          )}
        >
          {value}
        </span>
      )}
    </p>
  );
}

// Groups repeatable sub-items (Carrousel sections, Video Wall topics, Filler/Lower Third
// sections) under a shared caption, each rendered as its own numbered card.
function SubsectionList({ label = 'Sections', children }: { label?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function Subsection({ index, title, children }: { index: number; title?: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3.5 min-w-0">
      <div className="flex items-start gap-2 mb-2.5">
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
          {index + 1}
        </span>
        <p dir="auto" className="min-w-0 whitespace-pre-wrap text-sm font-medium text-card-foreground [overflow-wrap:anywhere]">{title || `Item ${index + 1}`}</p>
      </div>
      {children}
    </div>
  );
}

// Optional supporting documents (Word, Excel, PDF, …) on the Motion Graphics types.
function DocumentsBlock({ files }: { files?: UploadedFileRef[] }) {
  if (!files || files.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Documents</p>
      <div className="flex flex-wrap gap-3">
        {files.map((f, i) => (
          <ImageThumb key={`${f.url}-${i}`} file={f} />
        ))}
      </div>
    </div>
  );
}

// Shows an uploaded image's thumbnail, name and size — the file is stored and served
// byte-for-byte as uploaded (no re-encoding), so this is exactly what was sent.
function ImageThumb({ label, file }: { label?: string; file: UploadedFileRef }) {
  const isImage = file.contentType?.startsWith('image/') ?? /\.(png|jpe?g|gif|webp|svg)$/i.test(file.name);
  return (
    <a
      href={isSafeFileUrl(file.url) ? file.url : undefined}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3 rounded-lg border border-border p-2.5 transition-colors hover:border-primary/40 hover:bg-muted/50"
    >
      {isImage ? (
        <img src={file.url} alt={file.name} className="h-14 w-14 shrink-0 rounded-md object-cover bg-muted shadow-sm" />
      ) : (
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <FileText className="h-5 w-5" />
        </div>
      )}
      <div className="min-w-0">
        {label && <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>}
        <p
          className="truncate text-sm font-medium text-card-foreground max-w-[160px] group-hover:text-primary"
          title={file.name}
        >
          {file.name}
        </p>
        <p className="text-xs text-muted-foreground">{formatFileSize(file.sizeBytes)}</p>
      </div>
    </a>
  );
}
