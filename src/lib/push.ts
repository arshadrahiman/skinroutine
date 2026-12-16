import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type PushSupportState = 'unsupported' | 'ios_needs_install' | 'ready';

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function getPushSupportState(): PushSupportState {
  if (typeof window === 'undefined') return 'unsupported';
  if (isIOSDevice() && !isStandalonePWA()) {
    return 'ios_needs_install';
  }
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return 'unsupported';
  }
  return 'ready';
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeToWebPush(): Promise<{
  ok: boolean;
  message: string;
  subscription?: PushSubscriptionJSON;
}> {
  const support = getPushSupportState();
  if (support === 'ios_needs_install') {
    return {
      ok: false,
      message: 'On iPhone/iPad, tap Share → Add to Home Screen first to enable Web Push notifications.',
    };
  }
  if (support === 'unsupported') {
    return {
      ok: false,
      message: 'Push notifications are not supported on this browser. In-app reminders remain active.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      message:
        permission === 'denied'
          ? 'Notifications are blocked in browser settings. Enable them to receive routine alerts.'
          : 'Notification permission was dismissed.',
    };
  }

  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  if (!vapidPublicKey || vapidPublicKey.includes('your-vapid-public-key')) {
    return {
      ok: true,
      message:
        'Browser permission granted. Add VITE_VAPID_PUBLIC_KEY to activate background server push delivery.',
    };
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const json = subscription.toJSON();

  if (isSupabaseConfigured && supabase && json.endpoint && json.keys?.p256dh && json.keys?.auth) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session) {
      const { error } = await supabase.functions.invoke('push-subscribe', {
        body: {
          action: 'subscribe',
          endpoint: json.endpoint,
          keys: json.keys,
          userAgent: navigator.userAgent,
        },
      });
      if (error) {
        return {
          ok: false,
          message: `Subscribed locally, but server registration failed: ${error.message}`,
          subscription: json,
        };
      }
    }
  }

  return {
    ok: true,
    message: 'Push notifications enabled for this device.',
    subscription: json,
  };
}

export async function showLocalPreviewNotification(
  title: string,
  body: string,
  deepLink = import.meta.env.BASE_URL,
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return false;
  }

  const iconUrl = `${import.meta.env.BASE_URL}icons/icon-192.png`;

  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, {
        body,
        icon: iconUrl,
        badge: iconUrl,
        data: { url: deepLink },
        tag: 'skinroutine-preview',
      });
      return true;
    } catch {
      // Fallback to window Notification below
    }
  }

  new Notification(title, { body, icon: iconUrl });
  return true;
}

export function triggerHaptic(ms = 10): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore on unsupported platforms
    }
  }
}
