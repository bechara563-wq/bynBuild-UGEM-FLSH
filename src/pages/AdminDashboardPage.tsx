import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, Bell, CalendarClock, ClipboardCheck, KeyRound, Loader2, Shield, Users } from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { AssetNotice } from '../components/AssetNotice';
import { InteractiveCalendar, type CalendarDutyEvent } from '../components/InteractiveCalendar';
import { LiveSelfDutiesManager } from '../components/LiveSelfDutiesManager';
import { StatCard } from '../components/StatCard';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';
import type { DashboardStatItem } from '../types';

interface StatsResponse {
  stats: {
    totalStudents: number;
    activeStudents: number;
    admins: number;
    todayDuties: number;
    upcomingDuties: number;
    confirmedDuties: number;
    unconfirmedDuties: number;
    presentCount: number;
    absentCount: number;
    lateCount: number;
    excusesCount: number;
    swapsCount: number;
  };
  recentLogs: Array<{
    id: number;
    actorName: string;
    actionType: string;
    actionLabelAr?: string;
    entityType: string;
    createdAt: string;
  }>;
  upcomingDuties: Array<{
    id: number;
    title: string;
    dutyDate: string;
    weekdayAr: string;
    startTime: string;
    endTime: string;
  }>;
  recentNotifications: Array<{
    id: number;
    title: string;
    body: string;
    createdAt: string;
  }>;
}

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const { adminProfile, adminLoading } = useAuth();
  const [data, setData] = useState<StatsResponse | null>(null);
  const [calendarEvents, setCalendarEvents] = useState<CalendarDutyEvent[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!adminLoading && !adminProfile) {
      navigate('/admin/login', { replace: true });
    }
  }, [adminLoading, adminProfile, navigate]);

  const loadDashboard = useCallback(async (silent = false) => {
    if (!adminProfile) return;
    try {
      if (!silent) setLoadingStats(true);
      const [statsRes, calRes] = await Promise.all([
        adminAuthFetch('/api/admin/dashboard-stats'),
        adminAuthFetch('/api/admin/calendar'),
      ]);
      const statsJson = await statsRes.json();
      const calJson = await calRes.json();

      if (!statsRes.ok) {
        setError(statsJson.error || 'تعذر تحميل الإحصائيات.');
        return;
      }
      setData(statsJson);
      if (calRes.ok) setCalendarEvents(calJson.events || []);
    } catch {
      if (!silent) setError('تعذر الاتصال بالخادم.');
    } finally {
      setLoadingStats(false);
    }
  }, [adminProfile]);

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  if (adminLoading || !adminProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F2] dark:bg-[#0B1310]">
        <Loader2 className="h-7 w-7 animate-spin text-[#0D4A2E]" />
      </div>
    );
  }

  const s = data?.stats;
  const statCards: DashboardStatItem[] = [
    { id: 'total_students', label: 'إجمالي الطلبة', value: s?.totalStudents ?? 0, subtitle: 'مسجلون في قاعدة البيانات', tone: 'green' },
    { id: 'active_students', label: 'الطلبة النشطون', value: s?.activeStudents ?? 0, subtitle: 'حسابات مفعّلة حالياً', tone: 'green' },
    { id: 'admins', label: 'عدد المسؤولين', value: s?.admins ?? 0, subtitle: 'مشرفون نشطون في النظام', tone: 'gold' },
    { id: 'today_duties', label: 'مداومات اليوم', value: s?.todayDuties ?? 0, subtitle: 'مجدولة لهذا اليوم', tone: 'neutral' },
    { id: 'upcoming_duties', label: 'المداومات القادمة', value: s?.upcomingDuties ?? 0, subtitle: 'مناوبات قادمة مجدولة', tone: 'neutral' },
    { id: 'confirmed_duties', label: 'المداومات المؤكدة', value: s?.confirmedDuties ?? 0, subtitle: 'تأكيدات الطلبة المسجلة', tone: 'green' },
    { id: 'unconfirmed_duties', label: 'المداومات غير المؤكدة', value: s?.unconfirmedDuties ?? 0, subtitle: 'بانتظار تأكيد الطالب', tone: 'gold' },
    { id: 'present_count', label: 'الحاضرون', value: s?.presentCount ?? 0, subtitle: 'سجل الحضور الفعلي', tone: 'green' },
    { id: 'absent_count', label: 'الغائبون', value: s?.absentCount ?? 0, subtitle: 'سجل الغياب الفعلي', tone: 'crimson' },
    { id: 'late_count', label: 'المتأخرون', value: s?.lateCount ?? 0, subtitle: 'سجل التأخر الفعلي', tone: 'gold' },
    { id: 'excuses_count', label: 'الأعذار', value: s?.excusesCount ?? 0, subtitle: 'إجمالي طلبات الاعتذار', tone: 'neutral' },
    { id: 'swaps_count', label: 'طلبات التبديل', value: s?.swapsCount ?? 0, subtitle: 'إجمالي طلبات التبديل', tone: 'neutral' },
  ];

  return (
    <DashboardLayout
      role="admin"
      pageTitle={adminProfile.isSuperAdmin ? 'لوحة تحكم الرئيس الأعلى' : 'لوحة تحكم المسؤول'}
    >
      <AssetNotice />

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <AnimatedLogo size="md" animated />
          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl">
              مرحباً، {adminProfile.fullName}
            </h2>
            <p className="text-xs sm:text-sm text-[#526158] dark:text-[#98AB9F] mt-1">
              {adminProfile.titleAr} · {adminProfile.email}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin/duties"
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#0D4A2E] text-white text-xs font-semibold hover:bg-[#145C3A] transition-colors"
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>إدارة المداومات</span>
          </Link>
          {(adminProfile.isSuperAdmin || adminProfile.permissions.includes('manage_students')) && (
            <Link
              to="/admin/students"
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] text-xs font-semibold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] transition-colors"
            >
              <Users className="h-4 w-4" />
              <span>إدارة الطلبة</span>
            </Link>
          )}
          {adminProfile.isSuperAdmin && (
            <>
              <Link
                to="/admin/security"
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#C9971C]/50 bg-[#FEFCE8]/70 dark:bg-[#191C10] text-xs font-semibold hover:bg-[#FEF9C3] dark:hover:bg-[#232612] transition-colors"
              >
                <KeyRound className="h-4 w-4 text-[#C9971C]" />
                <span>إعدادات الأمان</span>
              </Link>
              <Link
                to="/admin/admins"
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] text-xs font-semibold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] transition-colors"
              >
                <Shield className="h-4 w-4 text-[#C9971C]" />
                <span>المسؤولون</span>
              </Link>
            </>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] dark:bg-[#2A1215] p-4 text-xs text-[#B91C1C] dark:text-[#F87171]">
          {error}
        </div>
      )}

      {loadingStats ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <section aria-label="إحصائيات النظام الفعلية">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {statCards.map((item) => (
              <StatCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}

      <LiveSelfDutiesManager
        canEdit={Boolean(
          adminProfile.isSuperAdmin || adminProfile.permissions.includes('edit_duties')
        )}
        onDataMutated={() => void loadDashboard(true)}
      />

      <div id="calendar">
        <InteractiveCalendar events={calendarEvents} loading={loadingStats} />
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
            <Activity className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
            <h3 className="font-display font-bold text-sm">آخر العمليات الإدارية</h3>
          </div>
          {data?.recentLogs && data.recentLogs.length > 0 ? (
            <ul className="space-y-2.5 text-xs">
              {data.recentLogs.map((log) => (
                <li
                  key={log.id}
                  className="flex items-center justify-between gap-2 pb-2 border-b border-[#F5F2EA] dark:border-[#1B2D24] last:border-b-0 last:pb-0"
                >
                  <div>
                    <p className="font-semibold">{log.actorName}</p>
                    <p className="text-[#526158] dark:text-[#98AB9F]">
                      {log.actionLabelAr || log.actionType}
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] text-[#6B7A70]">
                    {new Date(log.createdAt).toLocaleDateString('ar-MR')}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#526158] dark:text-[#98AB9F] py-6 text-center">
              لا توجد عمليات مسجلة بعد.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
            <CalendarClock className="h-4 w-4 text-[#C9971C] dark:text-[#E0B034]" />
            <h3 className="font-display font-bold text-sm">المداومات القادمة</h3>
          </div>
          {data?.upcomingDuties && data.upcomingDuties.length > 0 ? (
            <ul className="space-y-2.5 text-xs">
              {data.upcomingDuties.map((duty) => (
                <li
                  key={duty.id}
                  className="flex items-center justify-between gap-2 pb-2 border-b border-[#F5F2EA] dark:border-[#1B2D24] last:border-b-0"
                >
                  <Link to={`/duties/${duty.id}`} className="hover:underline">
                    <p className="font-semibold">{duty.title}</p>
                    <p className="text-[#526158] dark:text-[#98AB9F]">
                      {duty.weekdayAr} · {duty.dutyDate}
                    </p>
                  </Link>
                  <span className="font-mono-num">
                    {duty.startTime} - {duty.endTime}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#526158] dark:text-[#98AB9F] py-6 text-center">
              لا توجد مداومات مجدولة بعد.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
            <Bell className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
            <h3 className="font-display font-bold text-sm">آخر الإشعارات</h3>
          </div>
          {data?.recentNotifications && data.recentNotifications.length > 0 ? (
            <ul className="space-y-2.5 text-xs">
              {data.recentNotifications.map((n) => (
                <li key={n.id} className="pb-2 border-b border-[#F5F2EA] dark:border-[#1B2D24] last:border-b-0">
                  <p className="font-semibold">{n.title}</p>
                  <p className="text-[#526158] dark:text-[#98AB9F]">{n.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#526158] dark:text-[#98AB9F] py-6 text-center">
              لا توجد إشعارات حالياً.
            </p>
          )}
        </div>
      </section>
    </DashboardLayout>
  );
}
