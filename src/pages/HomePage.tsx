import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, type Variants } from 'motion/react';
import { ArrowLeft, CalendarCheck, Crown, Lock, Megaphone, PlayCircle, ShieldCheck, UserPlus } from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { AssetNotice } from '../components/AssetNotice';
import { useAuth } from '../contexts/AuthContext';
import { PublicLayout } from '../layouts/PublicLayout';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { StudentTutorialModal } from '../tutorial/StudentTutorialModal';
import { UGEM_BRAND } from '../utils/constants';

const MotionLink = motion.create(Link);

const HERO_CONTAINER_VARIANTS: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.09,
      delayChildren: 0.04,
    },
  },
};

const HERO_TEXT_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.55,
      ease: [0.16, 1, 0.3, 1],
    },
  },
};

const HERO_BUTTON_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 16, scale: 0.94 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 280,
      damping: 22,
    },
  },
};

interface PublicAnnouncement {
  id: number;
  title: string;
  content: string;
  publishedAt: string;
  authorName: string | null;
}

export function HomePage() {
  const navigate = useNavigate();
  const { studentToken } = useAuth();
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [announcements, setAnnouncements] = useState<PublicAnnouncement[]>([]);
  const [tutorialOpen, setTutorialOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/announcements')
      .then((res) => (res.ok ? res.json() : { announcements: [] }))
      .then((json) => {
        if (active && Array.isArray(json.announcements)) {
          setAnnouncements(json.announcements.slice(0, 3));
        }
      })
      .catch(() => {
        // Silent fallback if no announcements
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
        <AssetNotice />

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <motion.div
            variants={HERO_CONTAINER_VARIANTS}
            initial="hidden"
            animate="visible"
            className="lg:col-span-7 flex flex-col justify-center space-y-6 py-2"
          >
            <motion.div variants={HERO_TEXT_VARIANTS} className="space-y-4">
              <motion.p
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#0D4A2E] dark:text-[#34D399]"
              >
                <motion.span
                  aria-hidden="true"
                  animate={{ scaleX: [1, 1.35, 1], opacity: [0.85, 1, 0.85] }}
                  transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="inline-block h-1 w-6 rounded-full bg-gradient-to-l from-[#EAB308] to-[#0D4A2E] dark:to-[#34D399] origin-right"
                />
                <span>الاتحاد العام للطلاب الموريتانيين</span>
              </motion.p>
              <motion.h1
                variants={HERO_TEXT_VARIANTS}
                className="font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl leading-tight text-[#EAB308] dark:text-[#FACC15] drop-shadow-[0_1px_1px_rgba(20,32,25,0.15)]"
                style={{ textWrap: 'balance' }}
              >
                النظام الإلكتروني المتكامل لإدارة المداومة والحضور
              </motion.h1>
              <motion.p
                variants={HERO_TEXT_VARIANTS}
                className="text-base sm:text-lg text-[#526158] dark:text-[#98AB9F] leading-relaxed max-w-2xl"
              >
                منصة موحدة لتنظيم جداول المداومة الأسبوعية والشهرية، وتأكيد حضور الطلبة المكلفين، ومتابعة الأعذار وطلبات التبديل، وإصدار البطاقات الرقمية والتقارير الرسمية.
              </motion.p>
            </motion.div>

            <motion.div
              variants={HERO_CONTAINER_VARIANTS}
              className="flex flex-wrap items-center gap-3 pt-2"
            >
              <MotionLink
                to="/student/register"
                variants={HERO_BUTTON_VARIANTS}
                whileHover={{
                  scale: 1.035,
                  y: -3,
                  boxShadow: '0 14px 28px -8px rgba(13, 74, 46, 0.5)',
                }}
                whileTap={{ scale: 0.97 }}
                className="relative overflow-hidden inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-l from-[#0D4A2E] via-[#12623D] to-[#0D4A2E] hover:from-[#145C3A] hover:to-[#1F7A4C] dark:from-[#1F7A4C] dark:via-[#28995F] dark:to-[#1F7A4C] text-white font-semibold text-sm shadow-[0_8px_20px_-6px_rgba(13,74,46,0.45)] transition-colors whitespace-nowrap shrink-0"
              >
                <motion.span
                  aria-hidden="true"
                  initial={{ x: '-140%' }}
                  animate={{ x: '240%' }}
                  transition={{
                    duration: 1.5,
                    repeat: Infinity,
                    repeatDelay: 3.2,
                    ease: 'easeInOut',
                  }}
                  className="pointer-events-none absolute inset-y-0 w-16 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                />
                <motion.span
                  animate={{ rotate: [0, -8, 8, 0] }}
                  transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 4.2, ease: 'easeInOut' }}
                  className="relative inline-flex items-center"
                >
                  <UserPlus className="h-4 w-4 text-[#FACC15]" />
                </motion.span>
                <span className="relative">إنشاء حساب طالب جديد</span>
              </MotionLink>

              <MotionLink
                to="/student/login"
                variants={HERO_BUTTON_VARIANTS}
                whileHover={{
                  scale: 1.035,
                  y: -3,
                  boxShadow: '0 14px 26px -10px rgba(13, 74, 46, 0.28)',
                }}
                whileTap={{ scale: 0.97 }}
                className="relative overflow-hidden inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border border-[#0D4A2E]/25 dark:border-[#34D399]/30 bg-white dark:bg-[#111D17] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] text-[#142019] dark:text-[#ECF2EE] font-semibold text-sm shadow-[0_6px_16px_-8px_rgba(20,32,25,0.18)] transition-colors whitespace-nowrap shrink-0"
              >
                <motion.span
                  aria-hidden="true"
                  initial={{ x: '-140%' }}
                  animate={{ x: '240%' }}
                  transition={{
                    duration: 1.7,
                    repeat: Infinity,
                    repeatDelay: 4.0,
                    ease: 'easeInOut',
                  }}
                  className="pointer-events-none absolute inset-y-0 w-14 -skew-x-12 bg-gradient-to-r from-transparent via-[#0D4A2E]/10 dark:via-[#34D399]/15 to-transparent"
                />
                <span className="relative">تسجيل دخول الطالب</span>
                <motion.span
                  animate={{ x: [0, -4, 0] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative inline-flex items-center"
                >
                  <ArrowLeft className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
                </motion.span>
              </MotionLink>

              <MotionLink
                to="/admin/login"
                variants={HERO_BUTTON_VARIANTS}
                whileHover={{
                  scale: 1.04,
                  y: -3,
                  boxShadow: '0 16px 32px -6px rgba(201, 151, 28, 0.85)',
                }}
                whileTap={{ scale: 0.97 }}
                className="relative overflow-hidden inline-flex items-center justify-center gap-2.5 min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#FDE047] via-[#FACC15] to-[#E0B034] hover:from-[#FEF08A] hover:via-[#FDE047] hover:to-[#FACC15] text-[#0B2E1C] border border-[#B4820C]/60 shadow-[0_8px_22px_-6px_rgba(201,151,28,0.65)] ring-1 ring-inset ring-white/50 dark:from-[#E0B034] dark:via-[#FACC15] dark:to-[#CA8A04] dark:text-[#091F13] dark:border-[#FEF08A]/50 font-bold text-sm transition-colors whitespace-nowrap shrink-0"
              >
                <motion.span
                  aria-hidden="true"
                  initial={{ x: '-140%' }}
                  animate={{ x: '240%' }}
                  transition={{
                    duration: 1.4,
                    repeat: Infinity,
                    repeatDelay: 2.6,
                    ease: 'easeInOut',
                  }}
                  className="pointer-events-none absolute inset-y-0 w-16 -skew-x-12 bg-gradient-to-r from-transparent via-white/50 to-transparent"
                />
                <motion.span
                  animate={{ rotate: [0, -7, 7, 0], scale: [1, 1.08, 1] }}
                  transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 3.1, ease: 'easeInOut' }}
                  className="relative inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0D4A2E] text-[#FACC15] shadow-xs"
                >
                  <Crown className="h-3.5 w-3.5" />
                </motion.span>
                <span className="relative">دخول الرئيس والمسؤولين</span>
                <Lock className="relative h-3.5 w-3.5 opacity-80" />
              </MotionLink>

              <motion.button
                type="button"
                onClick={() => setTutorialOpen(true)}
                variants={HERO_BUTTON_VARIANTS}
                whileHover={{
                  scale: 1.04,
                  y: -3,
                  boxShadow: '0 14px 28px -8px rgba(234, 179, 8, 0.55)',
                }}
                whileTap={{ scale: 0.97 }}
                className="relative overflow-hidden inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#FEFCE8] dark:bg-[#1D1A0B] border border-[#EAB308]/75 text-[#0D4A2E] dark:text-[#FACC15] hover:bg-[#FEF08A]/75 dark:hover:bg-[#2A250E] shadow-[0_6px_18px_-6px_rgba(234,179,8,0.45)] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="relative inline-flex items-center justify-center h-6 w-6">
                  <motion.span
                    aria-hidden="true"
                    animate={{ scale: [1, 1.32, 1], opacity: [0.5, 0.1, 0.5] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute inset-0 rounded-full bg-[#EAB308]/40 dark:bg-[#FACC15]/30"
                  />
                  <motion.span
                    animate={{ scale: [1, 1.1, 1] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="relative inline-flex items-center justify-center"
                  >
                    <PlayCircle className="h-5 w-5 text-[#C9971C] dark:text-[#FACC15]" />
                  </motion.span>
                </span>
                <span>كيف أستخدم النظام؟</span>
              </motion.button>
            </motion.div>

            <motion.div
              variants={HERO_TEXT_VARIANTS}
              className="pt-4 border-t border-[#E2DDD0] dark:border-[#23382D] flex flex-wrap items-center gap-x-4 gap-y-2.5 text-xs text-[#526158] dark:text-[#98AB9F]"
            >
              <PWAInstallButton variant="compact" />
              <Link
                to="/guide"
                className="font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline"
              >
                دليل الطالب المتحرك
              </Link>
              <span aria-hidden="true">·</span>
              <Link to="/student/register" className="font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline">
                تفعيل فوري لحسابات الطلبة
              </Link>
              <span aria-hidden="true">·</span>
              <Link to="/admin/login" className="font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline">
                إدارة الصلاحيات والمسؤولين
              </Link>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden flex flex-col justify-between"
          >
            {!heroImgFailed ? (
              <div className="relative h-80 sm:h-96 lg:h-full min-h-[380px] w-full">
                <img
                  src={UGEM_BRAND.heroImagePath}
                  alt={`طلبة ${UGEM_BRAND.fullNameAr} أمام الحرم الجامعي`}
                  referrerPolicy="no-referrer"
                  onError={() => {
                    console.error(`[U.G.E.M Hero] تعذر تحميل الصورة: ${UGEM_BRAND.heroImagePath}`);
                    setHeroImgFailed(true);
                  }}
                  className="h-full w-full object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D4A2E]/95 via-[#0D4A2E]/35 to-transparent flex items-end p-6">
                  <div className="flex items-center gap-4 text-white">
                    <AnimatedLogo size="md" animated />
                    <div>
                      <p className="font-display font-bold text-lg">{UGEM_BRAND.shortName} FLSH</p>
                      <p className="text-xs text-white/90">الاتحاد العام للطلاب الموريتانيين</p>
                      <p className="text-xs font-semibold text-[#FACC15] mt-0.5">
                        قسم كلية الآداب والعلوم الإنسانية
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="relative flex-1 min-h-[360px] p-8 flex flex-col items-center justify-center text-center bg-gradient-to-br from-[#0D4A2E] via-[#135C39] to-[#0A3822] text-white">
                <AnimatedLogo size="xl" animated />
                <div className="mt-6 space-y-2 max-w-sm">
                  <h2 className="font-display font-bold text-xl">{UGEM_BRAND.fullNameAr}</h2>
                  <p className="text-sm text-white/80 leading-relaxed">
                    بوابة تنظيم المداومة والالتزام الطلابي — الشعار الرسمي المعتمد في النظام.
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-2">
            <UserPlus className="h-5 w-5 text-[#0D4A2E] dark:text-[#34D399]" />
            <h3 className="font-display font-bold text-base">تسجيل ذاتي فوري</h3>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F] leading-relaxed">
              ينشئ الطالب حسابه برقم الهاتف الموريتاني والرقم الجامعي مع تفعيل فوري دون انتظار موافقة.
            </p>
          </div>

          <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-2">
            <CalendarCheck className="h-5 w-5 text-[#0D4A2E] dark:text-[#34D399]" />
            <h3 className="font-display font-bold text-base">جداول وتقويم تفاعلي</h3>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F] leading-relaxed">
              تنظيم المداومات من السبت إلى الجمعة مع منع تعارض الأوقات وتأكيد المداومة من الطالب.
            </p>
          </div>

          <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-2">
            <ShieldCheck className="h-5 w-5 text-[#C9971C] dark:text-[#E0B034]" />
            <h3 className="font-display font-bold text-base">صلاحيات وتدقيق</h3>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F] leading-relaxed">
              فصل صارم بين صلاحيات الرئيس الأعلى والمسؤولين والطلبة مع سجل مركزي للعمليات الإدارية.
            </p>
          </div>

          <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-2">
            <Lock className="h-5 w-5 text-[#C9971C] dark:text-[#E0B034]" />
            <h3 className="font-display font-bold text-base">هوية رسمية متجاوبة</h3>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F] leading-relaxed">
              واجهة عربية RTL كاملة تدعم الوضع الليلي والنهاري وتعمل بسلاسة على الهاتف والحاسوب.
            </p>
          </div>
        </section>

        {announcements.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-[#C9971C] dark:text-[#E0B034]" />
              <h2 className="font-display font-bold text-xl">أحدث الإعلانات الرسمية</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {announcements.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#526158] dark:text-[#98AB9F]">
                    <span>{item.authorName || 'إدارة الاتحاد'}</span>
                    <span className="font-mono-num">
                      {new Date(item.publishedAt).toLocaleDateString('ar-MR')}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-base">{item.title}</h3>
                  <p className="text-xs text-[#526158] dark:text-[#98AB9F] leading-relaxed line-clamp-4">
                    {item.content}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>

      <StudentTutorialModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onStartSystem={() => {
          setTutorialOpen(false);
          navigate(studentToken ? '/dashboard/student' : '/student/login');
        }}
      />
    </PublicLayout>
  );
}
