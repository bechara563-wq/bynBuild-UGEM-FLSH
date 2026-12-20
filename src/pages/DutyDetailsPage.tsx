import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Clock, Info, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

interface AdminDutyDetail {
  id: number;
  title: string;
  dutyDate: string;
  weekdayAr: string;
  startTime: string;
  endTime: string;
  notes: string | null;
  status: string;
  assignments: Array<{
    studentId: number;
    fullName: string;
    universityId: string;
    faculty: string;
    major: string;
    academicLevel: string;
    confirmationStatus: string | null;
    confirmedAt: string | null;
    attendanceStatus: string | null;
  }>;
}

interface StudentDutyDetail {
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

const CONFIRM_TEXT: Record<string, string> = {
  pending: 'بانتظار التأكيد',
  confirmed: 'تم التأكيد',
  excused: 'اعتذار عن المداومة',
};

const ATTENDANCE_TEXT: Record<string, string> = {
  present: 'حاضر',
  absent: 'غائب',
  late: 'متأخر',
  excused: 'معذور',
};

export function DutyDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { adminProfile, adminLoading, studentToken, studentFetch } = useAuth();

  const [adminDuty, setAdminDuty] = useState<AdminDutyDetail | null>(null);
  const [studentDuty, setStudentDuty] = useState<StudentDutyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const isAdminMode = Boolean(adminProfile);
  const role: 'admin' | 'student' = isAdminMode ? 'admin' : 'student';

  useEffect(() => {
    if (!adminLoading && !adminProfile && !studentToken) {
      navigate('/', { replace: true });
    }
  }, [adminLoading, adminProfile, studentToken, navigate]);

