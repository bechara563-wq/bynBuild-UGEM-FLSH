import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  GraduationCap,
  IdCard,
  Info,
  Loader2,
  Megaphone,
  PlayCircle,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { InteractiveCalendar, type CalendarDutyEvent } from '../components/InteractiveCalendar';
import { StatCard } from '../components/StatCard';
import { StudentNotificationSettings } from '../components/StudentNotificationSettings';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { usePWA } from '../pwa/PWAContext';
import { StudentTutorialModal } from '../tutorial/StudentTutorialModal';
import { hasSeenOrCompletedTutorial } from '../tutorial/tutorialStorage';
import type { DashboardStatItem, StudentRecord, StudentSelfDutyItem } from '../types';
import { UGEM_BRAND } from '../utils/constants';
import { formatMauritanianPhone } from '../utils/validation';

interface StudentAssignmentItem {
  dutyId: number;
  title: string;
  dutyDate: string;
  weekdayAr: string;
  startTime: string;
  endTime: string;
  notes: string | null;
  status: string;
  confirmationStatus: string | null;
  confirmedAt: string | null;
  attendanceStatus: string | null;
}

interface StudentMeResponse {
  student: StudentRecord;
  card: { verificationToken: string; issuedAt: string; isRevoked: boolean } | null;
  assignments: StudentAssignmentItem[];
  selfDuties: StudentSelfDutyItem[];
  notifications: Array<{ id: number; title: string; body: string; isRead: boolean }>;
}

interface SlotAvailabilityInfo {
  weekdayAr: string | null;
  registeredCount: number;
  capacity: number;
  remaining: number;
  isFull: boolean;
  hasOverlap: boolean;
}

const CONFIRM_TEXT: Record<string, string> = {
  pending: 'بانتظار التأكيد',
  confirmed: 'تم التأكيد',
  excused: 'اعتذار عن المداومة',
};

const QUICK_SHIFTS = [
  { label: 'الفترة الصباحية', start: '08:00', end: '12:00' },
  { label: 'فترة الظهيرة', start: '12:00', end: '16:00' },
  { label: 'الفترة المسائية', start: '16:00', end: '20:00' },
];

const WEEKDAY_NAMES_SUNDAY_FIRST = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

function getLocalWeekdayLabel(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return '';
  }
  return WEEKDAY_NAMES_SUNDAY_FIRST[dt.getUTCDay()] || '';
}

