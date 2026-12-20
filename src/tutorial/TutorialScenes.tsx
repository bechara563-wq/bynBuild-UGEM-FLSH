import { motion, useReducedMotion } from 'motion/react';
import {
  Bell,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Globe,
  IdCard,
  Lock,
  LogIn,
  Plus,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import { UGEM_BRAND, FIXED_STUDENT_FACULTY } from '../utils/constants';
import { AnimatedPointer } from './AnimatedPointer';
import { MauritanianStudentCharacter } from './MauritanianStudentCharacter';
import { getLivePortalDisplayUrl } from './tutorialData';

interface SceneProps {
  progress: number; // 0..1
  onStartSystem?: () => void;
  onReplayAll?: () => void;
}

function OfficialLogoBadge({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dim =
    size === 'lg'
      ? 'h-24 w-24 sm:h-28 sm:w-28'
      : size === 'md'
      ? 'h-14 w-14 sm:h-16 sm:w-16'
      : 'h-9 w-9';

  return (
    <div
      className={`${dim} rounded-full bg-white p-1.5 border-2 border-[#EAB308] shadow-[0_8px_24px_rgba(13,74,46,0.2)] flex items-center justify-center shrink-0 overflow-hidden`}
    >
      <img
        src={UGEM_BRAND.officialLogoPath}
        alt={`شعار ${UGEM_BRAND.fullNameAr}`}
        className="h-full w-full rounded-full object-contain"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 1: الترحيب                                                            */
/* -------------------------------------------------------------------------- */
function Scene1Welcome({ progress }: SceneProps) {
  const prefersReduced = useReducedMotion();
  const showCharacter = progress >= 0.22;
  const showUiPreview = progress >= 0.48;
  const showTagline = progress >= 0.65;

  return (
    <div className="relative h-full w-full flex flex-col justify-between p-4 sm:p-7 overflow-hidden">
      {/* Subtle Mauritanian tricolor studio bar */}
      <div className="grid grid-cols-12 h-1.5 rounded-full overflow-hidden mb-3" aria-hidden="true">
        <div className="col-span-3 bg-[#DC2626]" />
        <div className="col-span-5 bg-[#FACC15]" />
        <div className="col-span-4 bg-[#15803D]" />
      </div>

      <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        {/* Logo + Title + Tagline */}
        <div className="md:col-span-7 space-y-4 text-center md:text-right">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.78, rotate: -6 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="inline-flex items-center gap-3 rounded-2xl bg-[#F2FBF6] dark:bg-[#11261B] border border-[#0D4A2E]/20 dark:border-[#34D399]/25 px-3.5 py-2"
          >
            <OfficialLogoBadge size="md" />
            <div className="text-right">
              <p className="font-display font-extrabold text-base sm:text-lg text-[#0D4A2E] dark:text-[#34D399]">
                {UGEM_BRAND.shortName}
              </p>
              <p className="text-xs font-semibold text-[#526158] dark:text-[#98AB9F]">
                {UGEM_BRAND.fullNameAr}
              </p>
            </div>
          </motion.div>

          <motion.h3
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="font-display font-extrabold text-xl sm:text-2xl lg:text-3xl text-[#142019] dark:text-[#ECF2EE] leading-snug"
          >
            مرحباً بك في نظام المداومات{' '}
            <span className="text-[#0D4A2E] dark:text-[#FACC15]">{UGEM_BRAND.shortName}</span>
          </motion.h3>

          <motion.div
            initial={false}
            animate={{
              opacity: showTagline ? 1 : 0.35,
              y: showTagline ? 0 : 8,
            }}
            transition={{ duration: 0.45 }}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-[#FEF08A]/70 via-[#FACC15]/40 to-[#FDE047]/30 dark:from-[#272009] dark:to-[#1B1606] border border-[#EAB308]/60 px-4 py-2.5 text-sm sm:text-base font-display font-bold text-[#0D4A2E] dark:text-[#FEF08A]"
          >
            <Sparkles className="h-4 w-4 text-[#C9971C] dark:text-[#FACC15] shrink-0" />
            <span>نظم مداومتك، وتابع نشاطك الطلابي بسهولة</span>
          </motion.div>

          {/* Gradual UI card preview */}
          <motion.div
            initial={false}
            animate={{
              opacity: showUiPreview ? 1 : 0.15,
              y: showUiPreview ? 0 : 14,
              scale: showUiPreview ? 1 : 0.96,
            }}
            transition={{ duration: 0.5 }}
            className="grid grid-cols-3 gap-2.5 pt-2"
          >
            {[
              { label: 'دخول فوري', sub: '+222 الهاتف' },
              { label: 'تسجيل المداومة', sub: 'اعتماد مباشر' },
              { label: 'تذكير ذكي', sub: '24س · 1س · 15د' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] p-2.5 text-right"
              >
                <p className="text-[11px] font-bold text-[#0D4A2E] dark:text-[#34D399]">
                  {item.label}
                </p>
                <p className="text-[10px] font-mono-num text-[#526158] dark:text-[#98AB9F] mt-0.5">
                  {item.sub}
                </p>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Character stage */}
        <motion.div
          initial={false}
          animate={{
            opacity: showCharacter ? 1 : 0.25,
            scale: showCharacter ? 1 : 0.9,
          }}
          transition={{ duration: 0.5 }}
          className="md:col-span-5 flex flex-col items-center justify-center"
        >
          <MauritanianStudentCharacter pose="welcome" className="w-44 h-52 sm:w-52 sm:h-60" />
        </motion.div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 2: الدخول إلى الموقع                                                 */
/* -------------------------------------------------------------------------- */
function Scene2BrowserEntry({ progress }: SceneProps) {
  const prefersReduced = useReducedMotion();
  const realUrl = getLivePortalDisplayUrl();
  const typingProgress = Math.min(1, progress / 0.36);
  const visibleChars = Math.max(8, Math.floor(realUrl.length * typingProgress));
  const typedUrl = realUrl.slice(0, visibleChars);
  const zoomedIn = progress >= 0.42;
  const pointingLogin = progress >= 0.68;

  return (
    <div className="relative h-full w-full p-4 sm:p-6 flex flex-col justify-center">
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : {
                scale: zoomedIn ? 1.03 : 0.98,
                y: zoomedIn ? -2 : 0,
              }
        }
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="relative mx-auto w-full max-w-3xl rounded-2xl border-2 border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] shadow-xl overflow-hidden"
      >
        {/* Browser Chrome */}
        <div className="bg-[#F2EFE6] dark:bg-[#17271F] border-b border-[#E2DDD0] dark:border-[#23382D] px-3 sm:px-4 py-2.5 flex items-center gap-3">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]/75" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#EAB308]/85" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#15803D]/80" />
          </div>

          <div
            dir="ltr"
            className="flex-1 min-w-0 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#0B1310] px-3 py-1.5 flex items-center gap-2 text-xs font-mono-num"
          >
            <Lock className="h-3.5 w-3.5 text-[#15803D] dark:text-[#34D399] shrink-0" />
            <span className="truncate text-[#142019] dark:text-[#ECF2EE]">{typedUrl}</span>
            {progress < 0.38 && (
              <span className="inline-block h-3.5 w-0.5 bg-[#0D4A2E] dark:bg-[#FACC15] animate-pulse" />
            )}
          </div>
          <Globe className="h-4 w-4 text-[#526158] dark:text-[#98AB9F] shrink-0 hidden sm:block" />
        </div>

        {/* Simulated Official Homepage */}
        <div className="relative">
          {/* Yellow Official Top Bar */}
          <div className="bg-gradient-to-l from-[#FDE047] via-[#FACC15] to-[#EAB308] dark:from-[#2C2409] dark:to-[#1B1606] px-4 py-2.5 flex items-center justify-between border-b border-[#C9971C]/50">
            <div className="flex items-center gap-2">
              <OfficialLogoBadge size="sm" />
              <span className="font-display font-bold text-xs sm:text-sm text-[#0D4A2E] dark:text-[#FEF08A]">
                {UGEM_BRAND.systemTitle}
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-3 text-[11px] font-semibold text-[#142019]/80 dark:text-[#FEF08A]/85">
              <span>الرئيسية</span>
              <span>دخول الطالب</span>
              <span>إنشاء حساب</span>
            </div>
          </div>

          {/* Hero Simulation */}
          <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-[#FAF8F2] dark:bg-[#0B1310]">
            <div className="sm:col-span-8 space-y-3">
              <p className="text-[11px] font-bold text-[#0D4A2E] dark:text-[#34D399]">
                {UGEM_BRAND.fullNameAr}
              </p>
              <h4 className="font-display font-extrabold text-base sm:text-lg text-[#C9971C] dark:text-[#FACC15] leading-snug">
                النظام الإلكتروني المتكامل لإدارة المداومة والحضور
              </h4>
              <p className="text-[11px] text-[#526158] dark:text-[#98AB9F]">
                اختر بوابة دخول الطالب للمتابعة والتسجيل في المداومات.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="rounded-lg bg-[#0D4A2E] px-3 py-2 text-[11px] font-semibold text-white">
                  إنشاء حساب طالب جديد
                </span>
                <motion.span
                  animate={
                    pointingLogin
                      ? {
                          scale: [1, 1.05, 1],
                          boxShadow: [
                            '0 0 0 0 rgba(234,179,8,0)',
                            '0 0 0 6px rgba(234,179,8,0.45)',
                            '0 0 0 0 rgba(234,179,8,0)',
                          ],
                        }
                      : undefined
                  }
                  transition={{ duration: 1.2, repeat: Infinity }}
                  className={`rounded-lg border-2 px-3 py-2 text-[11px] font-bold inline-flex items-center gap-1.5 ${
                    pointingLogin
                      ? 'border-[#EAB308] bg-[#FEF9C3] text-[#0D4A2E]'
                      : 'border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] text-[#142019] dark:text-[#ECF2EE]'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>تسجيل دخول الطالب</span>
                </motion.span>
              </div>
            </div>

            <div className="sm:col-span-4 rounded-xl bg-gradient-to-br from-[#0D4A2E] to-[#145C3A] p-4 flex flex-col items-center justify-center text-white text-center gap-2">
              <OfficialLogoBadge size="md" />
              <p className="font-display font-bold text-xs">{UGEM_BRAND.shortName}</p>
            </div>
          </div>

          <AnimatedPointer
            xPercent={pointingLogin ? 38 : zoomedIn ? 55 : 50}
            yPercent={pointingLogin ? 82 : zoomedIn ? 48 : 12}
            clicking={pointingLogin}
            label={pointingLogin ? 'اضغط هنا للدخول' : 'رابط الموقع'}
          />
        </div>
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 3: تسجيل دخول الطالب (دخول حقيقي برقم الهاتف +222 فقط)               */
/* -------------------------------------------------------------------------- */
function Scene3StudentLogin({ progress }: SceneProps) {
  const prefersReduced = useReducedMotion();
  const demoPhone = '20000000';
  const focusPhone = progress >= 0.14;
  const typedCount =
    progress < 0.25 ? 0 : Math.min(demoPhone.length, Math.ceil(((progress - 0.25) / 0.35) * demoPhone.length));
  const typedPhone = demoPhone.slice(0, typedCount);
  const clickingButton = progress >= 0.64 && progress < 0.85;
  const transitioningToDashboard = progress >= 0.85;

  return (
    <div className="relative h-full w-full p-4 sm:p-6 flex items-center justify-center">
      {!transitioningToDashboard ? (
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : {
                  scale: focusPhone && !clickingButton ? 1.04 : 1,
                }
          }
          transition={{ duration: 0.45 }}
          className="relative w-full max-w-2xl rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] shadow-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12"
        >
          {/* Side Brand Panel */}
          <div className="hidden sm:flex sm:col-span-5 bg-gradient-to-b from-[#0D4A2E] to-[#08301D] p-5 flex-col justify-between text-white">
            <OfficialLogoBadge size="md" />
            <div className="space-y-1.5">
              <p className="font-display font-bold text-sm">{UGEM_BRAND.fullNameAr}</p>
              <p className="text-[11px] text-white/80 leading-relaxed">
                دخول سريع ومباشر للطلبة عبر رقم الهاتف الموريتاني المسجل، بدون كلمة مرور معقدة.
              </p>
            </div>
          </div>

          {/* Login Form Mockup */}
          <div className="sm:col-span-7 p-5 sm:p-6 space-y-4">
            <div className="text-center space-y-1.5 pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <h4 className="font-display font-bold text-lg text-[#142019] dark:text-[#ECF2EE]">
                تسجيل دخول الطالب
              </h4>
              <p className="text-[11px] text-[#526158] dark:text-[#98AB9F]">
                أدخل رقم هاتفك الموريتاني المسجل (+222)
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>رقم الهاتف الموريتاني</span>
                <span className="text-[10px] text-[#C9971C] dark:text-[#FACC15]">مثال توضيحي فقط</span>
              </div>

              <motion.div
                animate={{
                  boxShadow: focusPhone
                    ? '0 0 0 3px rgba(234,179,8,0.45)'
                    : '0 0 0 0 rgba(0,0,0,0)',
                }}
                dir="ltr"
                className="flex items-stretch rounded-xl overflow-hidden border-2 border-[#0D4A2E] dark:border-[#34D399]"
              >
                <span className="inline-flex items-center px-3 bg-[#F2EFE6] dark:bg-[#17271F] text-xs font-mono-num font-bold text-[#0D4A2E] dark:text-[#34D399]">
                  +222
                </span>
                <div className="flex-1 bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2.5 text-sm font-mono-num font-bold text-[#142019] dark:text-[#ECF2EE] flex items-center">
                  <span>{typedPhone || '2XXXXXXX'}</span>
                  {progress >= 0.22 && progress < 0.63 && (
                    <span className="inline-block h-4 w-0.5 bg-[#0D4A2E] dark:bg-[#FACC15] mr-0.5 animate-pulse" />
                  )}
                </div>
              </motion.div>
            </div>

            <motion.div
              animate={
                clickingButton
                  ? { scale: [1, 0.97, 1], boxShadow: '0 0 0 5px rgba(250,204,21,0.4)' }
                  : undefined
              }
              transition={{ duration: 0.5 }}
              className="w-full rounded-xl bg-[#0D4A2E] text-white py-2.5 px-4 flex items-center justify-center gap-2 text-xs font-bold"
            >
              <LogIn className="h-4 w-4 text-[#FACC15]" />
              <span>دخول برقم الهاتف</span>
            </motion.div>

            <div className="pt-2 border-t border-[#F0ECE2] dark:border-[#1B2D24] flex items-center justify-between text-[11px] text-[#526158] dark:text-[#98AB9F]">
              <span>طالب جديد؟</span>
              <span className="font-semibold text-[#0D4A2E] dark:text-[#34D399]">
                إنشاء حساب طالب جديد
              </span>
            </div>
          </div>

          <AnimatedPointer
            xPercent={clickingButton ? 36 : 36}
            yPercent={clickingButton ? 71 : 51}
            clicking={clickingButton}
            label={clickingButton ? 'دخول فوري' : 'أدخل 8 أرقام'}
          />
        </motion.div>
      ) : (
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-lg rounded-2xl border-2 border-[#15803D] bg-[#F2FBF6] dark:bg-[#11261B] p-6 text-center space-y-3 shadow-lg"
        >
          <CheckCircle2 className="h-12 w-12 text-[#15803D] dark:text-[#34D399] mx-auto" />
          <h4 className="font-display font-extrabold text-lg text-[#0D4A2E] dark:text-[#ECF2EE]">
            تم التحقق بنجاح! جارٍ فتح لوحة تحكم الطالب...
          </h4>
          <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
            تنتقل مباشرة إلى لوحتك الشخصية دون تعقيد.
          </p>
        </motion.div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 4: التعرف على لوحة الطالب                                            */
/* -------------------------------------------------------------------------- */
function Scene4DashboardTour({ progress }: SceneProps) {
  const activeStep =
    progress < 0.28 ? 0 : progress < 0.54 ? 1 : progress < 0.78 ? 2 : 3;

  const focusCoords = [
    { x: 74, y: 48, label: 'إدارة المداومات' },
    { x: 26, y: 48, label: 'البيانات والكلية الثابتة' },
    { x: 74, y: 80, label: 'التنبيهات والإشعارات' },
    { x: 26, y: 80, label: 'البطاقة الرقمية QR' },
  ][activeStep];

  const cards = [
    {
      id: 0,
      title: 'المداومات (الذاتية والمكلف بها)',
      desc: 'إضافة مداومة جديدة باعتماد فوري، أو تأكيد المناوبات المسندة من الإدارة.',
      icon: Calendar,
      tone: 'border-[#15803D] bg-[#F0FDF4] dark:bg-[#102218]',
      iconColor: 'text-[#15803D] dark:text-[#34D399]',
    },
    {
      id: 1,
      title: 'الملف الشخصي للطالب',
      desc: `الرقم الجامعي والهاتف، والكلية معتمدة تلقائياً: «${FIXED_STUDENT_FACULTY}».`,
      icon: User,
      tone: 'border-[#EAB308] bg-[#FEFCE8] dark:bg-[#1D1A0B]',
      iconColor: 'text-[#C9971C] dark:text-[#FACC15]',
    },
    {
      id: 2,
      title: 'الإشعارات والتنبيهات',
      desc: 'تذكيرات 24 ساعة وساعة و15 دقيقة وإعلانات الاتحاد لحظياً.',
      icon: Bell,
      tone: 'border-[#C9971C] bg-[#FFFBEB] dark:bg-[#1E190C]',
      iconColor: 'text-[#C9971C] dark:text-[#FACC15]',
    },
    {
      id: 3,
      title: 'البطاقة الطلابية الرقمية',
      desc: 'بطاقة رسمية برمز تحقق QR وإمكانية الطباعة والتصدير بصيغة PDF.',
      icon: IdCard,
      tone: 'border-[#0D4A2E] bg-[#F2FBF6] dark:bg-[#11261B]',
      iconColor: 'text-[#0D4A2E] dark:text-[#34D399]',
    },
  ];

  return (
    <div className="relative h-full w-full p-4 sm:p-6 flex flex-col justify-center">
      <div className="relative mx-auto w-full max-w-3xl rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-4 sm:p-5 shadow-lg space-y-4">
        {/* Mini Dashboard Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
          <div className="flex items-center gap-2.5">
            <OfficialLogoBadge size="sm" />
            <div>
              <p className="font-display font-bold text-sm text-[#142019] dark:text-[#ECF2EE]">
                لوحة تحكم الطالب — نموذج توضيحي
              </p>
              <p className="text-[11px] text-[#526158] dark:text-[#98AB9F]">
                {FIXED_STUDENT_FACULTY}
              </p>
            </div>
          </div>
          <span className="rounded-lg bg-[#0D4A2E] px-2.5 py-1 text-[11px] font-semibold text-[#FEF08A]">
            عضوية نشطة
          </span>
        </div>

        {/* 4 Highlightable Feature Modules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {cards.map((card, idx) => {
            const Icon = card.icon;
            const isActive = idx === activeStep;
            return (
              <motion.div
                key={card.id}
                animate={{
                  scale: isActive ? 1.03 : 0.98,
                  opacity: isActive ? 1 : 0.52,
                }}
                transition={{ duration: 0.35 }}
                className={`rounded-xl border-2 p-3.5 transition-colors ${
                  isActive
                    ? `${card.tone} shadow-md`
                    : 'border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2]/60 dark:bg-[#0B1310]/50'
                }`}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <Icon className={`h-4 w-4 ${card.iconColor}`} />
                  <h5 className="font-display font-bold text-xs sm:text-sm text-[#142019] dark:text-[#ECF2EE]">
                    {card.title}
                  </h5>
                </div>
                <p className="text-[11px] text-[#526158] dark:text-[#98AB9F] leading-relaxed">
                  {card.desc}
                </p>
              </motion.div>
            );
          })}
        </div>

        <AnimatedPointer
          variant="arrow"
          xPercent={focusCoords.x}
          yPercent={focusCoords.y}
          label={focusCoords.label}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 5: إضافة المداومة (وفق قواعد النظام الفعلية)                         */
/* -------------------------------------------------------------------------- */
function Scene5AddDutyFlow({ progress }: SceneProps) {
  const step =
    progress < 0.18
      ? 1 // Press "+ إضافة مداومة"
      : progress < 0.38
      ? 2 // Calendar & date selected
      : progress < 0.62
      ? 3 // Shift & capacity/conflict check
      : progress < 0.82
      ? 4 // Click Save & instant confirmation toast
      : 5; // Appears in schedule table

  const pointerPos =
    step === 1
      ? { x: 24, y: 20, label: 'اضغط إضافة مداومة', clicking: true }
      : step === 2
      ? { x: 64, y: 42, label: 'اختر اليوم من التقويم', clicking: true }
      : step === 3
      ? { x: 52, y: 60, label: 'اختر الفترة (08:00 - 12:00)', clicking: true }
      : step === 4
      ? { x: 24, y: 84, label: 'حفظ واعتماد فوري', clicking: true }
      : { x: 50, y: 55, label: 'أُضيفت بنجاح في الجدول', clicking: false };

  return (
    <div className="relative h-full w-full p-4 sm:p-6 flex items-center justify-center">
      <div className="relative mx-auto w-full max-w-3xl rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-4 sm:p-5 shadow-lg space-y-3.5">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
          <div className="flex items-center gap-2">
            <CalendarPlus className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
            <span className="font-display font-bold text-sm">مداوماتي · تسجيل مداومة</span>
          </div>
          <motion.span
            animate={step === 1 ? { scale: [1, 1.08, 1] } : undefined}
            transition={{ duration: 0.7, repeat: step === 1 ? Infinity : 0 }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#15803D] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs"
          >
            <Plus className="h-3.5 w-3.5 text-[#FACC15]" />
            <span>إضافة مداومة</span>
          </motion.span>
        </div>

        {/* Step 2-4: Simulated Add Duty Modal */}
        {step >= 2 && step <= 4 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border-2 border-[#0D4A2E]/35 dark:border-[#34D399]/35 bg-[#FAF8F2] dark:bg-[#0B1310] p-3.5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Day picker */}
              <div
                className={`rounded-lg border p-2.5 transition-colors ${
                  step === 2
                    ? 'border-[#EAB308] bg-[#FEFCE8] dark:bg-[#1B1606]'
                    : 'border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17]'
                }`}
              >
                <p className="text-[10px] font-bold text-[#526158] dark:text-[#98AB9F] mb-1">
                  تاريخ المداومة والتقويم
                </p>
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#0D4A2E] dark:text-[#34D399]">الأربعاء</span>
                  <span className="font-mono-num">2026-12-16</span>
                </div>
              </div>

              {/* Shift picker */}
              <div
                className={`rounded-lg border p-2.5 transition-colors ${
                  step >= 3
                    ? 'border-[#0D4A2E] bg-[#F2FBF6] dark:bg-[#11261B]'
                    : 'border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17]'
                }`}
              >
                <p className="text-[10px] font-bold text-[#526158] dark:text-[#98AB9F] mb-1">
                  الفترة المختارة
                </p>
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>الفترة الصباحية</span>
                  <span className="font-mono-num" dir="ltr">
                    08:00 - 12:00
                  </span>
                </div>
              </div>
            </div>

            {/* Real system rule check banner: capacity max 10 + no overlap */}
            <div className="rounded-lg border border-[#15803D]/35 bg-white dark:bg-[#111D17] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#142019] dark:text-[#ECF2EE]">
                <Users className="h-3.5 w-3.5 text-[#0D4A2E] dark:text-[#34D399]" />
                <span>المسجلون في الفترة: {step >= 4 ? '4' : '3'} / 10</span>
              </span>
              <span className="font-bold text-[#15803D] dark:text-[#34D399]">
                متاح مقاعد · لا يوجد تعارض في التوقيت
              </span>
            </div>

            {/* Action & Success Toast */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {step === 4 ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex-1 rounded-lg bg-[#F2FBF6] dark:bg-[#11261B] border border-[#15803D]/40 px-3 py-2 flex items-center gap-2 text-xs font-bold text-[#0D4A2E] dark:text-[#34D399]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>تم تسجيل واعتماد المداومة تلقائياً بنجاح</span>
                </motion.div>
              ) : (
                <span className="text-[11px] text-[#526158] dark:text-[#98AB9F]">
                  اعتماد تلقائي ومباشر فور الحفظ
                </span>
              )}

              <span className="rounded-lg bg-[#0D4A2E] px-3.5 py-2 text-[11px] font-bold text-white">
                حفظ واعتماد المداومة
              </span>
            </div>
          </motion.div>
        )}

        {/* Step 1 or Step 5: Duty Schedule Table */}
        {(step === 1 || step === 5) && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-2.5"
          >
            {step === 5 && (
              <div className="rounded-xl bg-[#F2FBF6] dark:bg-[#11261B] border border-[#15803D]/45 px-3.5 py-2 flex items-center gap-2 text-xs font-bold text-[#0D4A2E] dark:text-[#34D399]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>ظهرت المداومة الآن في جدولك بحالة «مؤكدة» فوراً!</span>
              </div>
            )}

            <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] overflow-hidden">
              <div className="grid grid-cols-4 bg-[#F2EFE6] dark:bg-[#17271F] px-3 py-2 text-[11px] font-bold text-[#526158] dark:text-[#98AB9F]">
                <span>اليوم والتاريخ</span>
                <span>التوقيت</span>
                <span>السعة</span>
                <span>الحالة</span>
              </div>
              {step === 5 ? (
                <motion.div
                  initial={{ backgroundColor: 'rgba(250, 204, 21, 0.35)' }}
                  animate={{ backgroundColor: 'rgba(250, 204, 21, 0.08)' }}
                  transition={{ duration: 0.9 }}
                  className="grid grid-cols-4 items-center px-3 py-3 text-xs font-semibold border-t border-[#E2DDD0] dark:border-[#23382D]"
                >
                  <span>الأربعاء · 12-16</span>
                  <span className="font-mono-num" dir="ltr">
                    08:00 - 12:00
                  </span>
                  <span className="font-mono-num">4 / 10</span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#15803D] dark:text-[#34D399]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    مؤكدة
                  </span>
                </motion.div>
              ) : (
                <div className="px-3 py-6 text-center text-xs text-[#526158] dark:text-[#98AB9F]">
                  اضغط «إضافة مداومة» لاختيار يوم وتوقيت جديدين
                </div>
              )}
            </div>
          </motion.div>
        )}

        <AnimatedPointer
          xPercent={pointerPos.x}
          yPercent={pointerPos.y}
          clicking={pointerPos.clicking}
          label={pointerPos.label}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 6: متابعة المداومة                                                   */
/* -------------------------------------------------------------------------- */
function Scene6FollowUpAndAlerts({ progress }: SceneProps) {
  const showAlerts = progress >= 0.34;
  const showStatuses = progress >= 0.66;

  return (
    <div className="relative h-full w-full p-4 sm:p-6 flex items-center justify-center">
      <div className="w-full max-w-3xl grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
        {/* Selected Duty & Schedule Card */}
        <div className="md:col-span-7 rounded-2xl border-2 border-[#0D4A2E] dark:border-[#34D399]/60 bg-white dark:bg-[#111D17] p-4 space-y-3 shadow-md">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
            <span className="font-display font-bold text-sm">تفاصيل المداومة المختارة</span>
            <span className="rounded-md bg-[#F2FBF6] dark:bg-[#11261B] px-2 py-0.5 text-[11px] font-bold text-[#15803D] dark:text-[#34D399]">
              مؤكدة
            </span>
          </div>

          <div className="rounded-xl bg-[#FAF8F2] dark:bg-[#0B1310] border border-[#EAB308]/50 p-3 space-y-1.5">
            <p className="font-display font-bold text-sm text-[#142019] dark:text-[#ECF2EE]">
              الأربعاء · <span className="font-mono-num">2026-12-16</span>
            </p>
            <p className="text-xs font-mono-num text-[#526158] dark:text-[#98AB9F] flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#0D4A2E] dark:text-[#34D399]" />
              <span dir="ltr">08:00 — 12:00</span>
            </p>
            <p className="text-[11px] text-[#526158] dark:text-[#98AB9F]">
              المسجلون في الفترة: 4 / 10 طلاب · المقر الجامعي
            </p>
          </div>

          {/* Status Guide */}
          <motion.div
            initial={false}
            animate={{ opacity: showStatuses ? 1 : 0.35, y: showStatuses ? 0 : 6 }}
            className="space-y-1.5 pt-1"
          >
            <p className="text-[11px] font-bold text-[#526158] dark:text-[#98AB9F]">
              دليل حالات المداومة:
            </p>
            <div className="grid grid-cols-3 gap-2 text-[11px] font-bold">
              <div className="rounded-lg bg-[#F2FBF6] dark:bg-[#11261B] text-[#15803D] dark:text-[#34D399] px-2 py-1.5 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>مؤكدة</span>
              </div>
              <div className="rounded-lg bg-[#FEFCE8] dark:bg-[#272009] text-[#A16207] dark:text-[#FACC15] px-2 py-1.5 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>انتظار</span>
              </div>
              <div className="rounded-lg bg-[#FEF2F2] dark:bg-[#2A1215] text-[#B91C1C] dark:text-[#F87171] px-2 py-1.5 flex items-center gap-1">
                <XCircle className="h-3.5 w-3.5 shrink-0" />
                <span>ملغاة</span>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Notifications & Background Reminders Card */}
        <motion.div
          initial={false}
          animate={{ opacity: showAlerts ? 1 : 0.4, scale: showAlerts ? 1 : 0.97 }}
          transition={{ duration: 0.4 }}
          className="md:col-span-5 rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-4 flex flex-col justify-between space-y-3 shadow-md"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#C9971C] dark:text-[#FACC15]" />
              <span className="font-display font-bold text-sm">التنبيهات التلقائية</span>
            </div>
            <span className="h-5 min-w-[20px] rounded-full bg-[#B91C1C] px-1.5 text-[10px] font-bold font-mono-num text-white flex items-center justify-center">
              3
            </span>
          </div>

          <div className="space-y-2 text-[11px]">
            {[
              { time: 'قبل 24 ساعة', note: 'تذكير مبكر بموعد المداومة' },
              { time: 'قبل 1 ساعة', note: 'استعداد قبل بدء الفترة' },
              { time: 'قبل 15 دقيقة', note: 'تنبيه أخير للحضور بالموعد' },
            ].map((alert, idx) => (
              <motion.div
                key={alert.time}
                initial={false}
                animate={{ opacity: showAlerts ? 1 : 0.45, x: showAlerts ? 0 : -6 }}
                transition={{ delay: idx * 0.1 }}
                className="rounded-lg border border-[#EAB308]/40 bg-[#FEFCE8]/70 dark:bg-[#1D1A0B] px-2.5 py-2"
              >
                <p className="font-bold text-[#0D4A2E] dark:text-[#FACC15]">{alert.time}</p>
                <p className="text-[#526158] dark:text-[#98AB9F]">{alert.note}</p>
              </motion.div>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#526158] dark:text-[#98AB9F]">
            <QrCode className="h-3.5 w-3.5 text-[#0D4A2E] dark:text-[#34D399]" />
            <span>إشعارات الخلفية تصل حتى بعد إغلاق المتصفح</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 7: النهاية                                                           */
/* -------------------------------------------------------------------------- */
function Scene7Finale({ onStartSystem, onReplayAll }: SceneProps) {
  return (
    <div className="relative h-full w-full p-5 sm:p-8 flex flex-col items-center justify-center text-center">
      <div className="max-w-xl w-full flex flex-col items-center space-y-4">
        <div className="flex items-center justify-center gap-4 sm:gap-6">
          <MauritanianStudentCharacter pose="celebrating" className="w-28 h-34 sm:w-36 sm:h-44" />
          <div className="flex flex-col items-center gap-2">
            <OfficialLogoBadge size="lg" />
            <span className="font-display font-extrabold text-sm text-[#0D4A2E] dark:text-[#FACC15]">
              {UGEM_BRAND.shortName}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display font-extrabold text-2xl sm:text-3xl text-[#142019] dark:text-[#ECF2EE]">
            أنت الآن جاهز!
          </h3>
          <p className="font-display font-bold text-base sm:text-lg text-[#0D4A2E] dark:text-[#FACC15]">
            معاً من أجل جامعة أفضل
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {onStartSystem && (
            <button
              type="button"
              onClick={onStartSystem}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-3 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] dark:bg-[#1F7A4C] dark:hover:bg-[#258D58] text-white font-display font-bold text-sm sm:text-base shadow-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-5 w-5 text-[#FACC15]" />
              <span>ابدأ استخدام النظام</span>
            </button>
          )}

          {onReplayAll && (
            <button
              type="button"
              onClick={onReplayAll}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-xl border-2 border-[#EAB308] bg-white dark:bg-[#111D17] hover:bg-[#FEFCE8] dark:hover:bg-[#1D1A0B] text-[#142019] dark:text-[#FEF08A] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              <span>إعادة مشاهدة الشرح</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function TutorialSceneRenderer({
  sceneId,
  progress,
  onStartSystem,
  onReplayAll,
}: SceneProps & { sceneId: number }) {
  switch (sceneId) {
    case 1:
      return <Scene1Welcome progress={progress} />;
    case 2:
      return <Scene2BrowserEntry progress={progress} />;
    case 3:
      return <Scene3StudentLogin progress={progress} />;
    case 4:
      return <Scene4DashboardTour progress={progress} />;
    case 5:
      return <Scene5AddDutyFlow progress={progress} />;
    case 6:
      return <Scene6FollowUpAndAlerts progress={progress} />;
    case 7:
    default:
      return (
        <Scene7Finale
          progress={progress}
          onStartSystem={onStartSystem}
          onReplayAll={onReplayAll}
        />
      );
  }
}
