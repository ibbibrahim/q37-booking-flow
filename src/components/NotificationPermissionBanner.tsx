import React, { useState, useEffect } from 'react';
import { Bell, X, AlertCircle, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useAuth } from '@/contexts/AuthContext';
import {
  isNotificationSupported,
  getNotificationPermission,
  hasRequestedPermission,
  requestNotificationPermission,
  getNotificationInstructions,
  isPushSupported,
  isIosNeedsInstall,
  subscribeToPush,
  syncPushSubscription,
} from '@/utils/browserNotifications';

const DISMISSED_UNTIL_KEY = 'notification_banner_dismissed_until';
const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

const isDismissedRecently = (): boolean => {
  const until = Number(localStorage.getItem(DISMISSED_UNTIL_KEY) || 0);
  return until > Date.now();
};

export const NotificationPermissionBanner: React.FC = () => {
  const { user } = useAuth();
  const [showBanner, setShowBanner] = useState(false);
  const [permission, setPermission] = useState<'default' | 'granted' | 'denied'>('default');
  const [isRequesting, setIsRequesting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const needsIosInstall = isIosNeedsInstall();

  // Re-register the push subscription for whoever is logged in (re-login / shared device).
  useEffect(() => {
    if (user?.id == null) return;
    if (isPushSupported() && getNotificationPermission() === 'granted') {
      void syncPushSubscription();
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      return;
    }

    if (!isNotificationSupported() && !needsIosInstall) {
      return;
    }

    if (needsIosInstall) {
      if (!dismissed && !isDismissedRecently()) {
        setShowBanner(true);
      }
      return;
    }

    const currentPermission = getNotificationPermission();
    setPermission(currentPermission);

    if (dismissed || isDismissedRecently()) {
      return;
    }

    if (currentPermission === 'default' && !hasRequestedPermission()) {
      setShowBanner(true);
    } else if (currentPermission === 'denied' && hasRequestedPermission()) {
      setShowBanner(true);
    }
  }, [user, dismissed, needsIosInstall]);

  const handleEnableNotifications = async () => {
    setIsRequesting(true);

    try {
      let result: 'default' | 'granted' | 'denied';
      if (isPushSupported()) {
        const pushResult = await subscribeToPush();
        result = getNotificationPermission();
        if (pushResult === 'denied') result = 'denied';
      } else {
        result = await requestNotificationPermission();
      }
      setPermission(result);

      if (result === 'granted') {
        setShowSuccess(true);
        setShowBanner(false);

        // Hide success message after 5 seconds
        setTimeout(() => {
          setShowSuccess(false);
        }, 5000);
      }
    } catch (error) {
      console.error('Error enabling notifications:', error);
    } finally {
      setIsRequesting(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISSED_UNTIL_KEY, String(Date.now() + DISMISS_DURATION_MS));
    setDismissed(true);
    setShowBanner(false);
  };

  if (!user) {
    return null;
  }

  if (!isNotificationSupported() && !needsIosInstall) {
    return null;
  }

  // Success message after enabling
  if (showSuccess) {
    return (
      <div className="fixed top-20 right-4 z-50 max-w-md animate-in slide-in-from-top">
        <Alert className="bg-success/10 border-success/30">
          <CheckCircle className="h-4 w-4 text-success" />
          <AlertTitle className="text-success">Notifications Enabled</AlertTitle>
          <AlertDescription className="text-success">
            You'll now receive notifications on this device.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  // Permission banner
  if (showBanner) {
    return (
      <div className="fixed top-20 right-4 z-50 max-w-md animate-in slide-in-from-top">
        <Alert className="bg-card border-primary/50 shadow-lg">
          <Bell className="h-4 w-4 text-primary" />
          <AlertTitle className="flex items-center justify-between">
            <span>Enable Notifications</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 -mt-1 -mr-2"
              onClick={handleDismiss}
            >
              <X className="h-4 w-4" />
            </Button>
          </AlertTitle>
          <AlertDescription className="space-y-3">
            {needsIosInstall ? (
              <p className="text-sm">
                To get notifications on iPhone: tap the Share button, choose “Add to Home Screen”, then open QBC Workflow from your home screen and sign in.
              </p>
            ) : permission === 'default' ? (
              <>
                <p className="text-sm">
                  Get alerted on your phone or PC about comments, messages and status changes — even when the app is closed.
                </p>
                <Button
                  onClick={handleEnableNotifications}
                  disabled={isRequesting}
                  className="w-full"
                  size="sm"
                >
                  {isRequesting ? (
                    <>
                      <span className="animate-spin mr-2">⏳</span>
                      Requesting Permission...
                    </>
                  ) : (
                    <>
                      <Bell className="mr-2 h-4 w-4" />
                      Enable Notifications
                    </>
                  )}
                </Button>
              </>
            ) : permission === 'denied' ? (
              <>
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-warning mt-0.5 shrink-0" />
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-warning">
                      Notifications Blocked
                    </p>
                    <p className="text-xs text-muted-foreground">
                      To enable notifications, please update your browser settings:
                    </p>
                    <p className="text-xs bg-muted p-2 rounded font-mono">
                      {getNotificationInstructions()}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Then refresh this page and try again.
                    </p>
                  </div>
                </div>
              </>
            ) : null}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return null;
};
