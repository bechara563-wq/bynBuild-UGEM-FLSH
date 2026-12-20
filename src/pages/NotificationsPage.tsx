import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Settings2,
} from 'lucide-react';
import { StudentNotificationSettings } from '../components/StudentNotificationSettings';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

interface NotificationItem {
  id: number;
  type: string;
  title: string;
  body: string;
  reminderKind?: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NotificationsPageProps {
  mode?: 'admin' | 'student' | 'auto';
}

export function NotificationsPage({ mode = 'auto' }: NotificationsPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { adminProfile, adminLoading, studentToken, studentFetch, signOutStudent } = useAuth();

  const effectiveRole: 'admin' | 'student' | null =
    mode === 'admin'
      ? 'admin'
      : mode === 'student'
      ? 'student'
      : adminProfile
      ? 'admin'
      : studentToken
      ? 'student'
      : null;

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [checkingReminders, setCheckingReminders] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'reminders' | 'unread'>('all');
  const [activeTab, setActiveTab] = useState<'log' | 'settings'>(() =>
    searchParams.get('tab') === 'settings' ? 'settings' : 'log'
  );
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (searchParams.get('tab') === 'settings' && effectiveRole === 'student') {
      setActiveTab('settings');
    }
  }, [searchParams, effectiveRole]);

  useEffect(() => {
    if (mode === 'admin' && !adminLoading && !adminProfile) {
      navigate('/admin/login', { replace: true });
    } else if (mode === 'student' && !studentToken) {
      navigate('/student/login', { replace: true });
    } else if (mode === 'auto' && !adminLoading && !adminProfile && !studentToken) {
      navigate('/', { replace: true });
    }
  }, [mode, adminLoading, adminProfile, studentToken, navigate]);

  const loadNotifications = useCallback(
    async (silent = false) => {
      if (!effectiveRole) return;
      if (effectiveRole === 'admin' && !adminProfile) return;
      if (effectiveRole === 'student' && !studentToken) return;

      try {
        if (!silent) setLoading(true);
        const res =
          effectiveRole === 'admin'
            ? await adminAuthFetch('/api/admin/notifications')
            : await studentFetch('/api/student/notifications');

        if (effectiveRole === 'student' && res.status === 401) {
          signOutStudent();
          navigate('/student/login', { replace: true });
          return;
        }

        const json = await res.json();
        if (!res.ok) {
          if (!silent) {
            setFeedback({ type: 'err', text: json.error || 'تعذر تحميل الإشعارات.' });
          }
          return;
        }
        setItems(json.notifications || []);
        setUnreadCount(Number(json.unreadCount || 0));
      } catch {
        if (!silent) {
          setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
        }
      } finally {
        setLoading(false);
      }
    },
    [effectiveRole, adminProfile, studentToken, studentFetch, signOutStudent, navigate]
  );

  useEffect(() => {
    if (effectiveRole === 'admin' && adminProfile) {
      void loadNotifications(false);
    } else if (effectiveRole === 'student' && studentToken) {
      void loadNotifications(false);
    }
  }, [effectiveRole, adminProfile, studentToken, loadNotifications]);

  // Silent background refresh every 15s so scheduled reminders appear automatically
  useEffect(() => {
    if (!effectiveRole) return;
    const interval = window.setInterval(() => {
      if (document.hidden) return;
      void loadNotifications(true);
    }, 15000);
    return () => window.clearInterval(interval);
  }, [effectiveRole, loadNotifications]);

  const handleMarkOneRead = async (id: number) => {
    if (!effectiveRole) return;
    const url =
      effectiveRole === 'admin'
        ? `/api/admin/notifications/${id}/read`
        : `/api/student/notifications/${id}/read`;
    const res =
      effectiveRole === 'admin'
        ? await adminAuthFetch(url, { method: 'PATCH' })
        : await studentFetch(url, { method: 'PATCH' });
    if (res.ok) {
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
  };

  const handleMarkAllRead = async () => {
    if (!effectiveRole) return;
    setFeedback(null);
    const url =
      effectiveRole === 'admin'
        ? '/api/admin/notifications/read-all'
        : '/api/student/notifications/read-all';
    const res =
      effectiveRole === 'admin'
        ? await adminAuthFetch(url, { method: 'PATCH' })
        : await studentFetch(url, { method: 'PATCH' });
    const json = await res.json();
    if (res.ok) {
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      setFeedback({ type: 'ok', text: json.message });
    }
  };

  const handleCheckReminders = async () => {
    setFeedback(null);
    setCheckingReminders(true);
    try {
      const res = await adminAuthFetch('/api/admin/reminders/check', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر فحص التذكيرات.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      await loadNotifications(false);
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setCheckingReminders(false);
    }
  };

  if (!effectiveRole) return null;
  if (effectiveRole === 'admin' && (adminLoading || !adminProfile)) return null;
  if (effectiveRole === 'student' && !studentToken) return null;

  const filteredItems = items.filter((n) => {
    if (filterMode === 'reminders') {
      return n.type === 'duty_reminder' || n.type === 'duty_reminder_test';
    }
    if (filterMode === 'unread') {
      return !n.isRead;
    }
    return true;
  });

  const switchTab = (next: 'log' | 'settings') => {
    setActiveTab(next);
    if (next === 'settings') {
      setSearchParams({ tab: 'settings' });
    } else {
      setSearchParams({});
    }
  };

  return (
    <DashboardLayout role={effectiveRole} pageTitle="سجل الإشعارات والتذكير بالمداومة">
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

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bell className="h-5 w-5 text-[#0D4A2E] dark:text-[#34D399]" />
          <div>
            <h2 className="font-display font-bold text-base">سجل الإشعارات</h2>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F] font-mono-num">
              الإشعارات غير المقروءة: {unreadCount}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {effectiveRole === 'student' && (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F2EFE6] dark:bg-[#17271F]">
              <button
                type="button"
                onClick={() => switchTab('log')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  activeTab === 'log'
                    ? 'bg-white dark:bg-[#0D4A2E] text-[#0D4A2E] dark:text-white shadow-xs'
                    : 'text-[#526158] dark:text-[#98AB9F]'
                }`}
              >
                سجل الإشعارات
              </button>
              <button
                type="button"
                onClick={() => switchTab('settings')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'settings'
                    ? 'bg-white dark:bg-[#0D4A2E] text-[#0D4A2E] dark:text-white shadow-xs'
                    : 'text-[#526158] dark:text-[#98AB9F]'
                }`}
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>إعدادات الإشعارات</span>
              </button>
            </div>
          )}

          {effectiveRole === 'admin' && (
            <button
              type="button"
              disabled={checkingReminders}
              onClick={handleCheckReminders}
              className="h-9 px-3.5 rounded-lg border border-[#C9971C]/45 text-[#A37408] dark:text-[#E0B034] inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-[#FFFDF7] dark:hover:bg-[#1A1A11] disabled:opacity-60 cursor-pointer"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>
                {checkingReminders
                  ? 'جارٍ فحص التذكيرات...'
                  : 'فحص تذكيرات المداومة (24 ساعة / ساعة / 15 دقيقة)'}
              </span>
            </button>
          )}

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="h-9 px-3.5 rounded-lg bg-[#0D4A2E] hover:bg-[#145C3A] text-white inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>تعليم الكل كمقروء</span>
            </button>
          )}
        </div>
      </section>

      {effectiveRole === 'student' && activeTab === 'settings' ? (
        <StudentNotificationSettings onNotificationSent={() => void loadNotifications(true)} />
      ) : (
        <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden">
          <div className="px-5 py-3 border-b border-[#F0ECE2] dark:border-[#1B2D24] flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `الكل (${items.length})` },
                {
                  id: 'reminders',
                  label: `تذكيرات المداومة (${items.filter((i) => i.type === 'duty_reminder' || i.type === 'duty_reminder_test').length})`,
                },
                { id: 'unread', label: `غير مقروءة (${unreadCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-[#0D4A2E] text-white'
                    : 'bg-[#FAF8F2] dark:bg-[#0B1310] text-[#526158] dark:text-[#98AB9F]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <Bell className="h-8 w-8 mx-auto text-[#526158]" />
              <p className="text-sm font-medium">لا توجد إشعارات مطابقة في صندوقك حالياً.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
              {filteredItems.map((n) => (
                <div
                  key={n.id}
                  className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    !n.isRead ? 'bg-[#F2FBF6]/70 dark:bg-[#12241B]/60' : ''
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-sm">{n.title}</h3>
                      {!n.isRead && (
                        <span className="text-[11px] font-bold text-[#0D4A2E] dark:text-[#34D399]">
                          · جديد
                        </span>
                      )}
                      {n.reminderKind && (
                        <span className="text-[11px] font-semibold text-[#A37408] dark:text-[#E0B034]">
                          ·{' '}
                          {n.reminderKind === 'before_24h'
                            ? 'تذكير 24 ساعة'
                            : n.reminderKind === 'before_1h'
                            ? 'تذكير ساعة واحدة'
                            : 'تذكير 15 دقيقة'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#526158] dark:text-[#98AB9F] leading-relaxed whitespace-pre-line">
                      {n.body}
                    </p>
                    <p className="text-[11px] text-[#6B7A70] dark:text-[#7E9286] font-mono-num">
                      {new Date(n.createdAt).toLocaleString('ar-MR')}
                    </p>
                  </div>

                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => handleMarkOneRead(n.id)}
                      className="h-8 px-3 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-white dark:hover:bg-[#17271F] cursor-pointer shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>تعليم كمقروء</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </DashboardLayout>
  );
}
