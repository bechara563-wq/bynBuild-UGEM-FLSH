import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Megaphone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

interface AdminAnnouncement {
  id: number;
  title: string;
  content: string;
  isPublished: boolean;
  publishedAt: string;
  updatedAt: string;
  authorName: string | null;
}

export function AdminAnnouncementsPage() {
  const navigate = useNavigate();
  const { adminProfile, adminLoading } = useAuth();

  const [items, setItems] = useState<AdminAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<AdminAnnouncement | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const canPublish =
    adminProfile?.isSuperAdmin || adminProfile?.permissions.includes('publish_announcements');

  useEffect(() => {
    if (!adminLoading && !adminProfile) {
      navigate('/admin/login', { replace: true });
      return;
    }
    if (!adminLoading && adminProfile && !canPublish) {
      navigate('/forbidden', { replace: true });
    }
  }, [adminLoading, adminProfile, canPublish, navigate]);

  const loadAnnouncements = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminAuthFetch('/api/admin/announcements');
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحميل الإعلانات.' });
        return;
      }
      setItems(json.announcements || []);
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminProfile && canPublish) {
      void loadAnnouncements();
    }
  }, [adminProfile, canPublish, loadAnnouncements]);

  const openCreateModal = () => {
    setEditingItem(null);
    setTitle('');
    setContent('');
    setIsPublished(true);
    setModalError(null);
    setShowModal(true);
  };

  const openEditModal = (item: AdminAnnouncement) => {
    setEditingItem(item);
    setTitle(item.title);
    setContent(item.content);
    setIsPublished(item.isPublished);
    setModalError(null);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    setFeedback(null);

    try {
      const url = editingItem
        ? `/api/admin/announcements/${editingItem.id}`
        : '/api/admin/announcements';
      const method = editingItem ? 'PATCH' : 'POST';

      const res = await adminAuthFetch(url, {
        method,
        body: JSON.stringify({ title, content, isPublished }),
      });
      const json = await res.json();
      if (!res.ok) {
        setModalError(json.error || 'تعذر حفظ الإعلان.');
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      setShowModal(false);
      await loadAnnouncements();
    } catch {
      setModalError('تعذر الاتصال بالخادم.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: AdminAnnouncement) => {
    setFeedback(null);
    const res = await adminAuthFetch(`/api/admin/announcements/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPublished: !item.isPublished }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: json.error || 'تعذر تحديث حالة الإعلان.' });
      return;
    }
    setFeedback({ type: 'ok', text: json.message });
    await loadAnnouncements();
  };

  const handleDelete = async (id: number) => {
    setFeedback(null);
    const res = await adminAuthFetch(`/api/admin/announcements/${id}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: json.error || 'تعذر حذف الإعلان.' });
      return;
    }
    setFeedback({ type: 'ok', text: json.message });
    await loadAnnouncements();
  };

  if (adminLoading || !adminProfile || !canPublish) return null;

  return (
    <DashboardLayout role="admin" pageTitle="إدارة الإعلانات العامة">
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
        <div>
          <h2 className="font-display font-bold text-base">الإعلانات الرسمية للاتحاد</h2>
          <p className="text-xs text-[#526158] dark:text-[#98AB9F] mt-0.5">
            عند نشر أي إعلان جديد يصل إشعار فوري لجميع الطلبة النشطين ويظهر في بوابة الإعلانات.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>إعلان جديد</span>
        </button>
      </section>

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden">
        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <Megaphone className="h-8 w-8 mx-auto text-[#526158]" />
            <p className="text-sm font-medium">لا توجد إعلانات مضافة حتى الآن.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAF8F2]/60 dark:hover:bg-[#17271F]/40"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display font-bold text-base">{item.title}</h3>
                    <span
                      className={`text-xs font-semibold ${
                        item.isPublished
                          ? 'text-[#0D4A2E] dark:text-[#34D399]'
                          : 'text-[#A37408] dark:text-[#E0B034]'
                      }`}
                    >
                      · {item.isPublished ? 'منشور للطلبة' : 'مسودة مخفية'}
                    </span>
                  </div>
                  <p className="text-xs text-[#142019] dark:text-[#DCE5DF] leading-relaxed whitespace-pre-line">
                    {item.content}
                  </p>
                  <p className="text-[11px] text-[#6B7A70] dark:text-[#7E9286] font-mono-num">
                    بواسطة {item.authorName || 'الإدارة'} ·{' '}
                    {new Date(item.publishedAt).toLocaleString('ar-MR')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(item)}
                    className="h-9 px-3 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
                  >
                    {item.isPublished ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>إخفاء</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>نشر</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="h-9 px-3 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>تعديل</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="h-9 px-3 rounded-lg border border-[#B91C1C]/30 text-[#B91C1C] dark:text-[#F87171] inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <h3 className="font-display font-bold text-base">
                {editingItem ? 'تعديل الإعلان' : 'إنشاء إعلان جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="h-8 w-8 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="rounded-xl border border-[#B91C1C]/45 bg-[#FEF2F2] dark:bg-[#2A1215] p-3 text-xs text-[#B91C1C] dark:text-[#F87171]"
              >
                {modalError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">عنوان الإعلان</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: تعميم بشأن مواعيد المداومة الأسبوعية"
                  className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">نص الإعلان</label>
                <textarea
                  required
                  minLength={5}
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="اكتب تفاصيل الإعلان كاملة بوضوح..."
                  className="w-full rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="accent-[#0D4A2E]"
                />
                <span>نشر الإعلان مباشرة للطلبة وإرسال تنبيه لهم</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'جارٍ الحفظ...' : 'حفظ الإعلان'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
