import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, Loader2, Lock, UserPlus } from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { useAuth } from '../contexts/AuthContext';
import { PublicLayout } from '../layouts/PublicLayout';
import type { StudentRegistrationInput } from '../types';
import { FIXED_STUDENT_FACULTY, UGEM_BRAND } from '../utils/constants';
import { validateStudentRegistration } from '../utils/validation';

const INITIAL_FORM: StudentRegistrationInput = {
  fullName: '',
  phone: '',
  universityId: '',
  faculty: FIXED_STUDENT_FACULTY,
  major: '',
  academicLevel: '',
};

export function StudentRegisterPage() {
  const navigate = useNavigate();
  const { setStudentSession } = useAuth();
  const [form, setForm] = useState<StudentRegistrationInput>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof StudentRegistrationInput, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field: keyof StudentRegistrationInput, value: string) => {
    if (field === 'faculty') return;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (serverError) setServerError(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationErrors = validateStudentRegistration(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setServerError(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/students/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });

      const data = await response.json();
      if (!response.ok) {
        setServerError(data.error || 'تعذر إنشاء الحساب. يُرجى التحقق من البيانات.');
        setSubmitting(false);
        return;
      }

      setStudentSession(data.token, data.student);
      setSuccessMessage(
        data.message || 'تم إنشاء حسابك بنجاح، مرحباً بك في نظام الاتحاد العام للطلبة الموريتانيين.'
      );

      setTimeout(() => {
        navigate('/dashboard/student');
      }, 900);
    } catch {
      setServerError('تعذر الاتصال بالخادم حالياً. يُرجى المحاولة مجدداً.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden">
          <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#0D4A2E]">
            <img
              src={UGEM_BRAND.heroImagePath}
              alt={`طلبة ${UGEM_BRAND.fullNameAr}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D4A2E]/95 via-[#0D4A2E]/45 to-transparent p-6 flex flex-col justify-end text-white space-y-3">
              <AnimatedLogo size="md" animated />
              <h2 className="font-display font-bold text-xl">التسجيل الذاتي الفوري للطلبة</h2>
              <p className="text-xs text-white/85 leading-relaxed">
                بمجرد إرسال البيانات والتحقق من عدم تكرار رقم الهاتف أو الرقم الجامعي، يُفعّل حسابك تلقائياً وتنتقل مباشرة إلى لوحة تحكمك.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 space-y-6">
            <div className="pb-4 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <h1 className="font-display font-bold text-2xl text-[#142019] dark:text-[#ECF2EE]">
                إنشاء حساب طالب جديد
              </h1>
              <p className="text-sm text-[#526158] dark:text-[#98AB9F] mt-1">
                أدخل بياناتك الأكاديمية الكاملة للتفعيل الفوري في النظام.
              </p>
            </div>

            {successMessage && (
              <div
                role="status"
                className="rounded-xl border border-[#1F7A4C]/40 bg-[#F2FBF6] dark:bg-[#11261B] p-4 flex items-center gap-2.5 text-sm font-semibold text-[#0D4A2E] dark:text-[#34D399]"
              >
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            {serverError && (
              <div
                role="alert"
                className="rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] dark:bg-[#2A1215] p-4 flex items-center gap-2.5 text-sm text-[#B91C1C] dark:text-[#F87171]"
              >
                <AlertCircle className="h-5 w-5 shrink-0" />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="fullName" className="block text-sm font-semibold mb-1.5">
                    الاسم الكامل <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    value={form.fullName}
                    onChange={(e) => handleChange('fullName', e.target.value)}
                    placeholder="أدخل الاسم الكامل كما هو في الوثائق الجامعية"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0D4A2E] dark:focus:border-[#34D399]"
                  />
                  {errors.fullName && (
                    <p className="mt-1.5 text-xs text-[#B91C1C] dark:text-[#F87171]">
                      {errors.fullName}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="phone" className="block text-sm font-semibold mb-1.5">
                    رقم الهاتف الموريتاني <span className="text-[#B91C1C]">*</span>
                  </label>
                  <div className="flex items-stretch" dir="ltr">
                    <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-[#E2DDD0] dark:border-[#23382D] bg-[#F2EFE6] dark:bg-[#17271F] text-xs font-mono-num font-semibold text-[#526158] dark:text-[#98AB9F]">
                      +222
                    </span>
                    <input
                      id="phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={8}
                      value={form.phone}
                      onChange={(e) => handleChange('phone', e.target.value.replace(/\D/g, ''))}
                      placeholder="2XXXXXXX"
                      className="w-full min-h-[44px] rounded-r-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2.5 text-sm font-mono-num focus:outline-none focus:border-[#0D4A2E] dark:focus:border-[#34D399]"
                    />
                  </div>
                  {errors.phone && (
                    <p className="mt-1.5 text-xs text-[#B91C1C] dark:text-[#F87171]">
                      {errors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="universityId" className="block text-sm font-semibold mb-1.5">
                    الرقم الجامعي <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="universityId"
                    type="text"
                    value={form.universityId}
                    onChange={(e) => handleChange('universityId', e.target.value)}
                    placeholder="مثال: 20240145"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2.5 text-sm font-mono-num focus:outline-none focus:border-[#0D4A2E] dark:focus:border-[#34D399]"
                  />
                  {errors.universityId && (
                    <p className="mt-1.5 text-xs text-[#B91C1C] dark:text-[#F87171]">
                      {errors.universityId}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="faculty" className="block text-sm font-semibold mb-1.5">
                    الكلية <span className="text-xs font-normal text-[#0D4A2E] dark:text-[#34D399]">(ثابتة تلقائياً)</span>
                  </label>
                  <div className="relative">
                    <input
                      id="faculty"
                      type="text"
                      value={FIXED_STUDENT_FACULTY}
                      readOnly
                      aria-readonly="true"
                      tabIndex={-1}
                      className="w-full min-h-[44px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#F2EFE6] dark:bg-[#17271F] text-[#142019] dark:text-[#ECF2EE] font-semibold pr-3.5 pl-9 py-2.5 text-sm cursor-not-allowed select-none focus:outline-none"
                    />
                    <Lock className="h-4 w-4 text-[#526158] dark:text-[#98AB9F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label htmlFor="major" className="block text-sm font-semibold mb-1.5">
                    التخصص <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="major"
                    type="text"
                    value={form.major}
                    onChange={(e) => handleChange('major', e.target.value)}
                    placeholder="اكتب اسم التخصص يدوياً"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0D4A2E] dark:focus:border-[#34D399]"
                  />
                  {errors.major && (
                    <p className="mt-1.5 text-xs text-[#B91C1C] dark:text-[#F87171]">
                      {errors.major}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="academicLevel" className="block text-sm font-semibold mb-1.5">
                    المستوى الدراسي <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="academicLevel"
                    type="text"
                    value={form.academicLevel}
                    onChange={(e) => handleChange('academicLevel', e.target.value)}
                    placeholder="اكتب المستوى الدراسي يدوياً (مثل: السنة الأولى ليسانس)"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0D4A2E] dark:focus:border-[#34D399]"
                  />
                  {errors.academicLevel && (
                    <p className="mt-1.5 text-xs text-[#B91C1C] dark:text-[#F87171]">
                      {errors.academicLevel}
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] p-3.5 flex items-start gap-2.5 text-xs text-[#526158] dark:text-[#98AB9F]">
                <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#0D4A2E] dark:text-[#34D399]" />
                <span>
                  خانة الكلية ثابتة تلقائياً («{FIXED_STUDENT_FACULTY}»)، وحقلا التخصص والمستوى الدراسي حقول نصية حرة، ويُفعّل الحساب تلقائياً فور حفظه في قاعدة البيانات.
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] disabled:opacity-60 dark:bg-[#1F7A4C] dark:hover:bg-[#258D58] text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )}
                  <span>{submitting ? 'جارٍ إنشاء الحساب...' : 'إنشاء الحساب وتفعيله'}</span>
                </button>

                <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
                  لديك حساب بالفعل؟{' '}
                  <Link
                    to="/student/login"
                    className="font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline"
                  >
                    تسجيل دخول الطالب
                  </Link>
                </p>
              </div>
            </form>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
