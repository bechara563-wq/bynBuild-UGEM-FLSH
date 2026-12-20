import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { adminAuthFetch } from '../lib/firebase';
import type { AdminSelfDutyItem, DutySlotSummary } from '../types';
import { ARABIC_WEEKDAYS } from '../utils/constants';

interface LiveSelfDutiesManagerProps {
  canEdit: boolean;
  onDataMutated?: () => void;
}

export function LiveSelfDutiesManager({ canEdit, onDataMutated }: LiveSelfDutiesManagerProps) {
  const [duties, setDuties] = useState<AdminSelfDutyItem[]>([]);
  const [slotSummaries, setSlotSummaries] = useState<DutySlotSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [weekdayFilter, setWeekdayFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmed' | 'cancelled'>('all');

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Edit modal state
  const [editingRow, setEditingRow] = useState<AdminSelfDutyItem | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editStatus, setEditStatus] = useState<'confirmed' | 'cancelled'>('confirmed');
  const [editNotes, setEditNotes] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const fetchSelfDuties = useCallback(
    async (silent = false) => {
      if (!silent) {
        setRefreshing(true);
      }
      try {
        const params = new URLSearchParams();
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (weekdayFilter) params.set('weekday', weekdayFilter);
        if (dateFilter) params.set('date', dateFilter);
        if (statusFilter !== 'all') params.set('status', statusFilter);

        const qs = params.toString();
        const res = await adminAuthFetch(`/api/admin/self-duties${qs ? `?${qs}` : ''}`);
        const json = await res.json().catch(() => ({}));
        if (res.ok) {
          setDuties(json.duties || []);
          setSlotSummaries(json.slotSummaries || []);
          setLastSyncedAt(new Date());
        }
      } catch {
        if (!silent) {
          setFeedback({ type: 'err', text: 'تعذر تحديث سجل المداومات المباشر.' });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [searchQuery, weekdayFilter, dateFilter, statusFilter]
  );

  useEffect(() => {
    void fetchSelfDuties(false);
  }, [fetchSelfDuties]);

  // Live auto-refresh every 4 seconds without page reload (paused when tab hidden or modal open)
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.hidden || editingRow) return;
      void fetchSelfDuties(true);
    }, 4000);
    return () => window.clearInterval(interval);
  }, [fetchSelfDuties, editingRow]);

  const openEditModal = (row: AdminSelfDutyItem) => {
    setEditingRow(row);
    setEditDate(row.date);
    setEditStartTime(row.startTime);
    setEditEndTime(row.endTime);
    setEditStatus(row.status);
    setEditNotes(row.notes || '');
    setEditError(null);
  };

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingRow) return;
    setEditError(null);
    setFeedback(null);
    setEditSaving(true);

    try {
      const res = await adminAuthFetch(`/api/admin/self-duties/${editingRow.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          date: editDate,
          startTime: editStartTime,
          endTime: editEndTime,
          status: editStatus,
          notes: editNotes.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditError(json.error || 'تعذر حفظ التعديلات.');
        return;
      }

      setEditingRow(null);
      setFeedback({ type: 'ok', text: json.message || 'تم تحديث مداومة الطالب بنجاح.' });
      await fetchSelfDuties(true);
      onDataMutated?.();
    } catch {
      setEditError('تعذر الاتصال بالخادم.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleCancelDuty = async (row: AdminSelfDutyItem) => {
    setFeedback(null);
    setBusyId(row.id);
    try {
      const res = await adminAuthFetch(`/api/admin/self-duties/${row.id}/cancel`, {
        method: 'PATCH',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر إلغاء المداومة.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message || 'تم إلغاء المداومة وإتاحة المقعد.' });
      await fetchSelfDuties(true);
      onDataMutated?.();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDuty = async (row: AdminSelfDutyItem) => {
    setFeedback(null);
    setBusyId(row.id);
    try {
      const res = await adminAuthFetch(`/api/admin/self-duties/${row.id}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر حذف المداومة.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message || 'تم حذف المداومة بنجاح.' });
      await fetchSelfDuties(true);
      onDataMutated?.();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      id="live-self-duties"
      className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display font-bold text-lg sm:text-xl text-[#142019] dark:text-[#ECF2EE]">
              إدارة المداومات — التسجيلات الفورية للطلبة
            </h2>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#15803D] dark:text-[#34D399]">
              <span className="h-2 w-2 rounded-full bg-[#15803D] dark:bg-[#34D399] animate-pulse" />
              <span>تحديث مباشر تلقائي</span>
            </span>
          </div>
          <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
            تظهر هنا كل المداومات التي يسجلها الطلبة تلقائياً باعتماد فوري، مع تجميع الفترات (بحد أقصى 10 طلاب لكل فترة زمنية).
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {lastSyncedAt && (
            <span className="text-[11px] text-[#526158] dark:text-[#98AB9F] font-mono-num">
              آخر مزامنة: {lastSyncedAt.toLocaleTimeString('ar-MR')}
            </span>
          )}
          <button
            type="button"
            onClick={() => void fetchSelfDuties(false)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>تحديث الآن</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border p-3.5 flex items-center gap-2 text-xs ${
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

      {/* Search and Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 absolute right-3 top-3 text-[#526158]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث باسم الطالب أو الرقم الجامعي..."
            className="w-full h-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] pr-9 pl-3 text-xs"
          />
        </div>

        <select
          value={weekdayFilter}
          onChange={(e) => setWeekdayFilter(e.target.value)}
          aria-label="تصفية حسب اليوم"
          className="h-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-xs"
        >
          <option value="">كل أيام الأسبوع</option>
          {ARABIC_WEEKDAYS.map((day) => (
            <option key={day} value={day}>
              {day}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            dir="ltr"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="تصفية حسب التاريخ"
            className="flex-1 h-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-xs font-mono-num"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              aria-label="مسح فلتر التاريخ"
              className="h-10 w-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center justify-center text-[#526158] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'confirmed' | 'cancelled')}
          aria-label="تصفية حسب الحالة"
          className="h-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-xs"
        >
          <option value="all">جميع الحالات (مؤكدة وملغاة)</option>
          <option value="confirmed">المؤكدة فقط</option>
          <option value="cancelled">الملغاة فقط</option>
        </select>
      </div>

      {loading ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
        </div>
      ) : (
        <>
          {/* Group Slot Summaries (up to 10 students per slot) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm flex items-center gap-2">
                <Users className="h-4 w-4 text-[#C9971C]" />
                <span>الفترات الزمنية المسجلة ({slotSummaries.length})</span>
              </h3>
              <span className="text-[11px] text-[#526158] dark:text-[#98AB9F]">
                الحد الأقصى للفترة: 10 طلاب
              </span>
            </div>

            {slotSummaries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E2DDD0] dark:border-[#23382D] p-5 text-center text-xs text-[#526158] dark:text-[#98AB9F]">
                لا توجد فترات مسجلة تطابق معايير التصفية الحالية.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {slotSummaries.map((slot) => {
                  const isFull = slot.count >= slot.capacity;
                  return (
                    <motion.div
                      key={slot.key}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-xl border p-4 space-y-3 ${
                        isFull
                          ? 'border-[#B91C1C]/35 bg-[#FEF2F2]/40 dark:bg-[#231416]/40'
                          : 'border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2]/60 dark:bg-[#0B1310]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display font-bold text-sm text-[#142019] dark:text-[#ECF2EE]">
                            {slot.weekdayAr} · <span className="font-mono-num">{slot.date}</span>
                          </p>
                          <p className="text-xs font-mono-num text-[#526158] dark:text-[#98AB9F] flex items-center gap-1 mt-0.5">
                            <Clock className="h-3.5 w-3.5" />
                            <span>
                              {slot.startTime} — {slot.endTime}
                            </span>
                          </p>
                        </div>

                        <span
                          className={`text-xs font-bold font-mono-num px-2.5 py-1 rounded-lg ${
                            isFull
                              ? 'bg-[#FEF2F2] text-[#B91C1C] dark:bg-[#2A1215] dark:text-[#F87171]'
                              : 'bg-[#F2FBF6] text-[#0D4A2E] dark:bg-[#11261B] dark:text-[#34D399]'
                          }`}
                        >
                          {slot.count} / {slot.capacity}
                        </span>
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-[#E2DDD0] dark:bg-[#1E3127] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            isFull ? 'bg-[#B91C1C]' : 'bg-[#0D4A2E] dark:bg-[#34D399]'
                          }`}
                          style={{
                            width: `${Math.min(100, Math.round((slot.count / slot.capacity) * 100))}%`,
                          }}
                        />
                      </div>

                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold text-[#526158] dark:text-[#98AB9F]">
                          الطلبة المسجلون في هذه الفترة:
                        </p>
                        <ul className="space-y-1 max-h-36 overflow-y-auto text-xs">
                          {slot.students.map((st, idx) => (
                            <li
                              key={st.dutyId}
                              className="flex items-center justify-between gap-2 text-[#142019] dark:text-[#ECF2EE] py-0.5 border-b border-[#EDE9DF]/60 dark:border-[#1B2D24]/60 last:border-b-0"
                            >
                              <span className="truncate">
                                {idx + 1}. {st.fullName}
                              </span>
                              <span className="text-[11px] font-mono-num text-[#526158] dark:text-[#98AB9F] shrink-0">
                                {st.universityId}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Individual Self-Duties Table */}
          <div className="space-y-3 pt-2">
            <h3 className="font-display font-bold text-sm flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
              <span>سجل مداومات الطلبة ({duties.length})</span>
            </h3>

            {duties.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E2DDD0] dark:border-[#23382D] py-10 px-4 text-center text-xs text-[#526158] dark:text-[#98AB9F]">
                لم يسجل الطلبة أي مداومات مطابقة للبحث حتى الآن.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E2DDD0] dark:border-[#23382D]">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#FAF8F2] dark:bg-[#0B1310] text-[#526158] dark:text-[#98AB9F] border-b border-[#E2DDD0] dark:border-[#23382D]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">الطالب</th>
                      <th className="py-3 px-4 font-semibold">الرقم الجامعي</th>
                      <th className="py-3 px-4 font-semibold">اليوم والتاريخ</th>
                      <th className="py-3 px-4 font-semibold">ساعة البداية</th>
                      <th className="py-3 px-4 font-semibold">ساعة النهاية</th>
                      <th className="py-3 px-4 font-semibold">الفترة</th>
                      <th className="py-3 px-4 font-semibold">الحالة</th>
                      {canEdit && <th className="py-3 px-4 font-semibold">الإجراءات</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
                    {duties.map((row) => (
                      <tr
                        key={row.id}
                        className="hover:bg-[#FAF8F2]/60 dark:hover:bg-[#17271F]/40 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <p className="font-bold text-[#142019] dark:text-[#ECF2EE]">
                            {row.studentName}
                          </p>
                          {row.notes && (
                            <p className="text-[11px] text-[#526158] dark:text-[#98AB9F] mt-0.5 line-clamp-1">
                              {row.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono-num">{row.universityId}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-semibold">{row.weekdayAr}</span> ·{' '}
                          <span className="font-mono-num">{row.date}</span>
                        </td>
                        <td className="py-3 px-4 font-mono-num">{row.startTime}</td>
                        <td className="py-3 px-4 font-mono-num">{row.endTime}</td>
                        <td className="py-3 px-4 font-mono-num">
                          {row.slotRegisteredCount ?? 0} / {row.maxCapacity ?? 10}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              row.status === 'confirmed'
                                ? 'text-[#15803D] dark:text-[#34D399]'
                                : 'text-[#B91C1C] dark:text-[#F87171]'
                            }`}
                          >
                            {row.status === 'confirmed' ? 'مؤكدة' : 'ملغاة'}
                          </span>
                        </td>
                        {canEdit && (
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyId === row.id}
                                onClick={() => openEditModal(row)}
                                className="h-8 px-2.5 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center gap-1 text-[11px] font-semibold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>تعديل</span>
                              </button>

                              {row.status === 'confirmed' && (
                                <button
                                  type="button"
                                  disabled={busyId === row.id}
                                  onClick={() => void handleCancelDuty(row)}
                                  className="h-8 px-2.5 rounded-lg border border-[#C9971C]/40 text-[#A37408] dark:text-[#E0B034] inline-flex items-center gap-1 text-[11px] font-semibold hover:bg-[#FFFDF7] dark:hover:bg-[#1A1A11] cursor-pointer"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  <span>إلغاء</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={busyId === row.id}
                                onClick={() => void handleDeleteDuty(row)}
                                className="h-8 px-2.5 rounded-lg border border-[#B91C1C]/30 text-[#B91C1C] dark:text-[#F87171] inline-flex items-center gap-1 text-[11px] font-semibold hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>حذف</span>
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {editingRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <div>
                <h3 className="font-display font-bold text-base">تعديل مداومة الطالب</h3>
                <p className="text-xs text-[#526158] dark:text-[#98AB9F] mt-0.5">
                  {editingRow.studentName} ({editingRow.universityId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="h-8 w-8 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editError && (
              <div
                role="alert"
                className="rounded-xl border border-[#B91C1C]/40 bg-[#FEF2F2] dark:bg-[#2A1215] p-3 flex items-start gap-2 text-xs text-[#B91C1C] dark:text-[#F87171]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">التاريخ</label>
                <input
                  type="date"
                  dir="ltr"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-sm font-mono-num"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">ساعة البداية</label>
                  <input
                    type="time"
                    dir="ltr"
                    required
                    value={editStartTime}
                    onChange={(e) => setEditStartTime(e.target.value)}
                    className="w-full h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">ساعة النهاية</label>
                  <input
                    type="time"
                    dir="ltr"
                    required
                    value={editEndTime}
                    onChange={(e) => setEditEndTime(e.target.value)}
                    className="w-full h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">الحالة</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as 'confirmed' | 'cancelled')}
                  className="w-full h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-sm"
                >
                  <option value="confirmed">مؤكدة</option>
                  <option value="cancelled">ملغاة (تحرير المقعد)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">ملاحظات (اختياري)</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] text-xs font-semibold cursor-pointer"
                >
                  إغلاق
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0D4A2E] text-white text-xs font-semibold hover:bg-[#145C3A] disabled:opacity-60 cursor-pointer"
                >
                  {editSaving ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
