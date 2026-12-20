import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PlatformKind = 'android' | 'ios' | 'desktop';

interface PWAContextValue {
  canNativeInstall: boolean;
  isInstalled: boolean;
  isStandalone: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  recommendedPlatform: PlatformKind;
  isOnline: boolean;
  justReconnected: boolean;
  needRefresh: boolean;
  offlineReady: boolean;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
  installGuideOpen: boolean;
  openInstallGuide: (platform?: PlatformKind) => void;
  closeInstallGuide: () => void;
  installGuideInitialPlatform: PlatformKind;
}

const PWAContext = createContext<PWAContextValue | null>(null);

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const displayStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const navigatorStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return Boolean(displayStandalone || navigatorStandalone);
}

function detectPlatform(): { isIOS: boolean; isAndroid: boolean; recommended: PlatformKind } {
  if (typeof window === 'undefined') {
    return { isIOS: false, isAndroid: false, recommended: 'desktop' };
  }
  const ua = window.navigator.userAgent.toLowerCase();
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadOS;
  const isAndroid = /android/.test(ua);
  const recommended: PlatformKind = isIOS ? 'ios' : isAndroid ? 'android' : 'desktop';
  return { isIOS, isAndroid, recommended };
}

export function PWAProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandaloneMode());
  const [installedViaEvent, setInstalledViaEvent] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState(false);

  const platformInfo = detectPlatform();
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [installGuideInitialPlatform, setInstallGuideInitialPlatform] =
    useState<PlatformKind>(platformInfo.recommended);

  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Check politely for new SW versions every 30 minutes when tab is visible
      window.setInterval(() => {
        if (!document.hidden && navigator.onLine) {
          void registration.update().catch(() => undefined);
        }
      }, 30 * 60 * 1000);
    },
    onRegisterError(error) {
      console.error('[PWA] Service Worker registration error:', error);
    },
  });

  useEffect(() => {
    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayChange = () => {
      setIsStandalone(detectStandaloneMode());
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalledViaEvent(true);
      setIsStandalone(detectStandaloneMode() || true);
      setDeferredPrompt(null);
    };

    const handleOnline = () => {
      setIsOnline(true);
      setJustReconnected(true);
      window.setTimeout(() => setJustReconnected(false), 4500);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setJustReconnected(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    mediaQuery?.addEventListener?.('change', handleDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      mediaQuery?.removeEventListener?.('change', handleDisplayChange);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalledViaEvent(true);
        setDeferredPrompt(null);
      }
      return outcome;
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const applyUpdate = useCallback(async () => {
    await updateServiceWorker(true);
  }, [updateServiceWorker]);

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false);
    setOfflineReady(false);
  }, [setNeedRefresh, setOfflineReady]);

  const openInstallGuide = useCallback(
    (platform?: PlatformKind) => {
      setInstallGuideInitialPlatform(platform || platformInfo.recommended);
      setInstallGuideOpen(true);
    },
    [platformInfo.recommended]
  );

  const closeInstallGuide = useCallback(() => {
    setInstallGuideOpen(false);
  }, []);

  const isInstalled = isStandalone || installedViaEvent;

  return (
    <PWAContext.Provider
      value={{
        canNativeInstall: Boolean(deferredPrompt) && !isInstalled,
        isInstalled,
        isStandalone,
        isIOS: platformInfo.isIOS,
        isAndroid: platformInfo.isAndroid,
        recommendedPlatform: platformInfo.recommended,
        isOnline,
        justReconnected,
        needRefresh,
        offlineReady,
        promptInstall,
        applyUpdate,
        dismissUpdate,
        installGuideOpen,
        openInstallGuide,
        closeInstallGuide,
        installGuideInitialPlatform,
      }}
    >
      {children}
    </PWAContext.Provider>
  );
}

export function usePWA(): PWAContextValue {
  const ctx = useContext(PWAContext);
  if (!ctx) {
    throw new Error('usePWA must be used within PWAProvider');
  }
  return ctx;
}
