import React, { useState, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import {
  isNotificationSupported,
  getNotificationPermission,
  isNotificationEnabled,
  setNotificationEnabled,
  isPushSupported,
  isIosNeedsInstall,
  subscribeToPush,
  unsubscribeFromPush,
  hasActivePushSubscription,
} from '@/utils/browserNotifications';

export const NotificationSettings: React.FC = () => {
  const [enabled, setEnabled] = useState(false);
  const [permission, setPermission] = useState<'default' | 'granted' | 'denied'>('default');
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    const isSupported = isNotificationSupported() && !isIosNeedsInstall();
    setSupported(isSupported);
    if (isSupported) {
      setPermission(getNotificationPermission());
      setEnabled(isNotificationEnabled() && (!isPushSupported() || hasActivePushSubscription()));
    }
  }, []);

  if (!supported || permission === 'denied') return null;

  const handleChange = async (checked: boolean) => {
    if (isPushSupported()) {
      if (checked) {
        const result = await subscribeToPush();
        setPermission(getNotificationPermission());
        setEnabled(result === 'subscribed');
      } else {
        await unsubscribeFromPush();
        setNotificationEnabled(false);
        setEnabled(false);
      }
      return;
    }
    setNotificationEnabled(checked);
    setEnabled(checked);
  };

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-border">
      <div className="flex items-center gap-2 text-sm text-card-foreground">
        <Bell size={16} className="shrink-0" />
        <span>Notifications</span>
      </div>
      <Switch
        checked={enabled}
        onCheckedChange={handleChange}
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
};
