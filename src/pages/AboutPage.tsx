import { motion, MotionConfig } from 'motion/react';
import { BookOpen, Globe2, GraduationCap, HeartHandshake, Scale, Sparkles } from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { PublicLayout } from '../layouts/PublicLayout';
import { UGEM_BRAND } from '../utils/constants';

const INSTITUTIONAL_PILLARS = [
  {
    icon: BookOpen,
    title: 'أصالة التأسيس والترخيص',
    detail: 'أول نقابة طلابية مرخصة تحت البند 058 _ 2006 منذ 15/07/2005.',
  },
  {
    icon: Scale,
    title: 'الدفاع عن القضية الطلابية',
    detail: 'صيانة المكتسبات النقابية وانتزاع الحقوق المشروعة للطلبة.',
  },
  {
    icon: GraduationCap,
    title: 'خطة سنوية شاملة',
    detail: 'برامج ومبادرات خدمية وأكاديمية وترفيهية متكاملة طوال العام.',
  },
  {
    icon: Globe2,
    title: 'الداخل والخارج',
    detail: 'حضور في مؤسسات التعليم العالي الوطنية وروابط وثيقة في الخارج.',
  },
];

const ABOUT_PARAGRAPHS = [
  {
    index: '01',
    label: 'النشأة والترخيص والامتداد',
    text: 'الاتحاد العام للطلاب الموريتانيين أول نقابة طلابية تم ترخيصها تحت البند 058 _ 2006 .. و يعود منشؤها لـ 15/07/2005 ، تمارس أنشطتها الطلابية والنقابية على عموم مؤسسات التعليم العالي الوطنية ولها روابط وعلاقات وثيقة مع الاتحادات والروابط الطلابية في الخارج.',
  },
  {
    index: '02',
    label: 'العمل النقابي والخطة السنوية',
    text: 'يصل مناضلو الاتحاد الليل بالنهار من أجل خدمة الطلاب وتذليل الصعاب أمامهم ويدافع عن القضية الطلابية وذلك صيانة للمكتسبات وفرضا لانتزاع الحقوق. ويقدم الاتحاد العام خطة سنوية شاملة محتوية على جوانب خدمية وأكاديمية وترفيهية.',
  },
  {
    index: '03',
    label: 'خدمة الطلبة في الداخل والخارج',
    text: 'يضع الاتحاد العام للطلاب الموريتانيين جهود كافة مناضليه تحت تصرف جميع الطلبة في الداخل والخارج ضمانا لتوفير المعلومات ورفع الظلم والمساعدة في المسار الجامعي.',
  },
];

const CLOSING_PRAYER = 'نرجو من الله العلي القدير أن تتكلل هذه الجهود بالتوفيق والنجاح.';

