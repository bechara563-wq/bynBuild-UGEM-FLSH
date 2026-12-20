import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, LogIn } from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { useAuth } from '../contexts/AuthContext';
import { PublicLayout } from '../layouts/PublicLayout';
import { UGEM_BRAND } from '../utils/constants';
import { validateMauritanianPhone } from '../utils/validation';

export function StudentLoginPage() {
  const navigate = useNavigate();
  const { setStudentSession } = useAuth();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notRegistered, setNotRegistered] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationError = validateMauritanianPhone(phone);
    if (validationError) {
      setError(validationError);
      setNotRegistered(false);
      return;
    }

    setError(null);
    setNotRegistered(false);
    setSubmitting(true);

    try {
      const response = await fetch('/api/students/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'تعذر تسجيل الدخول.');
        if (data.code === 'STUDENT_NOT_FOUND') {
          setNotRegistered(true);
        }
        return;
      }

      setStudentSession(data.token, data.student);
      navigate('/dashboard/student');
    } catch {
      setError('تعذر الاتصال بالخادم حالياً. يُرجى المحاولة مجدداً.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden">
          <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full bg-[#0D4A2E]">
            <img
              src={UGEM_BRAND.heroImagePath}
              alt={`طلبة ${UGEM_BRAND.fullNameAr}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D4A2E]/95 via-[#0D4A2E]/40 to-transparent p-6 flex flex-col justify-end text-white space-y-2">
              <p className="font-display font-bold text-lg">{UGEM_BRAND.fullNameAr}</p>
              <p className="text-xs text-white/85">
                دخول سريع ومباشر للطلبة المسجلين عبر رقم الهاتف الموريتاني.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 space-y-6">
            <div className="flex flex-col items-center text-center space-y-3 pb-4 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <AnimatedLogo size="lg" animated />
              <h1 className="font-display font-bold text-2xl">تسجيل دخول الطالب</h1>
              <p className="text-sm text-[#526158] dark:text-[#98AB9F]">
                أدخل رقم هاتفك الموريتاني المسجل للدخول إلى لوحة المداومة الخاصة بك.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="studentPhone" className="block text-sm font-semibold mb-1.5">
                  رقم الهاتف الموريتاني
                </label>
                <div className="flex items-stretch" dir="ltr">
                  <span className="inline-flex items-center px-3.5 rounded-l-xl border border-r-0 border-[#E2DDD0] dark:border-[#23382D] bg-[#F2EFE6] dark:bg-[#17271F] text-sm font-mono-num font-semibold text-[#526158] dark:text-[#98AB9F]">
                    +222
                  </span>
                  <input
                    id="studentPhone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={8}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.replace(/\D/g, ''));
                      if (error) setError(null);
                      if (notRegistered) setNotRegistered(false);
                    }}
                    placeholder="2XXXXXXX"
                    className="w-full min-h-[46px] rounded-r-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-4 py-2.5 text-base font-mono-num focus:outline-none focus:border-[#0D4A2E] dark:focus:border-[#34D399]"
                  />
                </div>
                {error && (
                  <div className="mt-2.5 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] dark:bg-[#2A1215] p-3 text-xs text-[#B91C1C] dark:text-[#F87171] space-y-2">
                    <p className="flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </p>
                    {notRegistered && (
                      <Link
                        to="/student/register"
                        className="inline-block font-semibold underline text-[#0D4A2E] dark:text-[#34D399]"
                      >
                        الانتقال إلى صفحة إنشاء حساب طالب جديد
                      </Link>
                    )}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] disabled:opacity-60 dark:bg-[#1F7A4C] dark:hover:bg-[#258D58] text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                <span>{submitting ? 'جارٍ التحقق...' : 'دخول برقم الهاتف'}</span>
              </button>
            </form>

            <div className="pt-3 border-t border-[#F0ECE2] dark:border-[#1B2D24] flex flex-wrap items-center justify-between gap-2 text-xs text-[#526158] dark:text-[#98AB9F]">
              <span>غير مسجل بعد؟</span>
              <Link
                to="/student/register"
                className="font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline"
              >
                أنشئ حساب طالب جديد الآن
              </Link>
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
