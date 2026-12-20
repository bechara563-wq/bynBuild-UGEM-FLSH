import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { ARABIC_WEEKDAYS } from '../utils/constants';

export type CalendarViewMode = 'daily' | 'weekly' | 'monthly';

export interface CalendarDutyEvent {
  dutyId: number;
  title: string;
  dutyDate: string; // YYYY-MM-DD
  weekdayAr: string;
  startTime: string;
  endTime: string;
  dutyStatus: string;
  studentId?: number | null;
  studentName?: string | null;
  confirmationStatus?: string | null;
  attendanceStatus?: string | null;
}

interface InteractiveCalendarProps {
  events: CalendarDutyEvent[];
  loading?: boolean;
}

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const CONFIRM_LABELS: Record<string, string> = {
  confirmed: 'تم التأكيد',
  pending: 'بانتظار التأكيد',
  excused: 'اعتذار',
};

const ATTENDANCE_LABELS: Record<string, string> = {
  present: 'حاضر',
  absent: 'غائب',
  late: 'متأخر',
  excused: 'معذور',
};

function toISODateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDaysInMonthMatrix(year: number, month: number): Array<{ date: Date; inCurrentMonth: boolean }> {
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 1) % 7;
  const startDate = new Date(year, month, 1 - startOffset);

  const cells: Array<{ date: Date; inCurrentMonth: boolean }> = [];
  for (let i = 0; i < 35; i += 1) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    cells.push({
      date: d,
      inCurrentMonth: d.getMonth() === month,
    });
  }
  return cells;
}

