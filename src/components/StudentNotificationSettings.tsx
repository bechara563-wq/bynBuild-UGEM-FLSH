import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getBrowserPushStatus,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
  type PushCapabilityState,
} from '../lib/pushNotifications';

export interface StudentNotificationPreferencesState {
  remind24h: boolean;
  remind1h: boolean;
  remind15m: boolean;
  pushEnabled: boolean;
  activePushDevices: number;
}

interface StudentNotificationSettingsProps {
  onNotificationSent?: () => void;
}

export function StudentNotificationSettings({
  onNotificationSent,
}: StudentNotificationSettingsProps) {
  const { studentToken, studentFetch } = useAuth();
  const [prefs, setPrefs] = useState<StudentNotificationPreferencesState>({
    remind24h: true,
    remind1h: true,
    remind15m: true,
    pushEnabled: true,
    activePushDevices: 0,
  });
  const [systemTimeZone, setSystemTimeZone] = useState('Africa/Nouakchott');
  const [pushState, setPushState] = useState<PushCapabilityState>({
    supported: false,
    permission: 'unsupported',
    subscribedOnThisDevice: false,
  });
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    if (!studentToken) return;
    try {
      setLoading(true);
      const [prefRes, browserState] = await Promise.all([
        studentFetch('/api/student/notification-preferences'),
        getBrowserPushStatus(),
      ]);
      setPushState(browserState);
      const prefJson = await prefRes.json().catch(() => ({}));
      if (prefRes.ok && prefJson.preferences) {
        setPrefs(prefJson.preferences);
        if (prefJson.systemTimeZone) {
          setSystemTimeZone(prefJson.systemTimeZone);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [studentToken, studentFetch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleToggle = async (
    key: 'remind24h' | 'remind1h' | 'remind15m' | 'pushEnabled',
    nextValue: boolean
  ) => {
    setFeedback(null);
    setSavingKey(key);
    const previous = prefs;
    setPrefs((prev) => ({ ...prev, [key]: nextValue }));

    try {
      const res = await studentFetch('/api/student/notification-preferences', {
        method: 'PATCH',
        body: JSON.stringify({ [key]: nextValue }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPrefs(previous);
        setFeedback({ type: 'err', text: json.error || 'تعذر تحديث الإعداد.' });
        return;
      }
      if (json.preferences) {
        setPrefs(json.preferences);
      }
      setFeedback({ type: 'ok', text: json.message || 'تم حفظ إعدادات الإشعارات.' });
    } catch {
      setPrefs(previous);
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSavingKey(null);
    }
  };

  const handleSubscribeDevice = async () => {
    setFeedback(null);
    setPushBusy(true);
    try {
      const result = await subscribeDeviceToPush(studentFetch);
      setFeedback({ type: result.ok ? 'ok' : 'err', text: result.message });
      await loadAll();
    } finally {
      setPushBusy(false);
    }
  };

  const handleUnsubscribeDevice = async () => {
    setFeedback(null);
    setPushBusy(true);
    try {
      const result = await unsubscribeDeviceFromPush(studentFetch);
      setFeedback({ type: result.ok ? 'ok' : 'err', text: result.message });
      await loadAll();
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTest = async () => {
    setFeedback(null);
    setTestBusy(true);
    try {
      const res = await studentFetch('/api/student/notifications/test-push', {
        method: 'POST',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر إرسال الإشعار التجريبي.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      onNotificationSent?.();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setTestBusy(false);
    }
  };

  const reminderItems: Array<{
    key: 'remind24h' | 'remind1h' | 'remind15m' | 'pushEnabled';
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'remind24h',
      title: 'تذكير قبل 24 ساعة',
      description: 'إرسال تنبيه تلقائي قبل موعد المداومة بيوم كامل.',
      icon: Bell,
    },
    {
      key: 'remind1h',
      title: 'تذكير قبل ساعة واحدة',
      description: 'إرسال تنبيه تلقائي قبل بداية المداومة بـ 60 دقيقة.',
      icon: Clock,
    },
    {
      key: 'remind15m',
      title: 'تذكير قبل 15 دقيقة',
      description: 'تنبيه عاجل للاستعداد والحضور قبل المداومة بربع ساعة.',
      icon: BellRing,
    },
    {
      key: 'pushEnabled',
      title: 'إشعارات الهاتف والمتصفح (Push)',
      description: 'استلام الإشعارات الفورية على الجهاز حتى عند إغلاق صفحة الموقع.',
      icon: Smartphone,
    },
  ];

  return (
    <section
      id="notification-settings"
      className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
        <div>
          <h3 className="font-display font-bold text-base">إعدادات الإشعارات</h3>
          <p className="text-xs text-[#526158] dark:text-[#98AB9F] mt-0.5">
            تحكم في تذكيرات المداومة التلقائية وفق التوقيت المحلي المعتمد ({systemTimeZone}).
          </p>
        </div>

        <button
          type="button"
          disabled={testBusy}
          onClick={() => void handleSendTest()}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] text-xs font-semibold cursor-pointer disabled:opacity-60"
        >
          {testBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          <span>إرسال إشعار تجريبي</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border p-3.5 flex items-start gap-2 text-xs ${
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

      {loading ? (
        <div className="py-8 flex justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-[#0D4A2E]" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {reminderItems.map((item) => {
              const Icon = item.icon;
              const checked = prefs[item.key];
              const isBusy = savingKey === item.key;

              return (
                <label
                  key={item.key}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#0D4A2E]/35 bg-[#F2FBF6]/50 dark:border-[#34D399]/30 dark:bg-[#11261B]/40'
                      : 'border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2]/50 dark:bg-[#0B1310]/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-lg bg-[#0D4A2E]/10 dark:bg-[#34D399]/10 text-[#0D4A2E] dark:text-[#34D399] inline-flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-bold text-xs sm:text-sm text-[#142019] dark:text-[#ECF2EE]">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#526158] dark:text-[#98AB9F] mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pt-1">
                    {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D4A2E]" />}
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isBusy}
                      onChange={(e) => void handleToggle(item.key, e.target.checked)}
                      className="h-4 w-4 accent-[#0D4A2E] cursor-pointer"
                    />
                  </div>
                </label>
              );
            })}
          </div>

          <div className="rounded-xl border border-[#EDE9DF] dark:border-[#1E3127] bg-[#FAF8F2] dark:bg-[#0B1310] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 text-xs">
              <p className="font-bold text-[#142019] dark:text-[#ECF2EE] flex items-center gap-1.5">
                <Smartphone className="h-4 w-4 text-[#C9971C]" />
                <span>ربط إشعارات الهاتف / المتصفح (Push Notifications)</span>
              </p>
              <p className="text-[#526158] dark:text-[#98AB9F]">
                {!pushState.supported
                  ? 'المتصفح الحالي لا يدعم Web Push؛ تصلك التذكيرات كاملة داخل الموقع.'
                  : pushState.subscribedOnThisDevice
                  ? `هذا الجهاز مفعّل لاستقبال إشعارات Push الفورية (الأجهزة المسجلة: ${prefs.activePushDevices}).`
                  : pushState.permission === 'denied'
                  ? 'تم حظر إذن الإشعارات في المتصفح؛ يرجى السماح بها من إعدادات المتصفح.'
                  : `فعّل إشعارات الجهاز لتصلك تذكيرات المداومة حتى عند إغلاق الموقع (الأجهزة المسجلة: ${prefs.activePushDevices}).`}
              </p>
            </div>

            {pushState.supported && (
              <div className="shrink-0">
                {pushState.subscribedOnThisDevice ? (
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={() => void handleUnsubscribeDevice()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl border border-[#B91C1C]/35 text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {pushBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <BellOff className="h-3.5 w-3.5" />
                    )}
                    <span>إلغاء إشعارات هذا الجهاز</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={pushBusy || pushState.permission === 'denied'}
                    onClick={() => void handleSubscribeDevice()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {pushBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <BellRing className="h-3.5 w-3.5" />
                    )}
                    <span>تفعيل إشعارات الهاتف / المتصفح</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
