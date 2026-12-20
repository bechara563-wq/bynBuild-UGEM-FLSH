import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Loader2, ShieldAlert, XCircle } from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { PublicLayout } from '../layouts/PublicLayout';
import { FIXED_STUDENT_FACULTY, UGEM_BRAND } from '../utils/constants';

interface VerifyCardResponse {
  valid: boolean;
  status?: 'active' | 'revoked' | 'student_disabled';
  error?: string;
  student?: {
    fullName: string;
    universityId: string;
    faculty: string;
    major: string;
    academicLevel: string;
    issuedAt: string;
  };
}

export function VerifyCardPage() {
  const { token } = useParams();
  const [data, setData] = useState<VerifyCardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function verify() {
      if (!token) {
        setData({ valid: false, error: 'رمز التحقق مفقود.' });
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const res = await fetch(`/api/verify-card/${encodeURIComponent(token)}`);
        const json = await res.json();
        if (active) {
          setData(json);
        }
      } catch {
        if (active) {
          setData({ valid: false, error: 'تعذر الاتصال بخادم التحقق.' });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void verify();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <PublicLayout>
      <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline"
          >
            <ArrowRight className="h-4 w-4" />
            <span>العودة إلى الصفحة الرئيسية</span>
          </Link>
        </div>

        <section className="rounded-2xl border-2 border-[#EAB308]/75 dark:border-[#C9971C]/60 bg-[#FFFDF7] dark:bg-[#111D17] overflow-hidden shadow-sm">
          <div className="bg-gradient-to-l from-[#0D4A2E] via-[#15803D] to-[#0D4A2E] text-white p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="rounded-full bg-white p-1 border-2 border-[#FACC15] shrink-0">
                <AnimatedLogo size="md" animated={false} showHalo={false} />
              </div>
              <div>
                <h1 className="font-display font-bold text-lg">{UGEM_BRAND.fullNameAr}</h1>
                <p className="text-xs text-[#FDE047] font-semibold">
                  التحقق الرسمي من بطاقة الطالب الرقمية
                </p>
              </div>
            </div>
            <div className="rounded-lg bg-white px-2.5 py-1 border border-[#FACC15] shrink-0">
              <span className="font-display font-extrabold text-xs text-[#DC2626]">
                {UGEM_BRAND.shortName}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-12 h-2" aria-hidden="true">
            <div className="col-span-3 bg-[#DC2626]" />
            <div className="col-span-5 bg-[#FACC15]" />
            <div className="col-span-4 bg-[#15803D]" />
          </div>

          <div className="p-6 sm:p-8">
            {loading ? (
              <div className="py-10 flex flex-col items-center gap-3 text-xs text-[#526158]">
                <Loader2 className="h-7 w-7 animate-spin text-[#0D4A2E]" />
                <span>جارٍ التحقق من صلاحية البطاقة...</span>
              </div>
            ) : !data?.student ? (
              <div className="py-6 text-center space-y-3">
                <XCircle className="h-12 w-12 mx-auto text-[#B91C1C]" />
                <h2 className="font-display font-bold text-lg text-[#B91C1C] dark:text-[#F87171]">
                  بطاقة غير صالحة
                </h2>
                <p className="text-sm text-[#526158] dark:text-[#98AB9F]">
                  {data?.error || 'تعذر العثور على سجل مطابق لرمز التحقق المدخل.'}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div
                  className={`rounded-xl border p-4 flex items-center gap-3 ${
                    data.valid
                      ? 'border-[#15803D]/35 bg-[#F0FDF4] dark:bg-[#102218] text-[#0D4A2E] dark:text-[#34D399]'
                      : 'border-[#DC2626]/40 bg-[#FEF2F2] dark:bg-[#2A1215] text-[#DC2626] dark:text-[#F87171]'
                  }`}
                >
                  {data.valid ? (
                    <CheckCircle2 className="h-6 w-6 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-6 w-6 shrink-0" />
                  )}
                  <div>
                    <p className="font-display font-bold text-sm">
                      {data.valid
                        ? 'البطاقة رسمية وصالحة ومفعّلة'
                        : data.status === 'revoked'
                        ? 'هذه البطاقة ملغاة من إدارة الاتحاد'
                        : 'حساب هذا الطالب معطّل حالياً'}
                    </p>
                    <p className="text-xs opacity-90 mt-0.5">
                      نتيجة التحقق المباشر من قاعدة بيانات {UGEM_BRAND.shortName}
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-1">
                  <div className="rounded-xl bg-[#FEFCE8]/80 dark:bg-[#191C10] border border-[#EAB308]/35 dark:border-[#C9971C]/25 px-3.5 py-2.5">
                    <dt className="text-xs font-semibold text-[#714E05] dark:text-[#FDE047]">
                      الاسم الكامل
                    </dt>
                    <dd className="font-bold mt-0.5 text-[#142019] dark:text-[#ECF2EE]">
                      {data.student.fullName}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FEFCE8]/80 dark:bg-[#191C10] border border-[#EAB308]/35 dark:border-[#C9971C]/25 px-3.5 py-2.5">
                    <dt className="text-xs font-semibold text-[#714E05] dark:text-[#FDE047]">
                      الرقم الجامعي
                    </dt>
                    <dd className="font-bold font-mono-num mt-0.5 text-[#142019] dark:text-[#ECF2EE]">
                      {data.student.universityId}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#F0FDF4]/85 dark:bg-[#102218] border border-[#15803D]/25 dark:border-[#28995F]/30 px-3.5 py-2.5">
                    <dt className="text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399]">
                      الكلية
                    </dt>
                    <dd className="font-semibold mt-0.5 text-[#142019] dark:text-[#ECF2EE]">
                      {data.student.faculty || FIXED_STUDENT_FACULTY}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#F0FDF4]/85 dark:bg-[#102218] border border-[#15803D]/25 dark:border-[#28995F]/30 px-3.5 py-2.5">
                    <dt className="text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399]">
                      التخصص
                    </dt>
                    <dd className="font-semibold mt-0.5 text-[#142019] dark:text-[#ECF2EE]">
                      {data.student.major}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FEFCE8]/80 dark:bg-[#191C10] border border-[#EAB308]/35 dark:border-[#C9971C]/25 px-3.5 py-2.5">
                    <dt className="text-xs font-semibold text-[#714E05] dark:text-[#FDE047]">
                      المستوى الدراسي
                    </dt>
                    <dd className="font-semibold mt-0.5 text-[#142019] dark:text-[#ECF2EE]">
                      {data.student.academicLevel}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#F0FDF4]/85 dark:bg-[#102218] border border-[#15803D]/25 dark:border-[#28995F]/30 px-3.5 py-2.5">
                    <dt className="text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399]">
                      تاريخ إصدار البطاقة
                    </dt>
                    <dd className="font-semibold font-mono-num mt-0.5 text-[#142019] dark:text-[#ECF2EE]">
                      {new Date(data.student.issuedAt).toLocaleDateString('ar-MR')}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
