import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, Save, Settings } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

interface SettingItem {
  id: number;
  settingKey: string;
  settingValue: string;
  descriptionAr: string | null;
  updatedAt: string;
}

const SETTING_TITLES_AR: Record<string, string> = {
  organization_name_ar: 'الاسم الرسمي للاتحاد',
  duty_reminder_hours_before: 'ساعات التذكير قبل المداومة',
  default_duty_start_time: 'وقت بداية المداومة الافتراضي',
  default_duty_end_time: 'وقت نهاية المداومة الافتراضي',
  allow_student_self_registration: 'فتح التسجيل الذاتي للطلبة الجدد',
};

export function AdminSettingsPage() {
  const navigate = useNavigate();
  const { adminProfile, adminLoading } = useAuth();

  const [settings, setSettings] = useState<SettingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!adminLoading && !adminProfile) {
      navigate('/admin/login', { replace: true });
    } else if (!adminLoading && adminProfile && !adminProfile.isSuperAdmin) {
      navigate('/forbidden', { replace: true });
    }
  }, [adminLoading, adminProfile, navigate]);

  const loadSettings = useCallback(async () => {
    if (!adminProfile?.isSuperAdmin) return;
    try {
      setLoading(true);
      const res = await adminAuthFetch('/api/admin/settings');
      const json = await res.json();
      if (res.ok) {
        setSettings(json.settings || []);
      } else {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحميل إعدادات النظام.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setLoading(false);
    }
  }, [adminProfile]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateValue = (key: string, value: string) => {
    setSettings((prev) =>
      prev.map((item) => (item.settingKey === key ? { ...item, settingValue: value } : item))
    );
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      setSaving(true);
      setFeedback(null);
      const res = await adminAuthFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          settings: settings.map((s) => ({
            settingKey: s.settingKey,
            settingValue: s.settingValue,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر حفظ الإعدادات.' });
        return;
      }
      setSettings(json.settings || settings);
      setFeedback({ type: 'ok', text: json.message });
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSaving(false);
    }
  };

  if (adminLoading || !adminProfile || !adminProfile.isSuperAdmin) return null;

  return (
    <DashboardLayout role="admin" pageTitle="إعدادات النظام">
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border p-4 flex items-center gap-2.5 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#1F7A4C]/40 bg-[#F2FBF6] dark:bg-[#11261B] text-[#0D4A2E] dark:text-[#34D399]'
              : 'border-[#B91C1C]/35 bg-[#FEF2F2] dark:bg-[#2A1215] text-[#B91C1C] dark:text-[#F87171]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
          <Settings className="h-5 w-5 text-[#0D4A2E] dark:text-[#34D399]" />
          <div>
            <h2 className="font-display font-bold text-base">الإعدادات العامة للنظام</h2>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
              إعدادات تشغيلية محفوظة مباشرة في قاعدة البيانات ومتاحة للرئيس الأعلى فقط.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {settings.map((item) => (
                <div
                  key={item.settingKey}
                  className="rounded-xl border border-[#EDE9DF] dark:border-[#1E3127] bg-[#FAF8F2] dark:bg-[#0B1310] p-4 space-y-2"
                >
                  <label htmlFor={`setting-${item.settingKey}`} className="block text-sm font-bold">
                    {SETTING_TITLES_AR[item.settingKey] || item.settingKey}
                  </label>
                  {item.descriptionAr && (
                    <p className="text-xs text-[#526158] dark:text-[#98AB9F]">{item.descriptionAr}</p>
                  )}

                  {item.settingKey === 'allow_student_self_registration' ? (
                    <select
                      id={`setting-${item.settingKey}`}
                      value={item.settingValue}
                      onChange={(e) => updateValue(item.settingKey, e.target.value)}
                      className="w-full h-10 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] px-3 text-xs font-semibold"
                    >
                      <option value="true">مفعّل — يُسمح للطلبة بالتسجيل الذاتي</option>
                      <option value="false">مغلق — إيقاف التسجيل الذاتي مؤقتاً</option>
                    </select>
                  ) : item.settingKey.includes('time') ? (
                    <input
                      id={`setting-${item.settingKey}`}
                      type="time"
                      value={item.settingValue}
                      onChange={(e) => updateValue(item.settingKey, e.target.value)}
                      className="w-full h-10 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] px-3 text-xs font-mono-num"
                    />
                  ) : item.settingKey === 'duty_reminder_hours_before' ? (
                    <input
                      id={`setting-${item.settingKey}`}
                      type="number"
                      min={1}
                      max={72}
                      value={item.settingValue}
                      onChange={(e) => updateValue(item.settingKey, e.target.value)}
                      className="w-full h-10 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] px-3 text-xs font-mono-num"
                    />
                  ) : (
                    <input
                      id={`setting-${item.settingKey}`}
                      type="text"
                      value={item.settingValue}
                      onChange={(e) => updateValue(item.settingKey, e.target.value)}
                      className="w-full h-10 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] px-3 text-xs"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="h-11 px-6 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>{saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </DashboardLayout>
  );
}
