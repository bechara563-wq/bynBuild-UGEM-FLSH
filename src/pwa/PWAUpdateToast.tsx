import { RefreshCw, X } from 'lucide-react';
import { usePWA } from './PWAContext';

export function PWAUpdateToast() {
  const { needRefresh, applyUpdate, dismissUpdate } = usePWA();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      dir="rtl"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[400px] z-50 rounded-2xl border-2 border-[#EAB308] bg-[#0D4A2E] text-white shadow-2xl p-4 flex items-start justify-between gap-3"
    >
      <div className="space-y-2 flex-1">
        <div className="flex items-center gap-2">
          <RefreshCw className="h-4 w-4 text-[#FACC15] shrink-0" />
          <p className="font-display font-bold text-sm text-[#FEF08A]">
            يتوفر تحديث جديد لتطبيق U.G.E.M | FLSH
          </p>
        </div>
        <p className="text-xs text-white/85 leading-relaxed">
          اضغط للتحديث إلى أحدث نسخة مع الحفاظ الكامل على جلستك وبياناتك.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => void applyUpdate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] text-[#0D4A2E] px-3.5 py-2 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>تحديث التطبيق الآن</span>
          </button>
          <button
            type="button"
            onClick={dismissUpdate}
            className="rounded-xl border border-white/25 hover:bg-white/10 px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            لاحقاً
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={dismissUpdate}
        aria-label="إغلاق إشعار التحديث"
        className="h-7 w-7 rounded-lg hover:bg-white/15 inline-flex items-center justify-center shrink-0 cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