export function StudentDashboardPage() {
  const navigate = useNavigate();
  const { studentToken, studentProfile, studentFetch, signOutStudent } = useAuth();
  const { isOnline } = usePWA();
  const [meData, setMeData] = useState<StudentMeResponse | null>(null);
  const [selfDuties, setSelfDuties] = useState<StudentSelfDutyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [deletingSelfId, setDeletingSelfId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add/Edit Self-Duty Modal state
  const [showSelfModal, setShowSelfModal] = useState(false);
  const [editingSelfDuty, setEditingSelfDuty] = useState<StudentSelfDutyItem | null>(null);
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formStartTime, setFormStartTime] = useState('08:00');
  const [formEndTime, setFormEndTime] = useState('12:00');
  const [formNotes, setFormNotes] = useState('');
  const [savingSelfDuty, setSavingSelfDuty] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<SlotAvailabilityInfo | null>(null);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [tutorialModalOpen, setTutorialModalOpen] = useState(false);

  useEffect(() => {
    if (studentToken && !hasSeenOrCompletedTutorial()) {
      setTutorialModalOpen(true);
    }
  }, [studentToken]);

  const loadAll = useCallback(async () => {
    if (!studentToken) return;
    try {
      const [meRes, selfRes] = await Promise.all([
        studentFetch('/api/student/me'),
        studentFetch('/api/student/self-duties'),
      ]);
      if (meRes.status === 401 || meRes.status === 403) {
        signOutStudent();
        navigate('/student/login', { replace: true });
        return;
      }
      const meJson = await meRes.json().catch(() => ({}));
      const selfJson = await selfRes.json().catch(() => ({}));
      if (meRes.ok) {
        setMeData(meJson);
      }
      if (selfRes.ok && Array.isArray(selfJson.duties)) {
        setSelfDuties(selfJson.duties);
      } else if (meRes.ok && Array.isArray(meJson.selfDuties)) {
        setSelfDuties(meJson.selfDuties);
      }
    } finally {
      setLoading(false);
    }
  }, [studentToken, studentFetch, signOutStudent, navigate]);

  useEffect(() => {
    if (!studentToken) {
      navigate('/student/login', { replace: true });
      return;
    }
    void loadAll();
  }, [studentToken, navigate, loadAll]);

  // Live availability check when self-duty modal is open
  useEffect(() => {
    if (!showSelfModal || !studentToken) return;
    if (!formDate || !formStartTime || !formEndTime || formStartTime >= formEndTime) {
      setAvailability(null);
      return;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        setCheckingAvailability(true);
        const params = new URLSearchParams({
          date: formDate,
          startTime: formStartTime,
          endTime: formEndTime,
        });
        if (editingSelfDuty) {
          params.set('excludeId', String(editingSelfDuty.id));
        }
        const res = await studentFetch(`/api/student/self-duties/availability?${params.toString()}`);
        const json = await res.json().catch(() => ({}));
        if (active && res.ok) {
          setAvailability(json);
        }
      } catch {
        if (active) setAvailability(null);
      } finally {
        if (active) setCheckingAvailability(false);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [showSelfModal, formDate, formStartTime, formEndTime, editingSelfDuty, studentToken, studentFetch]);

  const openCreateSelfModal = () => {
    setEditingSelfDuty(null);
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormStartTime('08:00');
    setFormEndTime('12:00');
    setFormNotes('');
    setModalError(null);
    setAvailability(null);
    setShowSelfModal(true);
  };

  const openEditSelfModal = (duty: StudentSelfDutyItem) => {
    setEditingSelfDuty(duty);
    setFormDate(duty.date);
    setFormStartTime(duty.startTime);
    setFormEndTime(duty.endTime);
    setFormNotes(duty.notes || '');
    setModalError(null);
    setAvailability(null);
    setShowSelfModal(true);
  };

  const handleSaveSelfDuty = async (event: React.FormEvent) => {
    event.preventDefault();
    setModalError(null);
    setFeedback(null);

    if (!isOnline) {
      setModalError('لا يمكن تسجيل أو تعديل المداومات دون اتصال مباشر بالإنترنت.');
      return;
    }

    if (!formDate) {
      setModalError('يُرجى اختيار تاريخ المداومة.');
      return;
    }
    if (!formStartTime || !formEndTime || formStartTime >= formEndTime) {
      setModalError('يجب أن تكون ساعة نهاية المداومة بعد ساعة البداية.');
      return;
    }

    setSavingSelfDuty(true);
    try {
      const url = editingSelfDuty
        ? `/api/student/self-duties/${editingSelfDuty.id}`
        : '/api/student/self-duties';
      const method = editingSelfDuty ? 'PATCH' : 'POST';

      const res = await studentFetch(url, {
        method,
        body: JSON.stringify({
          date: formDate,
          startTime: formStartTime,
          endTime: formEndTime,
          notes: formNotes.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(json.error || 'تعذر حفظ المداومة.');
        return;
      }

      setShowSelfModal(false);
      setFeedback({
        type: 'ok',
        text: json.message || 'تم تسجيل واعتماد المداومة تلقائياً بنجاح.',
      });
      await loadAll();
    } catch {
      setModalError('تعذر الاتصال بالخادم.');
    } finally {
      setSavingSelfDuty(false);
    }
  };

  const handleDeleteSelfDuty = async (dutyId: number) => {
    if (!isOnline) {
      setFeedback({ type: 'err', text: 'لا يمكن حذف المداومة دون اتصال مباشر بالإنترنت.' });
      return;
    }
    setFeedback(null);
    setDeletingSelfId(dutyId);
    try {
      const res = await studentFetch(`/api/student/self-duties/${dutyId}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر حذف المداومة.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message || 'تم حذف المداومة بنجاح.' });
      await loadAll();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setDeletingSelfId(null);
    }
  };

  const handleConfirmDuty = async (dutyId: number) => {
    if (!isOnline) {
      setFeedback({ type: 'err', text: 'لا يمكن تأكيد المداومة دون اتصال مباشر بالإنترنت.' });
      return;
    }
    setFeedback(null);
    setConfirmingId(dutyId);
    try {
      const res = await studentFetch(`/api/student/duties/${dutyId}/confirm`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر تأكيد المداومة.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      await loadAll();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setConfirmingId(null);
    }
  };

  if (!studentToken || !studentProfile) {
    return null;
  }

  const profile = meData?.student || studentProfile;
  const assignments = meData?.assignments || [];
  const notifications = meData?.notifications || [];

  const calendarEvents: CalendarDutyEvent[] = [
    ...selfDuties.map((sd) => ({
      dutyId: 1000000 + sd.id,
      title: 'مداومتي الذاتية',
      dutyDate: sd.date,
      weekdayAr: sd.weekdayAr,
      startTime: sd.startTime,
      endTime: sd.endTime,
      dutyStatus: sd.status,
      studentId: profile.id,
      studentName: profile.fullName,
      confirmationStatus: sd.status === 'confirmed' ? 'confirmed' : null,
      attendanceStatus: null,
    })),
    ...assignments.map((a) => ({
      dutyId: a.dutyId,
      title: a.title,
      dutyDate: a.dutyDate,
      weekdayAr: a.weekdayAr,
      startTime: a.startTime,
      endTime: a.endTime,
      dutyStatus: a.status,
      studentId: profile.id,
      studentName: profile.fullName,
      confirmationStatus: a.confirmationStatus,
      attendanceStatus: a.attendanceStatus,
    })),
  ];

  const confirmedSelfCount = selfDuties.filter((d) => d.status === 'confirmed').length;
  const confirmedAssignedCount = assignments.filter((a) => a.confirmationStatus === 'confirmed').length;

  const studentStats: DashboardStatItem[] = [
    {
      id: 'my_self_duties',
      label: 'مداوماتي المسجلة',
      value: confirmedSelfCount,
      subtitle: 'اعتماد فوري ومباشر',
      tone: 'green',
    },
    {
      id: 'my_upcoming',
      label: 'المداومات المسندة',
      value: assignments.length,
      subtitle: 'مناوبات مسندة من الإدارة',
      tone: 'gold',
    },
    {
      id: 'my_confirmed',
      label: 'إجمالي المؤكدة',
      value: confirmedSelfCount + confirmedAssignedCount,
      subtitle: 'مداومات معتمدة في جدولك',
      tone: 'green',
    },
    {
      id: 'my_notices',
      label: 'الإشعارات غير المقروءة',
      value: notifications.filter((n) => !n.isRead).length,
      subtitle: 'تنبيهات المداومة والإعلانات',
      tone: 'neutral',
    },
  ];

  const todayMinDate = new Date().toISOString().slice(0, 10);
  const selectedWeekdayLabel = getLocalWeekdayLabel(formDate);

  return (
    <DashboardLayout role="student" pageTitle="لوحة تحكم الطالب">
      <section className="rounded-2xl border border-[#EAB308]/55 dark:border-[#C9971C]/45 bg-white dark:bg-[#111D17] overflow-hidden shadow-xs">
        <div className="grid grid-cols-12 h-1.5" aria-hidden="true">
          <div className="col-span-3 bg-[#DC2626]" />
          <div className="col-span-5 bg-[#FACC15]" />
          <div className="col-span-4 bg-[#15803D]" />
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="shrink-0 rounded-full p-1 bg-[#FEF9C3]/70 dark:bg-[#272009] border border-[#EAB308]/60">
                <AnimatedLogo size="lg" animated />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="text-[#0D4A2E] dark:text-[#34D399]">
                    {UGEM_BRAND.fullNameAr}
                  </span>
                  <span aria-hidden="true" className="text-[#EAB308]">
                    ·
                  </span>
                  <span className="font-display font-bold text-[#DC2626] dark:text-[#F87171]">
                    {UGEM_BRAND.shortName}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 mt-1">
                  <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#142019] dark:text-[#ECF2EE]">
                    مرحباً، {profile.fullName}
                  </h2>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] dark:text-[#34D399]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>عضوية نشطة</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={openCreateSelfModal}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#15803D] hover:bg-[#0D4A2E] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#FACC15]" />
                <span>إضافة مداومة</span>
              </button>

              <Link
                to="/student/notifications"
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] text-xs font-semibold transition-colors"
              >
                <Bell className="h-4 w-4 text-[#C9971C]" />
                <span>سجل الإشعارات</span>
              </Link>

              <Link
                to="/student/card"
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <IdCard className="h-4 w-4 text-[#FACC15]" />
                <span>بطاقتي الرقمية</span>
              </Link>

              <button
                type="button"
                onClick={() => setTutorialModalOpen(true)}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#EAB308]/70 bg-[#FEFCE8] dark:bg-[#1D1A0B] hover:bg-[#FEF08A]/70 text-[#0D4A2E] dark:text-[#FACC15] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <PlayCircle className="h-4 w-4 text-[#C9971C] dark:text-[#FACC15]" />
                <span>كيف أستخدم النظام؟</span>
              </button>

              <PWAInstallButton variant="compact" />
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-4 border-t border-[#EAB308]/25 dark:border-[#C9971C]/20 text-xs">
            <div className="rounded-xl bg-[#FEFCE8]/80 dark:bg-[#191C10] border border-[#EAB308]/35 dark:border-[#C9971C]/25 px-3.5 py-2.5">
              <dt className="text-[#714E05] dark:text-[#FDE047] font-semibold">الرقم الجامعي</dt>
              <dd className="font-bold font-mono-num text-sm text-[#142019] dark:text-[#ECF2EE] mt-0.5">
                {profile.universityId}
              </dd>
            </div>
            <div className="rounded-xl bg-[#F0FDF4]/85 dark:bg-[#102218] border border-[#15803D]/25 dark:border-[#28995F]/30 px-3.5 py-2.5">
              <dt className="text-[#0D4A2E] dark:text-[#34D399] font-semibold">الكلية</dt>
              <dd className="font-semibold text-sm text-[#142019] dark:text-[#ECF2EE] mt-0.5 truncate">
                {profile.faculty}
              </dd>
            </div>
            <div className="rounded-xl bg-[#F0FDF4]/85 dark:bg-[#102218] border border-[#15803D]/25 dark:border-[#28995F]/30 px-3.5 py-2.5">
              <dt className="text-[#0D4A2E] dark:text-[#34D399] font-semibold">التخصص</dt>
              <dd className="font-semibold text-sm text-[#142019] dark:text-[#ECF2EE] mt-0.5 truncate">
                {profile.major}
              </dd>
            </div>
            <div className="rounded-xl bg-[#FEFCE8]/80 dark:bg-[#191C10] border border-[#EAB308]/35 dark:border-[#C9971C]/25 px-3.5 py-2.5">
              <dt className="text-[#714E05] dark:text-[#FDE047] font-semibold">المستوى الدراسي</dt>
              <dd className="font-semibold text-sm text-[#142019] dark:text-[#ECF2EE] mt-0.5 truncate">
                {profile.academicLevel}
              </dd>
            </div>
            <div className="rounded-xl bg-[#FEF2F2]/75 dark:bg-[#231416] border border-[#DC2626]/25 dark:border-[#DC2626]/30 px-3.5 py-2.5">
              <dt className="text-[#991B1B] dark:text-[#FCA5A5] font-semibold flex items-center gap-1">
                <GraduationCap className="h-3.5 w-3.5" />
                <span>رقم الهاتف</span>
              </dt>
              <dd
                className="font-bold font-mono-num text-sm text-[#142019] dark:text-[#ECF2EE] mt-0.5 text-right"
                dir="ltr"
              >
                {formatMauritanianPhone(profile.phone)}
              </dd>
            </div>
          </dl>
        </div>
      </section>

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

      {loading ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {studentStats.map((item) => (
              <StatCard key={item.id} item={item} />
            ))}
          </section>

          {/* Self-Service Duties Section ("مداوماتي") */}
          <section
            id="my-self-duties"
            className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <CalendarPlus className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
                  <h3 className="font-display font-bold text-base">مداوماتي</h3>
                </div>
                <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
                  سجّل مداومتك باختيار اليوم والتوقيت المناسب، وتُعتمد مباشرة دون انتظار موافقة (بحد أقصى 10 طلاب في الفترة الواحدة).
                </p>
              </div>

              <button
                type="button"
                onClick={openCreateSelfModal}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة مداومة</span>
              </button>
            </div>

            {selfDuties.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E2DDD0] dark:border-[#23382D] py-8 px-4 text-center space-y-2">
                <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
                  لم تقم بتسجيل أي مداومة ذاتية بعد. يمكنك إضافة مداومة جديدة في أي يوم متاح.
                </p>
                <button
                  type="button"
                  onClick={openCreateSelfModal}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>سجّل أول مداومة الآن</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {selfDuties.map((sd) => (
                  <div
                    key={sd.id}
                    className="rounded-xl border border-[#EDE9DF] dark:border-[#1E3127] bg-[#FAF8F2]/50 dark:bg-[#0B1310]/40 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display font-bold text-sm text-[#142019] dark:text-[#ECF2EE]">
                          {sd.weekdayAr} · <span className="font-mono-num">{sd.date}</span>
                        </p>
                        <p className="text-xs font-mono-num text-[#526158] dark:text-[#98AB9F] flex items-center gap-1.5 mt-1">
                          <Clock className="h-3.5 w-3.5" />
                          <span>
                            {sd.startTime} — {sd.endTime}
                          </span>
                        </p>
                      </div>

                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                          sd.status === 'confirmed'
                            ? 'bg-[#F2FBF6] text-[#15803D] dark:bg-[#11261B] dark:text-[#34D399]'
                            : 'bg-[#FEF2F2] text-[#B91C1C] dark:bg-[#2A1215] dark:text-[#F87171]'
                        }`}
                      >
                        {sd.status === 'confirmed' ? 'مؤكدة' : 'ملغاة'}
                      </span>
                    </div>

                    {sd.notes && (
                      <p className="text-xs text-[#6B7A70] dark:text-[#7E9286]">
                        ملاحظات: {sd.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EDE9DF] dark:border-[#1E3127]">
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#526158] dark:text-[#98AB9F]">
                        <Users className="h-3.5 w-3.5" />
                        <span>
                          المسجلون في الفترة: {sd.slotRegisteredCount ?? 1} / {sd.maxCapacity ?? 10}
                        </span>
                      </span>

                      <div className="flex items-center gap-1.5">
                        {sd.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => openEditSelfModal(sd)}
                            className="h-8 px-2.5 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] inline-flex items-center gap-1 text-xs font-semibold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>تعديل</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={deletingSelfId === sd.id}
                          onClick={() => void handleDeleteSelfDuty(sd.id)}
                          className="h-8 px-2.5 rounded-lg border border-[#B91C1C]/30 text-[#B91C1C] dark:text-[#F87171] inline-flex items-center gap-1 text-xs font-semibold hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] disabled:opacity-50 cursor-pointer"
                        >
                          {deletingSelfId === sd.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section id="duties" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
                  <h3 className="font-display font-bold text-sm">مداوماتي المكلف بها</h3>
                </div>
              </div>

              {assignments.length === 0 ? (
                <p className="text-xs text-[#526158] dark:text-[#98AB9F] py-6 text-center">
                  لا توجد مداومات مسندة إليك حالياً من الإدارة.
                </p>
              ) : (
                <div className="space-y-3">
                  {assignments.map((a) => (
                    <div
                      key={a.dutyId}
                      className="rounded-xl border border-[#EDE9DF] dark:border-[#1E3127] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <Link
                            to={`/duties/${a.dutyId}`}
                            className="font-bold text-sm hover:underline text-[#142019] dark:text-[#ECF2EE]"
                          >
                            {a.title}
                          </Link>
                          <p className="text-xs text-[#526158] dark:text-[#98AB9F] mt-1 font-mono-num">
                            {a.weekdayAr} · {a.dutyDate} · {a.startTime} — {a.endTime}
                          </p>
                          {a.notes && (
                            <p className="text-xs text-[#6B7A70] dark:text-[#7E9286] mt-1">
                              {a.notes}
                            </p>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399]">
                          {CONFIRM_TEXT[a.confirmationStatus || 'pending'] || 'بانتظار التأكيد'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F5F2EA] dark:border-[#1B2D24]">
                        <Link
                          to={`/duties/${a.dutyId}`}
                          className="text-xs font-semibold text-[#526158] dark:text-[#98AB9F] hover:underline"
                        >
                          عرض التفاصيل الكاملة
                        </Link>

                        {a.status !== 'cancelled' && a.confirmationStatus !== 'confirmed' && (
                          <button
                            type="button"
                            disabled={confirmingId === a.dutyId}
                            onClick={() => handleConfirmDuty(a.dutyId)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                          >
                            {confirmingId === a.dutyId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            <span>تأكيد المداومة</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  <p className="flex items-center gap-1.5 text-[11px] text-[#526158] dark:text-[#98AB9F]">
                    <Info className="h-3.5 w-3.5 shrink-0 text-[#C9971C]" />
                    <span>تأكيد المداومة لا يعني تسجيل الحضور الفعلي.</span>
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
                <Megaphone className="h-4 w-4 text-[#C9971C] dark:text-[#E0B034]" />
                <h3 className="font-display font-bold text-sm">الإشعارات والتنبيهات</h3>
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-[#526158] dark:text-[#98AB9F] py-6 text-center">
                  لا توجد إشعارات جديدة في حسابك.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {notifications.map((n) => (
                    <li key={n.id} className="pb-2 border-b border-[#F5F2EA] dark:border-[#1B2D24]">
                      <p className="font-semibold">{n.title}</p>
                      <p className="text-[#526158] dark:text-[#98AB9F]">{n.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <StudentNotificationSettings onNotificationSent={() => void loadAll()} />

          <div id="calendar">
            <InteractiveCalendar events={calendarEvents} loading={loading} />
          </div>
        </>
      )}

      {showSelfModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <div>
                <h3 className="font-display font-bold text-lg">
                  {editingSelfDuty ? 'تعديل المداومة' : 'إضافة مداومة جديدة'}
                </h3>
                <p className="text-xs text-[#526158] dark:text-[#98AB9F] mt-0.5">
                  تُعتمد المداومة فوراً بمجرد الحفظ في حال عدم التعارض وتوفر المقاعد.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSelfModal(false)}
                className="h-8 w-8 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="rounded-xl border border-[#B91C1C]/45 bg-[#FEF2F2] dark:bg-[#2A1215] p-3.5 flex items-start gap-2 text-xs text-[#B91C1C] dark:text-[#F87171]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveSelfDuty} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="self-duty-date" className="block text-xs font-semibold">
                    تاريخ المداومة
                  </label>
                  {selectedWeekdayLabel && (
                    <span className="text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399]">
                      اليوم: {selectedWeekdayLabel}
                    </span>
                  )}
                </div>
                <input
                  id="self-duty-date"
                  type="date"
                  dir="ltr"
                  required
                  min={todayMinDate}
                  value={formDate}
                  onChange={(e) => {
                    setFormDate(e.target.value);
                    if (modalError) setModalError(null);
                  }}
                  className="w-full h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-sm font-mono-num"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#526158] dark:text-[#98AB9F]">
                  فترات مقترحة سريعة:
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {QUICK_SHIFTS.map((shift) => {
                    const active = formStartTime === shift.start && formEndTime === shift.end;
                    return (
                      <button
                        key={shift.label}
                        type="button"
                        onClick={() => {
                          setFormStartTime(shift.start);
                          setFormEndTime(shift.end);
                          if (modalError) setModalError(null);
                        }}
                        className={`rounded-xl border px-2 py-2 text-center text-[11px] transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0D4A2E] bg-[#0D4A2E] text-white font-semibold'
                            : 'border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] hover:border-[#0D4A2E]/50'
                        }`}
                      >
                        <p>{shift.label}</p>
                        <p className="font-mono-num mt-0.5 opacity-90">
                          {shift.start} - {shift.end}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="self-duty-start" className="block text-xs font-semibold mb-1.5">
                    ساعة البداية
                  </label>
                  <input
                    id="self-duty-start"
                    type="time"
                    dir="ltr"
                    required
                    value={formStartTime}
                    onChange={(e) => {
                      setFormStartTime(e.target.value);
                      if (modalError) setModalError(null);
                    }}
                    className="w-full h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="self-duty-end" className="block text-xs font-semibold mb-1.5">
                    ساعة النهاية
                  </label>
                  <input
                    id="self-duty-end"
                    type="time"
                    dir="ltr"
                    required
                    value={formEndTime}
                    onChange={(e) => {
                      setFormEndTime(e.target.value);
                      if (modalError) setModalError(null);
                    }}
                    className="w-full h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>

              {/* Live Slot Availability Banner */}
              <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] p-3 text-xs">
                {checkingAvailability ? (
                  <span className="inline-flex items-center gap-2 text-[#526158] dark:text-[#98AB9F]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>جارٍ التحقق من المقاعد المتاحة والتعارضات...</span>
                  </span>
                ) : availability ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        المسجلون في هذه الفترة:{' '}
                        <span className="font-mono-num">
                          {availability.registeredCount} / {availability.capacity}
                        </span>
                      </span>
                      <span
                        className={`font-semibold ${
                          availability.isFull
                            ? 'text-[#B91C1C] dark:text-[#F87171]'
                            : 'text-[#15803D] dark:text-[#34D399]'
                        }`}
                      >
                        {availability.isFull
                          ? 'مكتملة'
                          : `متاح ${availability.remaining} مقعد`}
                      </span>
                    </div>
                    {availability.isFull && (
                      <p className="text-[#B91C1C] dark:text-[#F87171] font-semibold">
                        اكتمل العدد، هذه الفترة تضم 10 طلاب
                      </p>
                    )}
                    {availability.hasOverlap && (
                      <p className="text-[#B91C1C] dark:text-[#F87171] font-semibold">
                        لديك مداومة مسجلة بالفعل في هذا اليوم تتعارض مع نفس التوقيت.
                      </p>
                    )}
                  </div>
                ) : (
                  <span className="text-[#526158] dark:text-[#98AB9F]">
                    الحد الأقصى المسموح به في نفس الفترة الزمنية هو 10 طلاب.
                  </span>
                )}
              </div>

              <div>
                <label htmlFor="self-duty-notes" className="block text-xs font-semibold mb-1.5">
                  ملاحظات (اختياري)
                </label>
                <textarea
                  id="self-duty-notes"
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="أي ملاحظات إضافية عن المداومة..."
                  className="w-full rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSelfModal(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingSelfDuty || Boolean(availability?.isFull) || Boolean(availability?.hasOverlap)}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingSelfDuty
                    ? 'جارٍ الحفظ والاعتماد...'
                    : editingSelfDuty
                    ? 'حفظ التعديلات'
                    : 'حفظ واعتماد المداومة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <StudentTutorialModal
        open={tutorialModalOpen}
        onClose={() => setTutorialModalOpen(false)}
      />
    </DashboardLayout>
  );
}
