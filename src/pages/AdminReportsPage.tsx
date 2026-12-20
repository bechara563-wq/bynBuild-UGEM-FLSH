import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  PieChart,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

interface ReportCatalogItem {
  type: string;
  titleAr: string;
  descriptionAr: string;
}

interface StudentOption {
  id: number;
  fullName: string;
  universityId: string;
}

interface GeneratedReportPayload {
  type: string;
  titleAr: string;
  subtitleAr: string;
  generatedAt: string;
  filters: { from: string | null; to: string | null; studentId: number | null };
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, string | number>>;
  summary: Array<{ label: string; value: string | number }>;
}

interface ReportAnalyticsPayload {
  attendanceBreakdown: { present: number; absent: number; late: number; excused: number };
  confirmationsBreakdown: { confirmed: number; pending: number; excused: number };
  facultyBreakdown: Array<{ label: string; count: number }>;
  dailyTrend: Array<{ date: string; duties: number; present: number; absent: number }>;
}

export function AdminReportsPage() {
  const navigate = useNavigate();
  const { adminProfile, adminLoading } = useAuth();

  const [catalog, setCatalog] = useState<ReportCatalogItem[]>([]);
  const [studentsList, setStudentsList] = useState<StudentOption[]>([]);
  const [selectedType, setSelectedType] = useState('attendance');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [studentId, setStudentId] = useState('');

  const [report, setReport] = useState<GeneratedReportPayload | null>(null);
  const [analytics, setAnalytics] = useState<ReportAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canViewReports = Boolean(
    adminProfile && (adminProfile.isSuperAdmin || adminProfile.permissions.includes('view_reports'))
  );
  const canExportPdf = Boolean(
    adminProfile && (adminProfile.isSuperAdmin || adminProfile.permissions.includes('export_reports'))
  );

  useEffect(() => {
    if (!adminLoading && !adminProfile) {
      navigate('/admin/login', { replace: true });
    } else if (!adminLoading && adminProfile && !canViewReports) {
      navigate('/forbidden', { replace: true });
    }
  }, [adminLoading, adminProfile, canViewReports, navigate]);

  const loadCatalog = useCallback(async () => {
    if (!adminProfile || !canViewReports) return;
    try {
      const res = await adminAuthFetch('/api/admin/reports/catalog');
      const json = await res.json();
      if (res.ok) {
        setCatalog(json.reports || []);
        setStudentsList(json.students || []);
      }
    } catch {
      // ignore
    }
  }, [adminProfile, canViewReports]);

  const loadReport = useCallback(async () => {
    if (!adminProfile || !canViewReports) return;
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      if (studentId) params.set('studentId', studentId);

      const res = await adminAuthFetch(
        `/api/admin/reports/${encodeURIComponent(selectedType)}?${params.toString()}`
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'تعذر تحميل التقرير.');
        return;
      }
      setReport(json.report);
      setAnalytics(json.analytics);
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, [adminProfile, canViewReports, selectedType, fromDate, toDate, studentId]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleExportPdf = async () => {
    if (!canExportPdf) return;
    try {
      setExportingPdf(true);
      setError(null);
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      if (studentId) params.set('studentId', studentId);

      const res = await adminAuthFetch(
        `/api/admin/reports/${encodeURIComponent(selectedType)}/pdf?${params.toString()}`
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error || 'تعذر تصدير ملف PDF.');
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ugem-report-${selectedType}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError('تعذر تحميل ملف PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  if (adminLoading || !adminProfile || !canViewReports) return null;

  const attendTotal = analytics
    ? analytics.attendanceBreakdown.present +
      analytics.attendanceBreakdown.absent +
      analytics.attendanceBreakdown.late +
      analytics.attendanceBreakdown.excused
    : 0;

  const confirmTotal = analytics
    ? analytics.confirmationsBreakdown.confirmed +
      analytics.confirmationsBreakdown.pending +
      analytics.confirmationsBreakdown.excused
    : 0;

  return (
    <DashboardLayout role="admin" pageTitle="التقارير والإحصائيات">
      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-[#0D4A2E] dark:text-[#34D399]" />
            <div>
              <h2 className="font-display font-bold text-base">مركز التقارير الرسمية وتصدير PDF</h2>
              <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
                اختر نوع التقرير والفترة الزمنية لاستعراض البيانات الحقيقية وتصديرها بصيغة PDF عربية.
              </p>
            </div>
          </div>

          {canExportPdf && (
            <button
              type="button"
              disabled={exportingPdf || loading}
              onClick={handleExportPdf}
              className="h-10 px-4 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              {exportingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4 text-[#FACC15]" />
              )}
              <span>{exportingPdf ? 'جارٍ إنشاء PDF...' : 'تصدير PDF عربي'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="report-type" className="block text-xs font-semibold mb-1">
              نوع التقرير (11 تقريراً)
            </label>
            <select
              id="report-type"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full h-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-xs font-semibold"
            >
              {(catalog.length > 0
                ? catalog
                : [{ type: 'attendance', titleAr: 'تقرير الحضور', descriptionAr: '' }]
              ).map((item) => (
                <option key={item.type} value={item.type}>
                  {item.titleAr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-from" className="block text-xs font-semibold mb-1">
              من تاريخ
            </label>
            <input
              id="report-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full h-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-xs font-mono-num"
            />
          </div>

          <div>
            <label htmlFor="report-to" className="block text-xs font-semibold mb-1">
              إلى تاريخ
            </label>
            <input
              id="report-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full h-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-xs font-mono-num"
            />
          </div>

          <div>
            <label htmlFor="report-student" className="block text-xs font-semibold mb-1">
              تصفية حسب طالب (اختياري)
            </label>
            <select
              id="report-student"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full h-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-xs"
            >
              <option value="">جميع الطلبة</option>
              {studentsList.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.fullName} ({st.universityId})
                </option>
              ))}
            </select>
          </div>
        </div>

        {(fromDate || toDate || studentId) && (
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
                setStudentId('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#526158] dark:text-[#98AB9F] hover:text-[#0D4A2E] dark:hover:text-white cursor-pointer"
            >
              <Filter className="h-3.5 w-3.5" />
              <span>مسح جميع الفلاتر</span>
            </button>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] dark:bg-[#2A1215] p-4 flex items-center gap-2 text-xs text-[#B91C1C] dark:text-[#F87171]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Real DB-backed Charts */}
      {analytics && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <PieChart className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
              <h3 className="font-display font-bold text-sm">توزيع الحضور والغياب والتأكيدات</h3>
            </div>

            <div className="space-y-3 text-xs">
              {[
                { label: 'حاضرون', count: analytics.attendanceBreakdown.present, color: '#15803D' },
                { label: 'غائبون', count: analytics.attendanceBreakdown.absent, color: '#DC2626' },
                { label: 'متأخرون', count: analytics.attendanceBreakdown.late, color: '#EAB308' },
                { label: 'معذورون', count: analytics.attendanceBreakdown.excused, color: '#64748B' },
              ].map((bar) => {
                const pct = attendTotal > 0 ? Math.round((bar.count / attendTotal) * 100) : 0;
                return (
                  <div key={bar.label} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{bar.label}</span>
                      <span className="font-mono-num text-[#526158] dark:text-[#98AB9F]">
                        {bar.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#F2EFE6] dark:bg-[#1A2921] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: bar.color }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="pt-3 border-t border-[#F0ECE2] dark:border-[#1B2D24] grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-[#FAF8F2] dark:bg-[#0B1310] p-2">
                  <p className="text-[11px] text-[#526158] dark:text-[#98AB9F]">مؤكد</p>
                  <p className="font-bold font-mono-num text-sm text-[#0D4A2E] dark:text-[#34D399]">
                    {analytics.confirmationsBreakdown.confirmed}
                  </p>
                </div>
                <div className="rounded-lg bg-[#FAF8F2] dark:bg-[#0B1310] p-2">
                  <p className="text-[11px] text-[#526158] dark:text-[#98AB9F]">بانتظار التأكيد</p>
                  <p className="font-bold font-mono-num text-sm text-[#C9971C]">
                    {analytics.confirmationsBreakdown.pending}
                  </p>
                </div>
                <div className="rounded-lg bg-[#FAF8F2] dark:bg-[#0B1310] p-2">
                  <p className="text-[11px] text-[#526158] dark:text-[#98AB9F]">نسبة التأكيد</p>
                  <p className="font-bold font-mono-num text-sm">
                    {confirmTotal > 0
                      ? `${Math.round((analytics.confirmationsBreakdown.confirmed / confirmTotal) * 100)}%`
                      : '0%'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <BarChart3 className="h-4 w-4 text-[#C9971C]" />
              <h3 className="font-display font-bold text-sm">توزيع الطلبة حسب الكلية والنشاط اليومي</h3>
            </div>

            {analytics.facultyBreakdown.length === 0 ? (
              <p className="text-xs text-[#526158] dark:text-[#98AB9F] py-8 text-center">
                لا توجد بيانات طلبة مسجلة بعد لعرض الرسم البياني.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                {(() => {
                  const maxFaculty = Math.max(...analytics.facultyBreakdown.map((f) => f.count), 1);
                  return analytics.facultyBreakdown.map((fac) => (
                    <div key={fac.label} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate">{fac.label}</span>
                        <span className="font-mono-num shrink-0">{fac.count} طالب</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#F2EFE6] dark:bg-[#1A2921] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0D4A2E] dark:bg-[#28995F]"
                          style={{ width: `${Math.round((fac.count / maxFaculty) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ));
                })()}
              </div>
            )}

            {analytics.dailyTrend.length > 0 && (
              <div className="pt-3 border-t border-[#F0ECE2] dark:border-[#1B2D24] space-y-2">
                <p className="text-[11px] font-semibold text-[#526158] dark:text-[#98AB9F]">
                  أحدث أيام المداومة (المداومات · الحضور · الغياب)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {analytics.dailyTrend.slice(-5).map((d) => (
                    <div
                      key={d.date}
                      className="rounded-lg border border-[#EDE9DF] dark:border-[#1E3127] p-2 text-center text-[11px]"
                    >
                      <p className="font-mono-num font-semibold">{d.date.slice(5)}</p>
                      <p className="font-mono-num text-[#0D4A2E] dark:text-[#34D399] mt-0.5">
                        {d.present} حضور
                      </p>
                      <p className="font-mono-num text-[#B91C1C] dark:text-[#F87171]">
                        {d.absent} غياب
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Report Data Table */}
      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-4">
        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
          </div>
        ) : report ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <div>
                <h3 className="font-display font-bold text-base">{report.titleAr}</h3>
                <p className="text-xs text-[#526158] dark:text-[#98AB9F]">{report.subtitleAr}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {report.summary.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-1.5 text-xs"
                  >
                    <span className="text-[#526158] dark:text-[#98AB9F]">{item.label}: </span>
                    <strong className="font-mono-num text-[#0D4A2E] dark:text-[#34D399]">
                      {item.value}
                    </strong>
                  </div>
                ))}
              </div>
            </div>

            {report.rows.length === 0 ? (
              <p className="text-xs text-[#526158] dark:text-[#98AB9F] py-10 text-center">
                لا توجد سجلات مطابقة في قاعدة البيانات لهذا التقرير أو الفلاتر المحددة.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right border-collapse">
                  <thead>
                    <tr className="bg-[#0D4A2E] text-white">
                      {report.columns.map((col) => (
                        <th key={col.key} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
                    {report.rows.map((row, idx) => (
                      <tr
                        key={idx}
                        className="hover:bg-[#FAF8F2] dark:hover:bg-[#17271F] transition-colors"
                      >
                        {report.columns.map((col) => (
                          <td key={col.key} className="px-3 py-2.5 font-mono-num">
                            {String(row[col.key] ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : null}
      </section>
    </DashboardLayout>
  );
}