  const loadDetails = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      if (adminProfile) {
        const res = await adminAuthFetch(`/api/admin/duties/${id}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'تعذر تحميل تفاصيل المداومة.');
          return;
        }
        setAdminDuty(json.duty);
      } else if (studentToken) {
        const res = await studentFetch(`/api/student/duties/${id}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'تعذر تحميل تفاصيل المداومة.');
          return;
        }
        setStudentDuty(json.duty);
      }
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, [id, adminProfile, studentToken, studentFetch]);

  useEffect(() => {
    if (adminProfile || studentToken) {
      void loadDetails();
    }
  }, [adminProfile, studentToken, loadDetails]);

  const handleConfirmDuty = async () => {
    if (!id) return;
    setConfirming(true);
    setError(null);
    setConfirmMessage(null);
    try {
      const res = await studentFetch(`/api/student/duties/${id}/confirm`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'تعذر تأكيد المداومة.');
        return;
      }
      setConfirmMessage(json.message);
      await loadDetails();
    } finally {
      setConfirming(false);
    }
  };

  if (adminLoading || (!adminProfile && !studentToken)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F2] dark:bg-[#0B1310]">
        <Loader2 className="h-7 w-7 animate-spin text-[#0D4A2E]" />
      </div>
    );
  }

  return (
    <DashboardLayout role={role} pageTitle="تفاصيل المداومة">
      <div>
        <Link
          to={isAdminMode ? '/admin/duties' : '/dashboard/student'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline"
        >
          <ArrowRight className="h-4 w-4" />
          <span>{isAdminMode ? 'العودة إلى إدارة المداومات' : 'العودة إلى لوحة الطالب'}</span>
        </Link>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] dark:bg-[#2A1215] p-4 flex items-center gap-2 text-sm text-[#B91C1C] dark:text-[#F87171]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : adminDuty ? (
        <div className="space-y-6">
          <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-3">
            <h2 className="font-display font-bold text-xl">{adminDuty.title}</h2>
            <p className="text-sm text-[#526158] dark:text-[#98AB9F] font-mono-num">
              {adminDuty.weekdayAr} · {adminDuty.dutyDate} · {adminDuty.startTime} — {adminDuty.endTime}
            </p>
            {adminDuty.notes && (
              <p className="text-xs text-[#526158] dark:text-[#98AB9F]">ملاحظات: {adminDuty.notes}</p>
            )}
          </section>

          <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden">
            <div className="p-5 border-b border-[#F0ECE2] dark:border-[#1B2D24] flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base">
                الطلبة المكلفون ({adminDuty.assignments.length})
              </h3>
              {(adminProfile?.isSuperAdmin ||
                adminProfile?.permissions.includes('record_attendance') ||
                adminProfile?.permissions.includes('record_absence')) && (
                <Link
                  to={`/admin/attendance?dutyId=${adminDuty.id}`}
                  className="h-9 px-3.5 rounded-lg bg-[#0D4A2E] hover:bg-[#145C3A] text-white inline-flex items-center gap-1.5 text-xs font-semibold"
                >
                  <span>تسجيل الحضور والغياب</span>
                </Link>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#FAF8F2] dark:bg-[#0B1310] border-b border-[#E2DDD0] dark:border-[#23382D]">
                  <tr>
                    <th className="py-3 px-4">الاسم الكامل</th>
                    <th className="py-3 px-4">الرقم الجامعي</th>
                    <th className="py-3 px-4">الكلية / التخصص</th>
                    <th className="py-3 px-4">حالة التأكيد</th>
                    <th className="py-3 px-4">تاريخ التأكيد</th>
                    <th className="py-3 px-4">حالة الحضور</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
                  {adminDuty.assignments.map((a) => (
                    <tr key={a.studentId}>
                      <td className="py-3 px-4 font-semibold">{a.fullName}</td>
                      <td className="py-3 px-4 font-mono-num">{a.universityId}</td>
                      <td className="py-3 px-4">
                        {a.faculty} · {a.major}
                      </td>
                      <td className="py-3 px-4 font-semibold">
                        {CONFIRM_TEXT[a.confirmationStatus || 'pending'] || 'بانتظار التأكيد'}
                      </td>
                      <td className="py-3 px-4 font-mono-num">
                        {a.confirmedAt ? new Date(a.confirmedAt).toLocaleString('ar-MR') : '—'}
                      </td>
                      <td className="py-3 px-4">
                        {a.attendanceStatus
                          ? ATTENDANCE_TEXT[a.attendanceStatus] || a.attendanceStatus
                          : 'لم يُسجّل بعد'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : studentDuty ? (
        <div className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-5 max-w-2xl">
          <div className="space-y-2 pb-4 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
            <h2 className="font-display font-bold text-xl">{studentDuty.title}</h2>
            <p className="text-sm text-[#526158] dark:text-[#98AB9F] font-mono-num">
              اليوم: {studentDuty.weekdayAr} · التاريخ: {studentDuty.dutyDate}
            </p>
            <p className="text-sm text-[#526158] dark:text-[#98AB9F] font-mono-num flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
              <span>
                من {studentDuty.startTime} إلى {studentDuty.endTime}
              </span>
            </p>
            {studentDuty.notes && (
              <p className="text-xs text-[#526158] dark:text-[#98AB9F] pt-1">
                التفاصيل والملاحظات: {studentDuty.notes}
              </p>
            )}
          </div>

          {confirmMessage && (
            <div
              role="status"
              className="rounded-xl border border-[#1F7A4C]/40 bg-[#F2FBF6] dark:bg-[#11261B] p-4 flex items-center gap-2 text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{confirmMessage}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs space-y-1">
              <p>
                حالة التأكيد:{' '}
                <span className="font-bold text-[#0D4A2E] dark:text-[#34D399]">
                  {CONFIRM_TEXT[studentDuty.confirmationStatus || 'pending'] || 'بانتظار التأكيد'}
                </span>
              </p>
              {studentDuty.confirmedAt && (
                <p className="font-mono-num text-[#526158] dark:text-[#98AB9F]">
                  وقت التأكيد: {new Date(studentDuty.confirmedAt).toLocaleString('ar-MR')}
                </p>
              )}
            </div>

            {studentDuty.status !== 'cancelled' && studentDuty.confirmationStatus !== 'confirmed' && (
              <button
                type="button"
                disabled={confirming}
                onClick={handleConfirmDuty}
                className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {confirming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>تأكيد المداومة</span>
              </button>
            )}
          </div>

          <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] p-3.5 flex items-start gap-2 text-xs text-[#526158] dark:text-[#98AB9F]">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#C9971C]" />
            <span>
              تأكيد المداومة يثبت التزامك بالموعد المجدول ولا يعني تسجيل الحضور الفعلي؛ إذ يتم تسجيل الحضور يدوياً من المسؤول المخول.
            </span>
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
