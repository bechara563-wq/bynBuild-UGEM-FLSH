import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

export function AdminSecuritySettingsPage() {
  const navigate = useNavigate();
  const { adminProfile, adminLoading, updatePresidentToken } = useAuth();

  const [currentCode, setCurrentCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!adminLoading && !adminProfile) {
      navigate('/president/login', { replace: true });
    } else if (!adminLoading && adminProfile && !adminProfile.isSuperAdmin) {
      navigate('/forbidden', { replace: true });
    }
  }, [adminLoading, adminProfile, navigate]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (!currentCode.trim()) {
      setFeedback({ type: 'err', text: 'يُرجى إدخال الكود السري الحالي.' });
      return;
    }
    if (newCode.trim().length < 4) {
      setFeedback({ type: 'err', text: 'يجب أن يتكون الكود الجديد من 4 رموز أو أحرف على الأقل.' });
      return;
    }
    if (newCode.trim() !== confirmCode.trim()) {
      setFeedback({ type: 'err', text: 'الكود السري الجديد وتأكيده غير متطابقين.' });
      return;
    }

    setSaving(true);
    try {
      const res = await adminAuthFetch('/api/admin/security/secret-code', {
        method: 'PATCH',
        body: JSON.stringify({
          currentCode: currentCode.trim(),
          newCode: newCode.trim(),
          confirmCode: confirmCode.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحديث الكود السري.' });
        return;
      }

      if (typeof json.token === 'string' && json.token) {
        updatePresidentToken(json.token);
      }

      setCurrentCode('');
      setNewCode('');
      setConfirmCode('');
      setFeedback({
        type: 'ok',
        text:
          json.message ||
          'تم تغيير الكود السري للرئيس بنجاح وتأمين الجلسة، ولن يقبل النظام الكود القديم بعد الآن.',
      });
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSaving(false);
    }
  };

  if (adminLoading || !adminProfile || !adminProfile.isSuperAdmin) return null;

  return (
    <DashboardLayout role="admin" pageTitle="إعدادات الأمان">
      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-5 max-w-2xl">
        <div className="flex items-start gap-3 pb-4 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
          <div className="h-11 w-11 rounded-xl bg-[#0D4A2E]/10 dark:bg-[#34D399]/10 text-[#0D4A2E] dark:text-[#34D399] inline-flex items-center justify-center shrink-0">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display font-bold text-lg">تغيير الكود السري للرئيس</h2>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F] mt-1 leading-relaxed">
              يُخزَّن الكود السري في قاعدة البيانات باستخدام التشفير الآمن (Hashing) ولا يُحفظ أبداً كنص مكشوف. فور الحفظ يصبح الكود الجديد سارياً فوراً ويُبطَل الكود القديم.
            </p>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-xl border p-4 flex items-start gap-2.5 text-sm ${
              feedback.type === 'ok'
                ? 'border-[#1F7A4C]/40 bg-[#F2FBF6] dark:bg-[#11261B] text-[#0D4A2E] dark:text-[#34D399]'
                : 'border-[#B91C1C]/35 bg-[#FEF2F2] dark:bg-[#2A1215] text-[#B91C1C] dark:text-[#F87171]'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="security-current-code" className="block text-xs font-semibold mb-1.5">
              الكود السري الحالي
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-[#526158] absolute right-3.5 top-3.5" />
              <input
                id="security-current-code"
                type={showCurrent ? 'text' : 'password'}
                dir="ltr"
                required
                autoComplete="off"
                value={currentCode}
                onChange={(e) => setCurrentCode(e.target.value)}
                placeholder="أدخل الكود الحالي"
                className="w-full h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] pr-10 pl-11 text-sm font-mono-num"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((prev) => !prev)}
                aria-label={showCurrent ? 'إخفاء الكود الحالي' : 'إظهار الكود الحالي'}
                className="absolute left-2.5 top-2 h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#526158] hover:bg-[#EDE9DF] dark:hover:bg-[#1B2D24] cursor-pointer"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="security-new-code" className="block text-xs font-semibold mb-1.5">
              الكود السري الجديد
            </label>
            <div className="relative">
              <KeyRound className="h-4 w-4 text-[#526158] absolute right-3.5 top-3.5" />
              <input
                id="security-new-code"
                type={showNew ? 'text' : 'password'}
                dir="ltr"
                required
                minLength={4}
                autoComplete="new-password"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="4 أحرف أو أرقام على الأقل"
                className="w-full h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] pr-10 pl-11 text-sm font-mono-num"
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                aria-label={showNew ? 'إخفاء الكود الجديد' : 'إظهار الكود الجديد'}
                className="absolute left-2.5 top-2 h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#526158] hover:bg-[#EDE9DF] dark:hover:bg-[#1B2D24] cursor-pointer"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="security-confirm-code" className="block text-xs font-semibold mb-1.5">
              تأكيد الكود السري الجديد
            </label>
            <div className="relative">
              <ShieldCheck className="h-4 w-4 text-[#526158] absolute right-3.5 top-3.5" />
              <input
                id="security-confirm-code"
                type={showConfirm ? 'text' : 'password'}
                dir="ltr"
                required
                minLength={4}
                autoComplete="new-password"
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value)}
                placeholder="أعد كتابة الكود الجديد"
                className="w-full h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] pr-10 pl-11 text-sm font-mono-num"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? 'إخفاء تأكيد الكود' : 'إظهار تأكيد الكود'}
                className="absolute left-2.5 top-2 h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#526158] hover:bg-[#EDE9DF] dark:hover:bg-[#1B2D24] cursor-pointer"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] dark:bg-[#1F7A4C] dark:hover:bg-[#258D58] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer transition-colors"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>{saving ? 'جارٍ حفظ التغييرات...' : 'حفظ التغييرات'}</span>
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-[#EDE9DF] dark:border-[#1E3127] bg-[#FAF8F2] dark:bg-[#0B1310] p-4 text-xs text-[#526158] dark:text-[#98AB9F] space-y-1">
          <p className="font-semibold text-[#142019] dark:text-[#ECF2EE]">
            حساب الرئيس المرتبط: {adminProfile.email}
          </p>
          <p>
            هذا القسم محصور بالرئيس الأعلى فقط (Super Admin)، ولا يمكن لأي طالب أو مسؤول فرعي الوصول إليه أو تعديل الكود السري.
          </p>
        </div>
      </section>
    </DashboardLayout>
  );
}