export function InteractiveCalendar({ events, loading = false }: InteractiveCalendarProps) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>('monthly');
  const [cursorDate, setCursorDate] = useState(() => new Date());

  const todayIso = useMemo(() => toISODateLocal(new Date()), []);
  const cursorIso = useMemo(() => toISODateLocal(cursorDate), [cursorDate]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarDutyEvent[]>();
    for (const ev of events) {
      const list = map.get(ev.dutyDate) || [];
      list.push(ev);
      map.set(ev.dutyDate, list);
    }
    return map;
  }, [events]);

  const cells = useMemo(
    () => getDaysInMonthMatrix(cursorDate.getFullYear(), cursorDate.getMonth()),
    [cursorDate]
  );

  const weekDays = useMemo(() => {
    const startOffset = (cursorDate.getDay() + 1) % 7;
    const saturday = new Date(cursorDate);
    saturday.setDate(cursorDate.getDate() - startOffset);
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(saturday);
      d.setDate(saturday.getDate() + idx);
      return d;
    });
  }, [cursorDate]);

  const handlePrev = () => {
    setCursorDate((prev) => {
      const next = new Date(prev);
      if (viewMode === 'monthly') next.setMonth(prev.getMonth() - 1);
      else if (viewMode === 'weekly') next.setDate(prev.getDate() - 7);
      else next.setDate(prev.getDate() - 1);
      return next;
    });
  };

  const handleNext = () => {
    setCursorDate((prev) => {
      const next = new Date(prev);
      if (viewMode === 'monthly') next.setMonth(prev.getMonth() + 1);
      else if (viewMode === 'weekly') next.setDate(prev.getDate() + 7);
      else next.setDate(prev.getDate() + 1);
      return next;
    });
  };

  const headerTitle =
    viewMode === 'daily'
      ? `${ARABIC_WEEKDAYS[(cursorDate.getDay() + 1) % 7]} ${cursorDate.getDate()} ${ARABIC_MONTHS[cursorDate.getMonth()]} ${cursorDate.getFullYear()}`
      : `${ARABIC_MONTHS[cursorDate.getMonth()]} ${cursorDate.getFullYear()}`;

  const dayEvents = eventsByDate.get(cursorIso) || [];

  return (
    <section className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
        <div className="flex items-center gap-2.5">
          <CalendarIcon className="h-5 w-5 text-[#0D4A2E] dark:text-[#28995F]" />
          <div>
            <h2 className="text-base font-bold text-[#142019] dark:text-[#ECF2EE]">
              التقويم التفاعلي للمداومات
            </h2>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
              عرض يومي وأسبوعي وشهري (السبت — الجمعة) مع حالة التأكيد والحضور
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F2EFE6] dark:bg-[#17271F]">
            {(
              [
                { id: 'daily', label: 'يومي' },
                { id: 'weekly', label: 'أسبوعي' },
                { id: 'monthly', label: 'شهري' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === tab.id
                    ? 'bg-white dark:bg-[#0D4A2E] text-[#0D4A2E] dark:text-white shadow-xs'
                    : 'text-[#526158] dark:text-[#98AB9F] hover:text-[#142019] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="الفترة السابقة"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#E2DDD0] dark:border-[#23382D] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCursorDate(new Date())}
              className="h-9 px-3 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] text-xs font-medium hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              اليوم
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="الفترة التالية"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#E2DDD0] dark:border-[#23382D] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span className="text-sm font-bold text-[#142019] dark:text-[#ECF2EE]">
          {headerTitle}
        </span>
        <span className="text-xs font-mono-num text-[#526158] dark:text-[#98AB9F]">
          {loading ? 'جارٍ التحديث...' : `إجمالي السجلات: ${events.length}`}
        </span>
      </div>

      {viewMode === 'monthly' && (
        <div className="mt-3 overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-[#526158] dark:text-[#98AB9F] pb-2">
              {ARABIC_WEEKDAYS.map((day) => (
                <div key={day} className="py-1">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {cells.map(({ date, inCurrentMonth }) => {
                const iso = toISODateLocal(date);
                const cellEvents = eventsByDate.get(iso) || [];
                const isToday = iso === todayIso;
                const isSelected = iso === cursorIso;

                return (
                  <div
                    key={iso}
                    onClick={() => setCursorDate(date)}
                    className={`min-h-[96px] rounded-lg border p-2 text-right flex flex-col gap-1.5 transition-colors cursor-pointer ${
                      isToday
                        ? 'border-[#0D4A2E] dark:border-[#28995F] bg-[#0D4A2E]/5 dark:bg-[#28995F]/10'
                        : isSelected
                        ? 'border-[#C9971C] dark:border-[#E0B034]'
                        : 'border-[#EDE9DF] dark:border-[#1E3127] hover:bg-[#FAF8F2] dark:hover:bg-[#17271F]'
                    } ${
                      inCurrentMonth
                        ? 'text-[#142019] dark:text-[#ECF2EE]'
                        : 'text-[#9CA8A0] dark:text-[#55695E]'
                    }`}
                  >
                    <span className="text-xs font-semibold font-mono-num">
                      {date.getDate()}
                    </span>

                    <div className="space-y-1">
                      {cellEvents.slice(0, 2).map((ev, idx) => (
                        <Link
                          key={`${ev.dutyId}-${ev.studentId ?? idx}`}
                          to={`/duties/${ev.dutyId}`}
                          onClick={(e) => e.stopPropagation()}
                          className={`block rounded px-1.5 py-1 text-[11px] truncate border ${
                            ev.dutyStatus === 'cancelled'
                              ? 'border-[#B91C1C]/30 bg-[#FEF2F2] text-[#B91C1C] dark:bg-[#2A1215] dark:text-[#F87171]'
                              : 'border-[#0D4A2E]/25 bg-[#F2FBF6] text-[#0D4A2E] dark:bg-[#11261B] dark:text-[#34D399]'
                          }`}
                        >
                          <span className="font-semibold">{ev.studentName || ev.title}</span>{' '}
                          <span className="font-mono-num opacity-80">{ev.startTime}</span>
                        </Link>
                      ))}
                      {cellEvents.length > 2 && (
                        <span className="block text-[10px] text-[#526158] dark:text-[#98AB9F]">
                          +{cellEvents.length - 2} أخرى
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {viewMode === 'weekly' && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-7 gap-2">
          {weekDays.map((date, idx) => {
            const iso = toISODateLocal(date);
            const list = eventsByDate.get(iso) || [];
            const isToday = iso === todayIso;

            return (
              <div
                key={iso}
                className={`rounded-lg border p-3 flex flex-col gap-2 min-h-[160px] ${
                  isToday
                    ? 'border-[#0D4A2E] dark:border-[#28995F] bg-[#0D4A2E]/5 dark:bg-[#28995F]/10'
                    : 'border-[#EDE9DF] dark:border-[#1E3127]'
                }`}
              >
                <div className="flex items-center justify-between text-xs pb-1.5 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
                  <span className="font-semibold">{ARABIC_WEEKDAYS[idx]}</span>
                  <span className="font-mono-num text-[#526158] dark:text-[#98AB9F]">
                    {date.getDate()}
                  </span>
                </div>

                {list.length === 0 ? (
                  <p className="text-[11px] text-[#6B7A70] dark:text-[#7E9286] my-auto text-center">
                    لا توجد مناوبات
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {list.map((ev, i) => (
                      <Link
                        key={`${ev.dutyId}-${ev.studentId ?? i}`}
                        to={`/duties/${ev.dutyId}`}
                        className="block rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] p-2 text-[11px] space-y-0.5 hover:border-[#0D4A2E]"
                      >
                        <p className="font-semibold truncate">{ev.studentName || ev.title}</p>
                        <p className="font-mono-num text-[#526158] dark:text-[#98AB9F]">
                          {ev.startTime} - {ev.endTime}
                        </p>
                        <p className="text-[10px] text-[#0D4A2E] dark:text-[#34D399]">
                          {CONFIRM_LABELS[ev.confirmationStatus || 'pending'] || 'بانتظار التأكيد'}
                          {ev.attendanceStatus
                            ? ` · ${ATTENDANCE_LABELS[ev.attendanceStatus] || ev.attendanceStatus}`
                            : ''}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'daily' && (
        <div className="mt-3 space-y-2.5">
          {dayEvents.length === 0 ? (
            <div className="rounded-lg border border-[#EDE9DF] dark:border-[#1E3127] p-6 text-center">
              <p className="text-sm font-medium text-[#142019] dark:text-[#ECF2EE]">
                لا توجد مداومات مسجلة ليوم {ARABIC_WEEKDAYS[(cursorDate.getDay() + 1) % 7]}{' '}
                <span className="font-mono-num">{cursorIso}</span>
              </p>
            </div>
          ) : (
            dayEvents.map((ev, idx) => (
              <Link
                key={`${ev.dutyId}-${ev.studentId ?? idx}`}
                to={`/duties/${ev.dutyId}`}
                className="block rounded-xl border border-[#E2DDD0] dark:border-[#23382D] p-4 hover:border-[#0D4A2E] transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm">
                      {ev.title} {ev.studentName ? `· ${ev.studentName}` : ''}
                    </p>
                    <p className="text-xs text-[#526158] dark:text-[#98AB9F] mt-1 font-mono-num">
                      {ev.dutyDate} · {ev.startTime} — {ev.endTime}
                    </p>
                  </div>
                  <div className="text-xs text-left space-y-1">
                    <p className="font-semibold text-[#0D4A2E] dark:text-[#34D399]">
                      التأكيد: {CONFIRM_LABELS[ev.confirmationStatus || 'pending'] || 'بانتظار التأكيد'}
                    </p>
                    <p className="text-[#526158] dark:text-[#98AB9F]">
                      الحضور:{' '}
                      {ev.attendanceStatus
                        ? ATTENDANCE_LABELS[ev.attendanceStatus] || ev.attendanceStatus
                        : 'لم يُسجّل بعد'}
                    </p>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      )}
    </section>
  );
}
