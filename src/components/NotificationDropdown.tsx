import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellOff,
  CheckCheck,
  CheckCircle2,
  CircleDashed,
  Clapperboard,
  ClipboardList,
  Download,
  HelpCircle,
  Link2,
  Loader2,
  MessageSquare,
  Palette,
  Pencil,
  Radio,
  RotateCcw,
  ShieldAlert,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useNotifications, type Notification } from '../contexts/NotificationContext';

type Tone = 'primary' | 'success' | 'warning' | 'destructive' | 'info' | 'neutral';

const TONE_CLASSES: Record<Tone, string> = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  destructive: 'bg-destructive/10 text-destructive',
  info: 'bg-info/10 text-info',
  neutral: 'bg-muted text-muted-foreground',
};

interface NotificationVisual {
  Icon: LucideIcon;
  tone: Tone;
  module: string;
}

function getNotificationVisual(entityType?: string, type?: string): NotificationVisual {
  let visual: NotificationVisual;
  switch ((entityType ?? '').toLowerCase()) {
    case 'bookingrequest':
      visual = { Icon: Radio, tone: 'primary', module: 'Booking' };
      break;
    case 'bitticket':
      visual = { Icon: ShieldAlert, tone: 'destructive', module: 'BIT' };
      break;
    case 'creativerequest':
      visual = { Icon: Palette, tone: 'primary', module: 'Creative' };
      break;
    case 'editingrequest':
      visual = { Icon: Clapperboard, tone: 'primary', module: 'Editing' };
      break;
    case 'callsheet':
      visual = { Icon: ClipboardList, tone: 'primary', module: 'Call Sheet' };
      break;
    default:
      visual = { Icon: Bell, tone: 'neutral', module: 'General' };
  }

  const t = (type ?? '').toLowerCase();
  if (!t) return visual;

  if (t.includes('comment')) return { ...visual, Icon: MessageSquare, tone: 'info' };
  if (t.includes('partially')) return { ...visual, Icon: CircleDashed, tone: 'warning' };
  if (t.includes('completed')) return { ...visual, Icon: CheckCircle2, tone: 'success' };
  if (t.includes('rejected') || t.includes('cancelled') || t.includes('notdone')) {
    return { ...visual, Icon: XCircle, tone: 'destructive' };
  }
  if (t.includes('clarification')) return { ...visual, Icon: HelpCircle, tone: 'warning' };
  if (t.includes('acknowledged')) return { ...visual, Icon: CheckCheck, tone: 'info' };
  if (t.includes('readyforingest')) return { ...visual, Icon: Download, tone: 'info' };
  if (t.includes('reopened')) return { ...visual, Icon: RotateCcw, tone: 'warning' };
  if (t.includes('released')) return { ...visual, tone: 'neutral' };
  // Check 'deliverable' before 'updated' — "DeliverableUpdated" contains both.
  if (t.includes('deliverable')) return { ...visual, Icon: Link2, tone: 'info' };
  if (t.includes('updated')) return { ...visual, Icon: Pencil, tone: 'info' };
  if (t.includes('created')) return { ...visual, tone: 'primary' };
  return visual;
}

function formatTimestamp(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  const weeks = Math.floor(diff / 604800000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m`;
  if (hours < 24) return `${hours}h`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d`;
  if (weeks < 4) return `${weeks}w`;
  return date.toLocaleDateString(
    undefined,
    date.getFullYear() === now.getFullYear()
      ? { month: 'short', day: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' },
  );
}

type GroupLabel = 'Today' | 'Yesterday' | 'Earlier';

function groupNotifications(items: Notification[]): { label: GroupLabel; items: Notification[] }[] {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOfDay(new Date());
  const dayMs = 86400000;
  const groups: Record<GroupLabel, Notification[]> = { Today: [], Yesterday: [], Earlier: [] };

  for (const n of items) {
    const day = startOfDay(new Date(n.createdAt));
    if (day >= today) groups.Today.push(n);
    else if (day >= today - dayMs) groups.Yesterday.push(n);
    else groups.Earlier.push(n);
  }

  return (['Today', 'Yesterday', 'Earlier'] as GroupLabel[])
    .map((label) => ({ label, items: groups[label] }))
    .filter((g) => g.items.length > 0);
}

export const NotificationDropdown: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const navigate = useNavigate();
  const { notifications, unreadCount, isLoading, hasMore, markAsRead, markAllAsRead, loadMore } =
    useNotifications();

  const visible = useMemo(
    () => (tab === 'unread' ? notifications.filter((n) => !n.isRead) : notifications),
    [notifications, tab],
  );
  const groups = useMemo(() => groupNotifications(visible), [visible]);

  const handleItemClick = async (n: Notification) => {
    if (!n.isRead) await markAsRead(n.id);
    if (n.url) {
      navigate(n.url);
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted data-[state=open]:text-foreground"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground tabular-nums ring-2 ring-background">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={8} className="w-[380px] overflow-hidden rounded-xl p-0 shadow-lg">
        <div className="flex items-center justify-between px-4 pb-3 pt-4">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary tabular-nums">
                {unreadCount}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all as read
          </button>
        </div>

        <div className="border-b border-border px-4 pb-3">
          <Tabs value={tab} onValueChange={(v) => setTab(v as 'all' | 'unread')}>
            <TabsList className="grid h-8 w-full grid-cols-2">
              <TabsTrigger value="all" className="h-6 text-xs">
                All
              </TabsTrigger>
              <TabsTrigger value="unread" className="h-6 text-xs">
                Unread
                {unreadCount > 0 && (
                  <span className="ml-1.5 tabular-nums opacity-70">{unreadCount}</span>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="max-h-[440px] overflow-y-auto overscroll-contain">
          {isLoading && notifications.length === 0 ? (
            <div className="divide-y divide-border/60">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-start gap-3 px-4 py-3">
                  <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <BellOff className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">
                {tab === 'unread' ? 'No unread notifications' : "You're all caught up"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {tab === 'unread' ? "You've read everything." : 'New notifications will show up here.'}
              </p>
            </div>
          ) : (
            <>
              {groups.map((group) => (
                <section key={group.label}>
                  <h4 className="sticky top-0 z-10 bg-popover/95 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground backdrop-blur supports-[backdrop-filter]:bg-popover/80">
                    {group.label}
                  </h4>
                  <div className="divide-y divide-border/60">
                    {group.items.map((n) => {
                      const { Icon, tone, module } = getNotificationVisual(n.entityType, n.type);
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleItemClick(n)}
                          className="group relative flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                        >
                          <div
                            className={cn(
                              'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                              TONE_CLASSES[tone],
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              dir="auto"
                              className={cn(
                                'line-clamp-2 text-sm leading-snug',
                                n.isRead ? 'text-foreground/75' : 'font-medium text-foreground',
                              )}
                            >
                              {n.title}
                            </p>
                            {n.body && (
                              <p dir="auto" className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                                {n.body}
                              </p>
                            )}
                            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                              <span>{module}</span>
                              <span aria-hidden="true">·</span>
                              <time dateTime={n.createdAt} title={new Date(n.createdAt).toLocaleString()}>
                                {formatTimestamp(n.createdAt)}
                              </time>
                            </div>
                          </div>
                          {n.isRead ? (
                            <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0" />
                          ) : (
                            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary">
                              <span className="sr-only">Unread</span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}

              {hasMore && (
                <button
                  type="button"
                  onClick={() => loadMore()}
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-2 border-t border-border/60 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground disabled:opacity-50"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading…
                    </>
                  ) : (
                    'Load older notifications'
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
