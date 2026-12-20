import { useEffect } from 'react';
import { Smartphone, X } from 'lucide-react';
import { InstallGuidePlayer } from './InstallGuidePlayer';
import { usePWA } from './PWAContext';

export function InstallGuideModal() {
  const { installGuideOpen, closeInstallGuide, installGuideInitialPlatform } = usePWA();

  useEffect(() => {
    if (!installGuideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeInstallGuide();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [installGuideOpen, closeInstallGuide]);

  if (!installGuideOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="كيفية تثبيت تطبيق U.G.E.M"
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-3xl rounded-2xl border-2 border-[#EAB308]/60 bg-white dark:bg-[#111D17] shadow-2xl overflow-hidden my-auto">
        <div className="bg-gradient-to-l from-[#0D4A2E] to-[#145C3A] text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-[#FACC15]" />
            <div>
              <h2 className="font-display font-extrabold text-base text-[#FEF08A]">
                كيفية تثبيت تطبيق U.G.E.M | FLSH؟
              </h2>
              <p className="text-[11px] text-white/80">
                دليل تفاعلي للتثبيت على Android وiPhone وiPad والكمبيوتر
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeInstallGuide}
            aria-label="إغلاق دليل التثبيت"
            className="h-8 w-8 rounded-lg bg-white/15 hover:bg-white/25 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          <InstallGuidePlayer initialPlatform={installGuideInitialPlatform} />
        </div>
      </div>
    </div>
  );
}
