import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

interface DutyOption {
  id: number;
  title: string;
  dutyDate: string;
  weekdayAr: string;
  startTime: string;
  endTime: string;
  status: string;
}

interface RosterStudent {
  studentId: number;
  fullName: string;
  universityId: string;
  faculty: string;
  confirmationStatus: string | null;
  attendanceId: number | null;
  attendanceStatus: 'present' | 'absent' | 'late' | 'excused' | null;
  notes: string | null;
  recordedAt: string | null;
  recordedByName: string | null;
}

interface AttendanceHistoryItem {
  id: number;
  actorName: string;
  actionType: string;
  entityId: string;
  previousValues: { status?: string; notes?: string | null } | null;
  newValues: { status?: string; notes?: string | null } | null;
  createdAt: string;
}

const ATTENDANCE_LABELS: Record<string, string> = {
  present: 'حاضر',
  absent: 'غائب',
  late: 'متأخر',
  excused: 'معذور',
};

const CONFIRM_LABELS: Record<string, string> = {
  pending: 'بانتظار التأكيد',
  confirmed: 'مؤكد من الطالب',
  excused: 'معذور',
};

export function AdminAttendancePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { adminProfile, adminLoading } = useAuth();

  const [duties, setDuties] = useState<DutyOption[]>([]);
  const [selectedDutyId, setSelectedDutyId] = useState<number | null>(() => {
    const q = Number(searchParams.get('dutyId'));
    return Number.isInteger(q) && q > 0 ? q : null;
  });
  const [selectedDuty, setSelectedDuty] = useState<DutyOption | null>(null);
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [history, setHistory] = useState<AttendanceHistoryItem[]>([]);
  const [notesDraft, setNotesDraft] = useState<Record<number, string>>({});

  const [loadingDuties, setLoadingDuties] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [savingStudentId, setSavingStudentId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canRecordAttendance =
    adminProfile?.isSuperAdmin || adminProfile?.permissions.includes('record_attendance');
  const canRecordAbsence =
    adminProfile?.isSuperAdmin || adminProfile?.permissions.includes('record_absence');
  const canAccess = Boolean(canRecordAttendance || canRecordAbsence);

  useEffect(() => {
    if (!adminLoading && !adminProfile) {
      navigate('/admin/login', { replace: true });
      return;
    }
    if (!adminLoading && adminProfile && !canAccess) {
      navigate('/forbidden', { replace: true });
    }
  }, [adminLoading, adminProfile, canAccess, navigate]);

  const loadDuties = useCallback(async () => {
    try {
      setLoadingDuties(true);
      const res = await adminAuthFetch('/api/admin/attendance');
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحميل قائمة المداومات.' });
        return;
      }
      const list: DutyOption[] = json.duties || [];
      setDuties(list);
      if (list.length > 0) {
        setSelectedDutyId((prev) => (prev && list.some((d) => d.id === prev) ? prev : list[0].id));
      }
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setLoadingDuties(false);
    }
  }, []);

  const loadRoster = useCallback(async (dutyId: number) => {
    try {
      setLoadingRoster(true);
      const res = await adminAuthFetch(`/api/admin/attendance?dutyId=${dutyId}`);
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحميل كشف الحضور.' });
        return;
      }
      setSelectedDuty(json.duty || null);
      const nextRoster: RosterStudent[] = json.roster || [];
      setRoster(nextRoster);
      setHistory(json.history || []);
      const drafts: Record<number, string> = {};
      for (const row of nextRoster) {
        drafts[row.studentId] = row.notes || '';
      }
      setNotesDraft(drafts);
    } catch {
      setFeedback({ type: 'err', text: 'تعذر تحميل كشف الحضور.' });
    } finally {
      setLoadingRoster(false);
    }
  }, []);

  useEffect(() => {
    if (adminProfile && canAccess) {
      void loadDuties();
    }
  }, [adminProfile, canAccess, loadDuties]);

  useEffect(() => {
    if (adminProfile && canAccess && selectedDutyId) {
      void loadRoster(selectedDutyId);
    }
  }, [adminProfile, canAccess, selectedDutyId, loadRoster]);

  const handleSelectDuty = (dutyId: number) => {
    setSelectedDutyId(dutyId);
    setSearchParams({ dutyId: String(dutyId) });
    setFeedback(null);
  };

  const handleRecordStatus = async (
    studentId: number,
    status: 'present' | 'absent' | 'late' | 'excused'
  ) => {
    if (!selectedDutyId) return;
    setSavingStudentId(studentId);
    setFeedback(null);

    try {
      const res = await adminAuthFetch('/api/admin/attendance', {
        method: 'POST',
        body: JSON.stringify({
          dutyId: selectedDutyId,
          studentId,
          status,
          notes: notesDraft[studentId] || '',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر حفظ حالة الحضور.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      await loadRoster(selectedDutyId);
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSavingStudentId(null);
    }
  };

  if (adminLoading || !adminProfile || !canAccess) return null;

  return (
    <DashboardLayout role="admin" pageTitle="تسجيل الحضور والغياب والتأخر">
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

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
        <label className="block text-xs font-semibold">اختر المداومة لتسجيل الحضور والغياب</label>
        {loadingDuties ? (
          <div className="py-4 flex items-center gap-2 text-xs text-[#526158]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>جارٍ تحميل المداومات...</span>
          </div>
        ) : duties.length === 0 ? (
          <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
            لا توجد مداومات غير ملغاة مسجلة في النظام حالياً.
          </p>
        ) : (
          <select
            value={selectedDutyId ?? ''}
            onChange={(e) => handleSelectDuty(Number(e.target.value))}
            className="w-full max-w-xl min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
          >
            {duties.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} — {d.weekdayAr} {d.dutyDate} ({d.startTime} - {d.endTime})
              </option>
            ))}
          </select>
        )}
      </section>

      {selectedDutyId && (
        <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden">
          {selectedDuty && (
            <div className="p-5 border-b border-[#F0ECE2] dark:border-[#1B2D24] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base">{selectedDuty.title}</h2>
                <p className="text-xs text-[#526158] dark:text-[#98AB9F] font-mono-num mt-0.5">
                  {selectedDuty.weekdayAr} · {selectedDuty.dutyDate} · {selectedDuty.startTime} —{' '}
                  {selectedDuty.endTime}
                </p>
              </div>
              <span className="text-xs text-[#526158] dark:text-[#98AB9F]">
                التسجيل يتم يدوياً ويُحفظ مع اسم المسؤول ووقت التوثيق
              </span>
            </div>
          )}

          {loadingRoster ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
            </div>
          ) : roster.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <CalendarCheck className="h-8 w-8 mx-auto text-[#526158]" />
              <p className="text-sm font-medium">لا يوجد طلبة مكلفون بهذه المداومة.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
              {roster.map((st) => (
                <div key={st.studentId} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-sm">{st.fullName}</h3>
                        <span className="text-xs font-mono-num text-[#526158] dark:text-[#98AB9F]">
                          ({st.universityId})
                        </span>
                      </div>
                      <p className="text-xs text-[#526158] dark:text-[#98AB9F] mt-1">
                        {st.faculty} · حالة التأكيد:{' '}
                        {CONFIRM_LABELS[st.confirmationStatus || 'pending'] || 'بانتظار التأكيد'}
                      </p>
                    </div>

                    <div className="text-left">
                      <span
                        className={`text-xs font-bold ${
                          st.attendanceStatus === 'present'
                            ? 'text-[#0D4A2E] dark:text-[#34D399]'
                            : st.attendanceStatus === 'absent'
                            ? 'text-[#B91C1C] dark:text-[#F87171]'
                            : st.attendanceStatus === 'late'
                            ? 'text-[#A37408] dark:text-[#E0B034]'
                            : 'text-[#526158] dark:text-[#98AB9F]'
                        }`}
                      >
                        {st.attendanceStatus
                          ? `الحالة المسجلة: ${ATTENDANCE_LABELS[st.attendanceStatus]}`
                          : 'لم يُسجل الحضور بعد'}
                      </span>
                      {st.recordedAt && (
                        <p className="text-[11px] text-[#6B7A70] dark:text-[#7E9286] font-mono-num mt-0.5">
                          بواسطة {st.recordedByName || 'الإدارة'} ·{' '}
                          {new Date(st.recordedAt).toLocaleString('ar-MR')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                    <input
                      type="text"
                      value={notesDraft[st.studentId] || ''}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({ ...prev, [st.studentId]: e.target.value }))
                      }
                      placeholder="ملاحظة اختيارية حول الحضور أو التأخر..."
                      className="flex-1 min-h-[38px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-1.5 text-xs"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      {canRecordAttendance && (
                        <>
                          <button
                            type="button"
                            disabled={savingStudentId === st.studentId}
                            onClick={() => handleRecordStatus(st.studentId, 'present')}
                            className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                              st.attendanceStatus === 'present'
                                ? 'bg-[#0D4A2E] text-white border-[#0D4A2E]'
                                : 'border-[#E2DDD0] dark:border-[#23382D] hover:bg-[#F2FBF6] dark:hover:bg-[#17271F]'
                            }`}
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>حاضر</span>
                          </button>

                          <button
                            type="button"
                            disabled={savingStudentId === st.studentId}
                            onClick={() => handleRecordStatus(st.studentId, 'late')}
                            className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                              st.attendanceStatus === 'late'
                                ? 'bg-[#C9971C] text-white border-[#C9971C]'
                                : 'border-[#E2DDD0] dark:border-[#23382D] hover:bg-[#FFFDF7] dark:hover:bg-[#1A1A11]'
                            }`}
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>متأخر</span>
                          </button>

                          <button
                            type="button"
                            disabled={savingStudentId === st.studentId}
                            onClick={() => handleRecordStatus(st.studentId, 'excused')}
                            className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                              st.attendanceStatus === 'excused'
                                ? 'bg-[#526158] text-white border-[#526158]'
                                : 'border-[#E2DDD0] dark:border-[#23382D] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F]'
                            }`}
                          >
                            <span>معذور</span>
                          </button>
                        </>
                      )}

                      {canRecordAbsence && (
                        <button
                          type="button"
                          disabled={savingStudentId === st.studentId}
                          onClick={() => handleRecordStatus(st.studentId, 'absent')}
                          className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                            st.attendanceStatus === 'absent'
                              ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                              : 'border-[#B91C1C]/35 text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215]'
                          }`}
                        >
                          <UserX className="h-3.5 w-3.5" />
                          <span>غائب</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {selectedDutyId && history.length > 0 && (
        <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
            <History className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
            <h3 className="font-display font-bold text-sm">سجل تعديلات الحضور لهذه المداومة</h3>
          </div>
          <ul className="space-y-2 text-xs">
            {history.map((h) => {
              const prevStatus = h.previousValues?.status
                ? ATTENDANCE_LABELS[h.previousValues.status] || h.previousValues.status
                : 'بدون تسجيل مسبق';
              const nextStatus = h.newValues?.status
                ? ATTENDANCE_LABELS[h.newValues.status] || h.newValues.status
                : '';
              return (
                <li
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F5F2EA] dark:border-[#1B2D24] last:border-none"
                >
                  <div>
                    <span className="font-semibold">{h.actorName}</span>{' '}
                    <span className="text-[#526158] dark:text-[#98AB9F]">
                      ({prevStatus} ← {nextStatus})
                    </span>
                    {h.newValues?.notes && (
                      <span className="text-[#6B7A70] dark:text-[#7E9286]">
                        {' '}
                        · {h.newValues.notes}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono-num text-[#6B7A70] dark:text-[#7E9286]">
                    {new Date(h.createdAt).toLocaleString('ar-MR')}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </DashboardLayout>
  );
}
