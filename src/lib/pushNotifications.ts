export interface PushCapabilityState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribedOnThisDevice: boolean;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  const scopeReg = await navigator.serviceWorker.getRegistration('/');
  if (scopeReg) return scopeReg;
  const allRegs = await navigator.serviceWorker.getRegistrations();
  return allRegs[0];
}

export async function getBrowserPushStatus(): Promise<PushCapabilityState> {
  if (!isWebPushSupported()) {
    return {
      supported: false,
      permission: 'unsupported',
      subscribedOnThisDevice: false,
    };
  }

  try {
    const reg = await getActiveServiceWorkerRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return {
      supported: true,
      permission: Notification.permission,
      subscribedOnThisDevice: Boolean(sub),
    };
  } catch {
    return {
      supported: true,
      permission: Notification.permission,
      subscribedOnThisDevice: false,
    };
  }
}

export async function subscribeDeviceToPush(
  studentFetch: (input: string, init?: RequestInit) => Promise<Response>
): Promise<{ ok: boolean; message: string; preferences?: unknown }> {
  if (!isWebPushSupported()) {
    return {
      ok: false,
      message: 'هذا المتصفح لا يدعم إشعارات الهاتف الفورية، وستصلك التنبيهات داخل الموقع.',
    };
  }

  const permission =
    Notification.permission === 'default'
      ? await Notification.requestPermission()
      : Notification.permission;

  if (permission !== 'granted') {
    return {
      ok: false,
      message:
        'لم يتم منح إذن الإشعارات في المتصفح. يمكنك تفعيل الإذن من إعدادات الموقع في المتصفح.',
    };
  }

  let registration = await getActiveServiceWorkerRegistration();
  if (!registration) {
    registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  }
  await navigator.serviceWorker.ready;

  const keyRes = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
  const keyJson = await keyRes.json().catch(() => ({}));
  if (!keyRes.ok || !keyJson.publicKey) {
    return {
      ok: false,
      message: keyJson.error || 'تعذر الحصول على مفتاح الإشعارات من الخادم.',
    };
  }

  const targetServerKey = urlBase64ToUint8Array(keyJson.publicKey);
  let subscription = await registration.pushManager.getSubscription();

  // If an older VAPID key was previously used on this browser, cleanly rotate the subscription
  if (subscription?.options?.applicationServerKey) {
    const existingBytes = new Uint8Array(subscription.options.applicationServerKey);
    const sameKey =
      existingBytes.length === targetServerKey.length &&
      existingBytes.every((b, idx) => b === targetServerKey[idx]);
    if (!sameKey) {
      await subscription.unsubscribe().catch(() => undefined);
      subscription = null;
    }
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: targetServerKey as unknown as BufferSource,
    });
  }

  const jsonSub = subscription.toJSON();
  const saveRes = await studentFetch('/api/student/push/subscribe', {
    method: 'POST',
    body: JSON.stringify(jsonSub),
  });
  const saveData = await saveRes.json().catch(() => ({}));

  if (!saveRes.ok) {
    return {
      ok: false,
      message: saveData.error || 'تعذر حفظ اشتراك إشعارات الجهاز.',
    };
  }

  return {
    ok: true,
    message: saveData.message || 'تم تفعيل إشعارات الهاتف / المتصفح بنجاح.',
    preferences: saveData.preferences,
  };
}

export async function unsubscribeDeviceFromPush(
  studentFetch: (input: string, init?: RequestInit) => Promise<Response>
): Promise<{ ok: boolean; message: string; preferences?: unknown }> {
  let endpoint: string | undefined;
  if (isWebPushSupported()) {
    const reg = await getActiveServiceWorkerRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => undefined);
    }
  }

  const res = await studentFetch('/api/student/push/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint }),
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok,
    message: data.message || data.error || 'تم إيقاف إشعارات هذا الجهاز.',
    preferences: data.preferences,
  };
}
