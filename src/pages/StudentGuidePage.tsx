import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, PlayCircle, RotateCcw, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { PublicLayout } from '../layouts/PublicLayout';
import { StudentTutorialPlayer } from '../tutorial/StudentTutorialPlayer';
import { TUTORIAL_SCENES } from '../tutorial/tutorialData';
import { resetTutorialProgress, saveTutorialProgress } from '../tutorial/tutorialStorage';
import { UGEM_BRAND } from '../utils/constants';

export function StudentGuidePage() {
  const navigate = useNavigate();
  const { studentToken } = useAuth();
  const [playerInstanceKey, setPlayerInstanceKey] = useState(0);

  const handleStartSystem = () => {
    saveTutorialProgress({ completed: true });
    navigate(studentToken ? '/dashboard/student' : '/student/login');
  };

  const handleSkipToSystem = () => {
    saveTutorialProgress({ skipped: true });
    navigate(studentToken ? '/dashboard/student' : '/student/login');
  };

  const handleReplayFull = () => {
    resetTutorialProgress();
    setPlayerInstanceKey((k) => k + 1);
  };

  const content = (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl border border-[#EAB308]/55 dark:border-[#C9971C]/45 bg-white dark:bg-[#111D17] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#0D4A2E] dark:text-[#34D399]">
            <PlayCircle className="h-4 w-4 text-[#C9971C] dark:text-[#FACC15]" />
            <span>{UGEM_BRAND.fullNameAr} · دليل الطالب التفاعلي</span>
          </div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#142019] dark:text-[#ECF2EE]">
            كيف تستخدم نظام المداومات {UGEM_BRAND.shortName}؟
          </h1>
          <p className="text-xs sm:text-sm text-[#526158] dark:text-[#98AB9F] max-w-2xl leading-relaxed">
            شرح متحرك وتفاعلي بالصوت والنص العربي يوضح لك خطوة بخطوة كيفية فتح الموقع، تسجيل الدخول برقم الهاتف الموريتاني، التعرف على لوحة الطالب، وإضافة ومتابعة مداوماتك.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleReplayFull}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-[#EAB308]/70 bg-[#FEFCE8] dark:bg-[#1D1A0B] hover:bg-[#FEF08A]/70 text-xs font-bold text-[#0D4A2E] dark:text-[#FEF08A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            <span>إعادة الشرح الكامل</span>
          </button>

          <button
            type="button"
            onClick={handleStartSystem}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="h-4 w-4 text-[#FACC15]" />
            <span>{studentToken ? 'الانتقال إلى لوحة الطالب' : 'ابدأ استخدام النظام'}</span>
            <ArrowLeft className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Main Animated Player */}
      <StudentTutorialPlayer
        key={playerInstanceKey}
        autoPlay
        onSkip={handleSkipToSystem}
        onStartSystem={handleStartSystem}
      />

      {/* Quick Chapter Summary Grid */}
      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
          <h2 className="font-display font-bold text-base sm:text-lg text-[#142019] dark:text-[#ECF2EE]">
            محتويات الدليل المتحرك (7 مشاهد تعليمية)
          </h2>
          {!studentToken && (
            <Link
              to="/student/register"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D4A2E] dark:text-[#34D399] hover:underline"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>طالب جديد؟ أنشئ حسابك الآن</span>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {TUTORIAL_SCENES.map((scene) => (
            <div
              key={scene.id}
              className="rounded-xl border border-[#EDE9DF] dark:border-[#1E3127] bg-[#FAF8F2]/70 dark:bg-[#0B1310]/60 p-3.5 space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#0D4A2E] text-[11px] font-mono-num font-bold text-[#FACC15] shrink-0">
                  {scene.id}
                </span>
                <h3 className="font-display font-bold text-xs sm:text-sm text-[#142019] dark:text-[#ECF2EE]">
                  {scene.chapterLabel}
                </h3>
              </div>
              <p className="text-[11px] text-[#526158] dark:text-[#98AB9F] leading-relaxed">
                {scene.subtitle}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );

  if (studentToken) {
    return (
      <DashboardLayout role="student" pageTitle="دليل الطالب التفاعلي">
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
