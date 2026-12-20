import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Download, CheckCircle2 } from 'lucide-react';
import { usePWA } from '../pwa/PWAContext';
import { UGEM_BRAND } from '../utils/constants';

const SPLASH_SESSION_KEY = 'ugem_pwa_splash_shown_v1';

interface WelcomeSplashScreenProps {
  onFinish?: () => void;
  durationMs?: number;
}

export function WelcomeSplashScreen({
  onFinish,
  durationMs = 1500,
}: WelcomeSplashScreenProps) {
  const prefersReduced = useReducedMotion();
  const { canNativeInstall, isInstalled, isIOS, promptInstall, openInstallGuide } = usePWA();

  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!visible) return;
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ignore storage failures cleanly
    }

    const effectiveDuration = prefersReduced ? 450 : durationMs;
    const timer = window.setTimeout(() => {
      setVisible(false);
      onFinish?.();
    }, effectiveDuration);
    return () => window.clearTimeout(timer);
  }, [visible, durationMs, prefersReduced, onFinish]);

  const handleDismissNow = () => {
    setVisible(false);
    onFinish?.();
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="ugem-welcome-splash"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35, ease: 'easeOut' } }}
          dir="rtl"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#FAF8F2] via-[#FFFFFF] to-[#F2EFE6] dark:from-[#0B1310] dark:via-[#111D17] dark:to-[#08100C] text-[#142019] dark:text-[#ECF2EE] px-6"
        >
          {/* Subtle Mauritanian tricolor top stripe */}
          <div className="fixed top-0 inset-x-0 grid grid-cols-12 h-1.5" aria-hidden="true">
            <div className="col-span-3 bg-[#DC2626]" />
            <div className="col-span-5 bg-[#FACC15]" />
            <div className="col-span-4 bg-[#15803D]" />
          </div>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center max-w-md space-y-4"
          >
            <div className="relative h-28 w-28 sm:h-32 sm:w-32 rounded-full bg-white p-2 border-2 border-[#EAB308] shadow-[0_14px_38px_rgba(13,74,46,0.2)] flex items-center justify-center">
              <img
                src={UGEM_BRAND.officialLogoPath}
                alt="شعار U.G.E.M الرسمي"
                className="h-full w-full rounded-full object-contain"
              />
            </div>

            <div className="space-y-1.5">
              <p className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0D4A2E] dark:text-[#FACC15]">
                U.G.E.M | FLSH
              </p>
              <h1 className="font-display font-bold text-lg sm:text-xl text-[#142019] dark:text-[#ECF2EE]">
                الاتحاد العام للطلاب الموريتانيين
              </h1>
              <p className="text-sm font-semibold text-[#C9971C] dark:text-[#FEF08A]">
                قسم كلية الآداب والعلوم الإنسانية
              </p>
            </div>

            {/* Subtle loading progress bar */}
            <div className="w-44 h-1.5 rounded-full bg-[#E2DDD0] dark:bg-[#23382D] overflow-hidden">
              <motion.div
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: (prefersReduced ? 450 : durationMs) / 1000, ease: 'easeInOut' }}
                className="h-full bg-gradient-to-l from-[#15803D] via-[#0D4A2E] to-[#EAB308]"
              />
            </div>

            {/* Install action ONLY if genuinely installable / iOS / installed */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              {isInstalled ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] dark:text-[#34D399]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>تطبيق U.G.E.M | FLSH مثبت ويعمل بوضع مستقل</span>
                </span>
              ) : canNativeInstall ? (
                <button
                  type="button"
                  onClick={() => void promptInstall()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white px-4 py-2 text-xs font-bold shadow-md cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4 text-[#FACC15]" />
                  <span>تنزيل تطبيق U.G.E.M</span>
                </button>
              ) : isIOS ? (
                <button
                  type="button"
                  onClick={() => {
                    handleDismissNow();
                    openInstallGuide('ios');
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white px-4 py-2 text-xs font-bold shadow-md cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4 text-[#FACC15]" />
                  <span>تنزيل تطبيق U.G.E.M</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleDismissNow}
                className="text-xs font-semibold text-[#526158] dark:text-[#98AB9F] hover:text-[#0D4A2E] dark:hover:text-white px-3 py-1.5 cursor-pointer"
              >
                متابعة للدخول
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default WelcomeSplashScreen;
