import { Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePWA } from './PWAContext';

export function OfflineStatusBanner() {
  const { isOnline, justReconnected } = usePWA();

  if (isOnline && !justReconnected) return null;

  if (justReconnected) {
    return (
      <div
        role="status"
        dir="rtl"
        className="fixed bottom-4 left-4 z-50 rounded-xl border border-[#15803D]/50 bg-[#0D4A2E] text-white px-4 py-2.5 shadow-xl flex items-center gap-2 text-xs font-bold"
      >
        <Wifi className="h-4 w-4 text-[#FACC15] shrink-0" />
        <span>تمت استعادة الاتصال بالإنترنت بنجاح.</span>
      </div>
    );
  }

  return (
    <div
      role="alert"
      dir="rtl"
      className="sticky top-0 z-50 border-b border-[#B91C1C]/40 bg-[#991B1B] text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="h-4 w-4 text-[#FDE047] shrink-0" />
        <span className="font-semibold">
          انقطع الاتصال بالإنترنت — وضع التصفح دون اتصال: لا يتم عرض بيانات حية ولا يمكن تسجيل أو اعتماد مداومات إلا بعد عودة الشبكة.
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Link
          to="/offline"
          className="underline font-bold text-[#FEF08A] hover:text-white whitespace-nowrap"
        >
          تفاصيل الاتصال
        </Link>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 font-bold cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="h-3 w-3" />
          <span>إعادة المحاولة</span>
        </button>
      </div>
    </div>
  );
}
