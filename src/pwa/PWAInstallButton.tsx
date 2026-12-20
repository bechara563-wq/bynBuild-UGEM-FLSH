import { CheckCircle2, Download, HelpCircle, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePWA } from './PWAContext';

interface PWAInstallButtonProps {
  variant?: 'hero' | 'nav' | 'dashboard' | 'compact';
  showGuideLink?: boolean;
  className?: string;
}

export function PWAInstallButton({
  variant = 'hero',
  showGuideLink = true,
  className = '',
}: PWAInstallButtonProps) {
  const {
    canNativeInstall,
    isInstalled,
    isIOS,
    promptInstall,
    openInstallGuide,
  } = usePWA();

  const handleClick = async () => {
    if (canNativeInstall) {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') {
        openInstallGuide();
      }
      return;
    }
    if (isIOS) {
      openInstallGuide('ios');
    }
  };

  // Installed state
  if (isInstalled) {
    if (variant === 'nav') {
      return (
        <Link
          to="/install"
          className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D4A2E]/10 dark:bg-[#34D399]/15 text-[#0D4A2E] dark:text-[#34D399] text-xs font-bold whitespace-nowrap shrink-0 ${className}`}
          title="تطبيق U.G.E.M مثبت على جهازك"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>التطبيق مثبت</span>
        </Link>
      );
    }

    return (
      <span
        className={`inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#15803D]/35 bg-[#F2FBF6] dark:bg-[#11261B] text-[#0D4A2E] dark:text-[#34D399] text-xs font-bold whitespace-nowrap shrink-0 ${className}`}
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>التطبيق مثبت</span>
      </span>
    );
  }

  // Genuine installable state (Chromium beforeinstallprompt or iOS Safari Add-to-Home-Screen)
  if (canNativeInstall || isIOS) {
    const baseStyle =
      variant === 'nav'
        ? 'min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-bold'
        : variant === 'compact'
        ? 'min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-bold'
        : 'min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#0D4A2E] to-[#145C3A] hover:from-[#145C3A] hover:to-[#1F7A4C] text-white font-bold text-sm shadow-sm';

    return (
      <div className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
        <button
          type="button"
          onClick={() => void handleClick()}
          className={`inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${baseStyle}`}
        >
          <Smartphone className="h-4 w-4 text-[#FACC15] shrink-0" />
          <span>تنزيل تطبيق U.G.E.M</span>
          <Download className="h-3.5 w-3.5 opacity-85 shrink-0" />
        </button>

        {showGuideLink && variant !== 'nav' && (
          <button
            type="button"
            onClick={() => openInstallGuide()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>كيفية تثبيت التطبيق؟</span>
          </button>
        )}
      </div>
    );
  }

  // Never render a fake download/install button when native install isn't supported.
  // Only expose a helpful link to the interactive guide when requested.
  if (!showGuideLink) {
    return null;
  }

  return (
    <Link
      to="/install"
      className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white/80 dark:bg-[#111D17] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] text-xs font-semibold text-[#0D4A2E] dark:text-[#FEF08A] transition-colors whitespace-nowrap shrink-0 ${className}`}
    >
      <HelpCircle className="h-3.5 w-3.5 text-[#C9971C] dark:text-[#FACC15]" />
      <span>كيفية تثبيت التطبيق؟</span>
    </Link>
  );
}
