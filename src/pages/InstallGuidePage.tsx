import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Smartphone } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { PublicLayout } from '../layouts/PublicLayout';
import { InstallGuidePlayer } from '../pwa/InstallGuidePlayer';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { usePWA } from '../pwa/PWAContext';
import { UGEM_BRAND } from '../utils/constants';

export function InstallGuidePage() {
  const { studentToken } = useAuth();
  const { isInstalled } = usePWA();

  const content = (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#EAB308]/55 dark:border-[#C9971C]/45 bg-white dark:bg-[#111D17] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#0D4A2E] dark:text-[#34D399]">
            <Smartphone className="h-4 w-4 text-[#C9971C] dark:text-[#FACC15]" />
            <span>U.G.E.M | FLSH · تطبيق الويب التقدمي (PWA)</span>
          </div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#142019] dark:text-[#ECF2EE]">
            كيفية تثبيت التطبيق على جهازك؟
          </h1>
          <p className="text-xs sm:text-sm text-[#526158] dark:text-[#98AB9F] max-w-2xl leading-relaxed">
            ثبّت تطبيق <strong>{UGEM_BRAND.shortName} | FLSH</strong> للوصول السريع من الشاشة الرئيسية بواجهة تطبيق مستقلة على Android وiPhone وiPad والكمبيوتر.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PWAInstallButton variant="hero" showGuideLink={false} />
          <Link
            to={studentToken ? '/dashboard/student' : '/student/login'}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] text-xs font-bold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] whitespace-nowrap shrink-0"
          >
            <span>{studentToken ? 'العودة إلى لوحة الطالب' : 'تسجيل دخول الطالب'}</span>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {isInstalled && (
        <div className="rounded-xl border border-[#15803D]/35 bg-[#F2FBF6] dark:bg-[#11261B] p-4 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[#0D4A2E] dark:text-[#34D399]">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>التطبيق مثبت ويعمل حالياً بوضع مستقل على جهازك.</span>
        </div>
      )}

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 sm:p-6">
        <InstallGuidePlayer />
      </section>
    </div>
  );

  if (studentToken) {
    return (
      <DashboardLayout role="student" pageTitle="كيفية تثبيت التطبيق">
        {content}
      </DashboardLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {content}
      </div>
    </PublicLayout>
  );
}
