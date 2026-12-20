import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, Megaphone, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';

interface PublicAnnouncementItem {
  id: number;
  title: string;
  content: string;
  publishedAt: string;
  authorName: string | null;
}

export function StudentAnnouncementsPage() {
  const navigate = useNavigate();
  const { studentToken, studentProfile, studentFetch, signOutStudent } = useAuth();

  const [items, setItems] = useState<PublicAnnouncementItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnnouncements = useCallback(async () => {
    if (!studentToken) return;
    try {
      setLoading(true);
      const res = await studentFetch('/api/student/announcements');
      if (res.status === 401) {
        signOutStudent();
        navigate('/student/login', { replace: true });
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'تعذر تحميل الإعلانات.');
        return;
      }
      setItems(json.announcements || []);
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, [studentToken, studentFetch, signOutStudent, navigate]);

  useEffect(() => {
    if (!studentToken) {
      navigate('/student/login', { replace: true });
      return;
    }
    void loadAnnouncements();
  }, [studentToken, navigate, loadAnnouncements]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.content.toLowerCase().includes(q) ||
        (i.authorName || '').toLowerCase().includes(q)
    );
  }, [items, search]);

  if (!studentToken || !studentProfile) return null;

  return (
    <DashboardLayout role="student" pageTitle="الإعلانات والتعميمات">
      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Megaphone className="h-5 w-5 text-[#C9971C] dark:text-[#E0B034]" />
          <div>
            <h2 className="font-display font-bold text-base">إعلانات الاتحاد العام للطلبة الموريتانيين</h2>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
              التعميمات والقرارات الرسمية الصادرة عن الإدارة
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="h-4 w-4 absolute right-3 top-2.5 text-[#526158]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث في الإعلانات"
            className="min-h-[38px] w-64 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] pr-9 pl-3 py-1.5 text-xs"
          />
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] dark:bg-[#2A1215] p-4 flex items-center gap-2 text-sm text-[#B91C1C] dark:text-[#F87171]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <section className="space-y-4">
        {loading ? (
          <div className="py-12 flex justify-center rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17]">
            <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] space-y-2">
            <Megaphone className="h-8 w-8 mx-auto text-[#526158]" />
            <p className="text-sm font-medium">لا توجد إعلانات منشورة حالياً.</p>
          </div>
        ) : (
          filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
                <h3 className="font-display font-bold text-base">{item.title}</h3>
                <span className="text-xs font-mono-num text-[#526158] dark:text-[#98AB9F]">
                  {new Date(item.publishedAt).toLocaleDateString('ar-MR')}
                </span>
              </div>
              <p className="text-sm text-[#142019] dark:text-[#DCE5DF] leading-relaxed whitespace-pre-line">
                {item.content}
              </p>
              <p className="text-[11px] text-[#6B7A70] dark:text-[#7E9286]">
                صادر عن: {item.authorName || 'إدارة الاتحاد'}
              </p>
            </article>
          ))
        )}
      </section>
    </DashboardLayout>
  );
}