export function AboutPage() {
  const { adminProfile, studentToken } = useAuth();

  const content = (
    <MotionConfig reducedMotion="user">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-[#EAB308]/70 dark:border-[#C9971C]/55 bg-gradient-to-bl from-[#FEF08A] via-[#FEF9C3] to-[#FFFDF4] dark:from-[#2C2409] dark:via-[#221C09] dark:to-[#151A12] p-6 sm:p-8 lg:p-10 shadow-sm"
        >
          <div className="flex flex-col md:flex-row items-center md:items-center justify-between gap-6 md:gap-8">
            <div className="flex flex-col sm:flex-row items-center text-center sm:text-right gap-5 sm:gap-6 flex-1 min-w-0">
              <div className="shrink-0 rounded-full p-1.5 bg-white/85 dark:bg-[#111D17]/80 border border-[#EAB308]/60 dark:border-[#E0B034]/45 shadow-sm">
                <AnimatedLogo size="xl" animated />
              </div>

              <div className="space-y-3 min-w-0">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs font-semibold text-[#714E05] dark:text-[#FDE047]">
                  <span>{UGEM_BRAND.fullNameAr}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">ترخيص 058 _ 2006</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">تأسس في 15/07/2005</span>
                </div>

                <h1
                  className="font-display font-bold text-3xl sm:text-4xl lg:text-[2.65rem] leading-tight text-[#1E1A08] dark:text-[#FEF9C3]"
                  style={{ textWrap: 'balance' }}
                >
                  من نحن
                </h1>

                <h2
                  className="font-display font-semibold text-lg sm:text-xl text-[#0D4A2E] dark:text-[#FACC15]"
                  style={{ textWrap: 'balance' }}
                >
                  عن الاتحاد العام للطلاب الموريتانيين (UGEM)
                </h2>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[#CA8A04]/25 dark:border-[#E0B034]/20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {INSTITUTIONAL_PILLARS.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <motion.div
                  key={pillar.title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.35,
                    delay: 0.08 + idx * 0.06,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="rounded-xl bg-white/80 dark:bg-[#17150B]/80 border border-[#EAB308]/35 dark:border-[#C9971C]/30 p-4 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-[#854D0E] dark:text-[#FACC15]">
                    <Icon className="h-4 w-4 shrink-0" />
                    <h3 className="font-display font-bold text-sm">{pillar.title}</h3>
                  </div>
                  <p className="text-xs leading-relaxed text-[#423714] dark:text-[#E5DDB7]">
                    {pillar.detail}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </motion.section>

        <motion.article
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-[#EAB308]/55 dark:border-[#C9971C]/40 bg-[#FFFDF2] dark:bg-[#17150A] p-6 sm:p-8 lg:p-10 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#EAB308]/30 dark:border-[#C9971C]/25">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF08A] dark:bg-[#2F270B] text-[#714E05] dark:text-[#FACC15] border border-[#EAB308]/50 dark:border-[#C9971C]/40">
                <HeartHandshake className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display font-bold text-lg sm:text-xl text-[#1E1A08] dark:text-[#FEF9C3]">
                  عن الاتحاد العام للطلاب الموريتانيين (UGEM)
                </h2>
                <p className="text-xs text-[#6B571B] dark:text-[#D6C994]">
                  الرسالة النقابية والخدمية في مؤسسات التعليم العالي الوطنية والخارج
                </p>
              </div>
            </div>
            <span className="text-xs font-mono-num text-[#714E05] dark:text-[#FDE047]">
              U.G.E.M · 2005 – 2006
            </span>
          </div>

          <div className="space-y-6 max-w-4xl">
            {ABOUT_PARAGRAPHS.map((paragraph, idx) => (
              <motion.section
                key={paragraph.index}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{
                  duration: 0.4,
                  delay: idx * 0.08,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="pb-6 border-b border-[#EAB308]/25 dark:border-[#C9971C]/20 last:border-b-0 last:pb-0 space-y-2"
              >
                <div className="flex items-center gap-2.5 text-xs font-semibold text-[#854D0E] dark:text-[#FACC15]">
                  <span className="font-mono-num">{paragraph.index}.</span>
                  <span>{paragraph.label}</span>
                </div>
                <p className="text-base sm:text-[17px] leading-[1.95] text-[#231E09] dark:text-[#F5EFD3] font-normal">
                  {paragraph.text}
                </p>
              </motion.section>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="pt-6 border-t border-[#EAB308]/35 dark:border-[#C9971C]/30"
          >
            <div className="rounded-xl bg-[#FEF08A]/70 dark:bg-[#272009] border border-[#EAB308]/50 dark:border-[#C9971C]/40 px-5 py-5 flex flex-col sm:flex-row items-center justify-center gap-3 text-center">
              <Sparkles className="h-5 w-5 text-[#854D0E] dark:text-[#FACC15] shrink-0" />
              <p className="font-display font-bold text-base sm:text-lg text-[#1E1A08] dark:text-[#FEF9C3]">
                {CLOSING_PRAYER}
              </p>
            </div>
          </motion.div>
        </motion.article>
      </div>
    </MotionConfig>
  );

  if (adminProfile) {
    return (
      <DashboardLayout role="admin" pageTitle="من نحن">
        {content}
      </DashboardLayout>
    );
  }

  if (studentToken) {
    return (
      <DashboardLayout role="student" pageTitle="من نحن">
        {content}
      </DashboardLayout>
    );
  }

  return <PublicLayout>{content}</PublicLayout>;
}
