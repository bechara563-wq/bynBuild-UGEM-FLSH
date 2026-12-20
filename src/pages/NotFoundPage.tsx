import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { PublicLayout } from '../layouts/PublicLayout';

export function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-5">
        <div className="flex justify-center">
          <AnimatedLogo size="lg" animated />
        </div>
        <p className="font-mono-num text-4xl font-bold text-[#0D4A2E] dark:text-[#34D399]">404</p>
        <h1 className="font-display font-bold text-2xl">الصفحة غير موجودة</h1>
        <p className="text-sm text-[#526158] dark:text-[#98AB9F]">
          تعذر العثور على المسار المطلوب داخل نظام إدارة المداومة.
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
