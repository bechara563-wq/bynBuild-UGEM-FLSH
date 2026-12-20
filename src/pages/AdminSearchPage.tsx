import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeftRight,
  Calendar,
  FileText,
  Loader2,
  Megaphone,
  Search,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

interface SearchResponse {
  query: string;
  students: Array<{
    id: number;
    fullName: string;
    universityId: string;
    faculty: string;
    major: string;
    isActive: boolean;
  }>;
  duties: Array<{
    id: number;
    title: string;
    dutyDate: string;
    weekdayAr: string;
    startTime: string;
    endTime: string;
    status: string;
  }>;
  excuses: Array<{
    id: number;
    dutyId: number;
    dutyTitle: string;
    dutyDate: string;
    studentName: string;
    reason: string;
    status: string;
  }>;
  swaps: Array<{
    id: number;
    dutyTitle: string;
    dutyDate: string;
    reason: string;
    status: string;
  }>;
  announcements: Array<{
    id: number;
    title: string;
    content: string;
    isPublished: boolean;
  }>;
}

export function AdminSearchPage() {
  const navigate = useNavigate();
  const { adminProfile, adminLoading } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!adminLoading && !adminProfile) {
      navigate('/admin/login', { replace: true });
    }
  }, [adminLoading, adminProfile, navigate]);

  const handleSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError('يرجى إدخال كلمتين أو حرفين على الأقل للبحث.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await adminAuthFetch(`/api/admin/search?q=${encodeURIComponent(trimmed)}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'تعذر تنفيذ البحث.');
        return;
      }
      setResults(json);
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  };

  if (adminLoading || !adminProfile) return null;

  const totalMatches = results
    ? results.students.length +
      results.duties.length +
      results.excuses.length +
      results.swaps.length +
      results.announcements.length
    : 0;

  return (
    <DashboardLayout role="admin" pageTitle="البحث المتقدم">
      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Search className="h-5 w-5 text-[#0D4A2E] dark:text-[#34D399]" />
          <div>
            <h2 className="font-display font-bold text-base">البحث الشامل في النظام</h2>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
              ابحث عن الطلبة بالاسم أو الرقم الجامعي أو الهاتف، أو ابحث في المداومات والأعذار والتبديلات والإعلانات.
            </p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="اكتب اسم الطالب، الرقم الجامعي، عنوان المداومة، أو كلمة مفتاحية..."
            className="flex-1 h-11 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-4 text-sm focus:outline-none focus:border-[#0D4A2E]"
          />
          <button
            type="submit"
            disabled={loading}
            className="h-11 px-6 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer shrink-0"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span>بحث متقدم</span>
          </button>
        </form>

        {error && (
          <div className="rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] dark:bg-[#2A1215] p-3 flex items-center gap-2 text-xs text-[#B91C1C] dark:text-[#F87171]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {results && (
        <section className="space-y-4">
          <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
            نتائج البحث عن «{results.query}»: <strong className="font-mono-num">{totalMatches}</strong> نتيجة
          </p>

          {totalMatches === 0 ? (
            <div className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-10 text-center text-xs text-[#526158] dark:text-[#98AB9F]">
              لم يتم العثور على نتائج مطابقة لكلمة البحث.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {results.students.length > 0 && (
                <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
                    <div className="flex items-center gap-2 font-display font-bold text-sm">
                      <Users className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
                      <span>الطلبة ({results.students.length})</span>
                    </div>
                    <Link to="/admin/students" className="text-xs text-[#0D4A2E] dark:text-[#34D399] hover:underline">
                      فتح إدارة الطلبة
                    </Link>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {results.students.map((st) => (
                      <li key={st.id} className="pb-2 border-b border-[#F5F2EA] dark:border-[#1B2D24] last:border-b-0">
                        <p className="font-bold">{st.fullName}</p>
                        <p className="text-[#526158] dark:text-[#98AB9F] font-mono-num">
                          {st.universityId} · {st.faculty} · {st.major}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {results.duties.length > 0 && (
                <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
                    <div className="flex items-center gap-2 font-display font-bold text-sm">
                      <Calendar className="h-4 w-4 text-[#C9971C]" />
                      <span>المداومات ({results.duties.length})</span>
                    </div>
                    <Link to="/admin/duties" className="text-xs text-[#0D4A2E] dark:text-[#34D399] hover:underline">
                      فتح المداومات
                    </Link>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {results.duties.map((d) => (
                      <li key={d.id} className="pb-2 border-b border-[#F5F2EA] dark:border-[#1B2D24] last:border-b-0">
                        <Link to={`/duties/${d.id}`} className="font-bold hover:underline">
                          {d.title}
                        </Link>
                        <p className="text-[#526158] dark:text-[#98AB9F] font-mono-num">
                          {d.weekdayAr} · {d.dutyDate} · {d.startTime} - {d.endTime}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {results.excuses.length > 0 && (
                <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
                    <div className="flex items-center gap-2 font-display font-bold text-sm">
                      <FileText className="h-4 w-4 text-[#0D4A2E]" />
                      <span>طلبات الأعذار ({results.excuses.length})</span>
                    </div>
                    <Link to="/admin/excuses" className="text-xs text-[#0D4A2E] dark:text-[#34D399] hover:underline">
                      مراجعة الأعذار
                    </Link>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {results.excuses.map((ex) => (
                      <li key={ex.id} className="pb-2 border-b border-[#F5F2EA] dark:border-[#1B2D24] last:border-b-0">
                        <p className="font-bold">
                          {ex.studentName} · {ex.dutyTitle}
                        </p>
                        <p className="text-[#526158] dark:text-[#98AB9F]">{ex.reason}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {results.swaps.length > 0 && (
                <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
                    <div className="flex items-center gap-2 font-display font-bold text-sm">
                      <ArrowLeftRight className="h-4 w-4 text-[#C9971C]" />
                      <span>طلبات التبديل ({results.swaps.length})</span>
                    </div>
                    <Link to="/admin/swaps" className="text-xs text-[#0D4A2E] dark:text-[#34D399] hover:underline">
                      مراجعة التبديلات
                    </Link>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {results.swaps.map((sw) => (
                      <li key={sw.id} className="pb-2 border-b border-[#F5F2EA] dark:border-[#1B2D24] last:border-b-0">
                        <p className="font-bold">
                          {sw.dutyTitle} ({sw.dutyDate})
                        </p>
                        <p className="text-[#526158] dark:text-[#98AB9F]">{sw.reason}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {results.announcements.length > 0 && (
                <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-3 lg:col-span-2">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
                    <div className="flex items-center gap-2 font-display font-bold text-sm">
                      <Megaphone className="h-4 w-4 text-[#0D4A2E]" />
                      <span>الإعلانات ({results.announcements.length})</span>
                    </div>
                    <Link to="/admin/announcements" className="text-xs text-[#0D4A2E] dark:text-[#34D399] hover:underline">
                      إدارة الإعلانات
                    </Link>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {results.announcements.map((an) => (
                      <li key={an.id} className="pb-2 border-b border-[#F5F2EA] dark:border-[#1B2D24] last:border-b-0">
                        <p className="font-bold">{an.title}</p>
                        <p className="text-[#526158] dark:text-[#98AB9F] line-clamp-2">{an.content}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </DashboardLayout>
  );
}
