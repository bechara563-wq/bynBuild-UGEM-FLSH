import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Loader2,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

interface AdminSwapItem {
  id: number;
  dutyId: number;
  dutyTitle: string;
  dutyDate: string;
  weekdayAr: string;
  startTime: string;
  endTime: string;
  requesterStudentId: number;
  requesterName: string;
  requesterUniversityId: string;
  substituteStudentId: number;
  substituteName: string;
  substituteUniversityId: string;
  reason: string;
  status: 'under_review' | 'approved' | 'rejected';
  adminNote: string | null;
  requestedAt: string;
  reviewedAt: string | null;
}

type SwapFilter = 'all' | 'under_review' | 'approved' | 'rejected';

const SWAP_STATUS_LABELS: Record<string, string> = {
  under_review: 'قيد المراجعة',
  approved: 'مقبول',
  rejected: 'مرفوض',
};

export function AdminSwapsPage() {
  const navigate = useNavigate();
  const { adminProfile, adminLoading } = useAuth();

  const [swaps, setSwaps] = useState<AdminSwapItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<SwapFilter>('under_review');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [reviewingSwap, setReviewingSwap] = useState<AdminSwapItem | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const canReview =
    adminProfile?.isSuperAdmin || adminProfile?.permissions.includes('review_swaps');

  useEffect(() => {
    if (!adminLoading && !adminProfile) {
      navigate('/admin/login', { replace: true });
      return;
    }
    if (!adminLoading && adminProfile && !canReview) {
      navigate('/forbidden', { replace: true });
    }
  }, [adminLoading, adminProfile, canReview, navigate]);

  const loadSwaps = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminAuthFetch('/api/admin/swaps');
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحميل طلبات التبديل.' });
        return;
      }
      setSwaps(json.swaps || []);
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminProfile && canReview) {
      void loadSwaps();
    }
  }, [adminProfile, canReview, loadSwaps]);

  const filteredSwaps = useMemo(() => {
    if (filter === 'all') return swaps;
    return swaps.filter((s) => s.status === filter);
  }, [swaps, filter]);

  const openModal = (item: AdminSwapItem) => {
    setReviewingSwap(item);
    setAdminNote('');
    setModalError(null);
  };

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (!reviewingSwap) return;
    setSubmitting(true);
    setModalError(null);
    setFeedback(null);

    try {
      const res = await adminAuthFetch(`/api/admin/swaps/${reviewingSwap.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          adminNote: adminNote.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setModalError(json.error || 'تعذر البت في طلب التبديل.');
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      setReviewingSwap(null);
      await loadSwaps();
    } catch {
      setModalError('تعذر الاتصال بالخادم.');
    } finally {
      setSubmitting(false);
    }
  };

  if (adminLoading || !adminProfile || !canReview) return null;

  return (
    <DashboardLayout role="admin" pageTitle="مراجعة طلبات تبديل المداومة">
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

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F2EFE6] dark:bg-[#17271F]">
          {(
            [
              { id: 'under_review', label: 'قيد المراجعة' },
              { id: 'approved', label: 'الموافق عليها' },
              { id: 'rejected', label: 'المرفوضة' },
              { id: 'all', label: 'الكل' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-white dark:bg-[#0D4A2E] text-[#0D4A2E] dark:text-white shadow-xs'
                  : 'text-[#526158] dark:text-[#98AB9F]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden">
        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
          </div>
        ) : filteredSwaps.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <ArrowLeftRight className="h-8 w-8 mx-auto text-[#526158]" />
            <p className="text-sm font-medium">لا توجد طلبات تبديل مطابقة للتصفية الحالية.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
            {filteredSwaps.map((item) => (
              <div
                key={item.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAF8F2]/60 dark:hover:bg-[#17271F]/40"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display font-bold text-base">{item.dutyTitle}</h3>
                    <span
                      className={`text-xs font-semibold ${
                        item.status === 'approved'
                          ? 'text-[#0D4A2E] dark:text-[#34D399]'
                          : item.status === 'rejected'
                          ? 'text-[#B91C1C] dark:text-[#F87171]'
                          : 'text-[#A37408] dark:text-[#E0B034]'
                      }`}
                    >
                      · {SWAP_STATUS_LABELS[item.status] || item.status}
                    </span>
                  </div>

                  <p className="text-xs text-[#526158] dark:text-[#98AB9F] font-mono-num">
                    {item.weekdayAr} · {item.dutyDate} · {item.startTime} — {item.endTime}
                  </p>

                  <p className="text-xs">
                    <span className="font-semibold">الطالب الأصلي:</span> {item.requesterName}{' '}
                    <span className="font-mono-num text-[#526158]">
                      ({item.requesterUniversityId})
                    </span>{' '}
                    ← <span className="font-semibold">الطالب البديل:</span> {item.substituteName}{' '}
                    <span className="font-mono-num text-[#526158]">
                      ({item.substituteUniversityId})
                    </span>
                  </p>

                  <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
                    سبب التبديل: {item.reason}
                  </p>

                  <p className="text-[11px] text-[#6B7A70] dark:text-[#7E9286] font-mono-num">
                    تاريخ الطلب: {new Date(item.requestedAt).toLocaleString('ar-MR')}
                    {item.reviewedAt
                      ? ` · تاريخ المراجعة: ${new Date(item.reviewedAt).toLocaleString('ar-MR')}`
                      : ''}
                  </p>

                  {item.adminNote && (
                    <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
                      ملاحظة الإدارة: {item.adminNote}
                    </p>
                  )}
                </div>

                {item.status === 'under_review' && (
                  <button
                    type="button"
                    onClick={() => openModal(item)}
                    className="h-9 px-4 rounded-lg bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    مراجعة والبت في الطلب
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {reviewingSwap && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <h3 className="font-display font-bold text-base">البت في طلب تبديل المداومة</h3>
              <button
                type="button"
                onClick={() => setReviewingSwap(null)}
                className="h-8 w-8 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="rounded-xl border border-[#B91C1C]/45 bg-[#FEF2F2] dark:bg-[#2A1215] p-3 text-xs text-[#B91C1C] dark:text-[#F87171] leading-relaxed"
              >
                {modalError}
              </div>
            )}

            <div className="space-y-1.5 text-xs">
              <p className="font-bold text-sm">{reviewingSwap.dutyTitle}</p>
              <p className="text-[#526158] dark:text-[#98AB9F] font-mono-num">
                {reviewingSwap.weekdayAr} · {reviewingSwap.dutyDate} · {reviewingSwap.startTime} —{' '}
                {reviewingSwap.endTime}
              </p>
              <p>
                من <span className="font-semibold">{reviewingSwap.requesterName}</span> إلى{' '}
                <span className="font-semibold">{reviewingSwap.substituteName}</span>
              </p>
              <p className="text-[#526158] dark:text-[#98AB9F]">
                السبب: {reviewingSwap.reason}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                ملاحظة الإدارة (اختياري)
              </label>
              <textarea
                rows={3}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="أضف ملاحظة توضيحية للطالب..."
                className="w-full rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDecision('rejected')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl border border-[#B91C1C]/40 text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                <ThumbsDown className="h-3.5 w-3.5" />
                <span>رفض الطلب</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDecision('approved')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                <span>{submitting ? 'جارٍ التحقق والتنفيذ...' : 'موافقة وتنفيذ التبديل'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
