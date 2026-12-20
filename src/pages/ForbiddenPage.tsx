import { Link } from 'react-router-dom';
import { ShieldAlert, Home } from 'lucide-react';
import { PublicLayout } from '../layouts/PublicLayout';

export function ForbiddenPage() {
  return (
    <PublicLayout>
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-5">
        <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-[#B91C1C]/10 text-[#B91C1C] dark:text-[#F87171]">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <p className="font-mono-num text-4xl font-bold text-[#B91C1C] dark:text-[#F87171]">403</p>
        <h1 className="font-display font-bold text-2xl">منع الوصول</h1>
        <p className="text-sm text-[#526158] dark:text-[#98AB9F]">
          ليس لديك الصلاحية المطلوبة للوصول إلى هذه الصفحة أو تنفيذ هذا الإجراء.
        </p>
        <Link
          to="/"
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0D4A2E] text-white text-sm font-semibold hover:bg-[#145C3A] transition-colors"
        >
          <Home className="h-4 w-4" />
          <span>العودة إلى الصفحة الرئيسية</span>
        </Link>
      </div>
    </PublicLayout>
  );
}
