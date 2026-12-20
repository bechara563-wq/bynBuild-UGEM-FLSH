import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Info,
  Loader2,
  Search,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';

interface AssignedDutyOption {
  dutyId: number;
  title: string;
  dutyDate: string;
  weekdayAr: string;
  startTime: string;
  endTime: string;
  status: string;
}

interface SwapCandidate {
  id: number;
  fullName: string;
  universityId: string;
  faculty: string;
}

interface StudentSwapItem {
  id: number;
  dutyId: number;
  dutyTitle: string;
  dutyDate: string;
  weekdayAr: string;
  startTime: string;
  endTime: string;
  requesterStudentId: number;
  requesterName: string;
  substituteStudentId: number;
  substituteName: string;
  reason: string;
  status: 'under_review' | 'approved' | 'rejected';
  adminNote: string | null;
  requestedAt: string;
  reviewedAt: string | null;
}

const SWAP_STATUS_LABELS: Record<string, string> = {
  under_review: 'قيد المراجعة',
  approved: 'مقبول',
  rejected: 'مرفوض',
};

export function StudentSwapsPage() {
  const navigate = useNavigate();
  const { studentToken, studentProfile, studentFetch, signOutStudent } = useAuth();

  const [duties, setDuties] = useState<AssignedDutyOption[]>([]);
  const [candidates, setCandidates] = useState<SwapCandidate[]>([]);
  const [swaps, setSwaps] = useState<StudentSwapItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [dutyId, setDutyId] = useState('');
  const [substituteId, setSubstituteId] = useState('');
  const [candidateFilter, setCandidateFilter] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!studentToken) return;
    try {
      setLoading(true);
      const [meRes, candRes, swapsRes] = await Promise.all([
        studentFetch('/api/student/me'),
        studentFetch('/api/student/swap-candidates'),
        studentFetch('/api/student/swaps'),
      ]);

      if (meRes.status === 401 || candRes.status === 401 || swapsRes.status === 401) {
        signOutStudent();
        navigate('/student/login', { replace: true });
        return;
      }

      const meJson = await meRes.json();
      const candJson = await candRes.json();
      const swapsJson = await swapsRes.json();

      if (meRes.ok) {
        const activeDuties: AssignedDutyOption[] = (meJson.assignments || []).filter(
          (a: AssignedDutyOption) => a.status !== 'cancelled'
        );
        setDuties(activeDuties);
        setDutyId((prev) =>
          prev && activeDuties.some((d) => String(d.dutyId) === prev)
            ? prev
            : activeDuties[0]
            ? String(activeDuties[0].dutyId)
            : ''
        );
      }

      if (candRes.ok) {
        const list: SwapCandidate[] = candJson.candidates || [];
        setCandidates(list);
        setSubstituteId((prev) =>
          prev && list.some((c) => String(c.id) === prev)
            ? prev
            : list[0]
            ? String(list[0].id)
            : ''
        );
      }

      if (swapsRes.ok) {
        setSwaps(swapsJson.swaps || []);
      }
    } catch {
      setFeedback({ type: 'err', text: 'تعذر تحميل بيانات تبديل المداومات.' });
    } finally {
      setLoading(false);
    }
  }, [studentToken, studentFetch, signOutStudent, navigate]);

  useEffect(() => {
    if (!studentToken) {
      navigate('/student/login', { replace: true });
      return;
    }
    void loadData();
  }, [studentToken, navigate, loadData]);

  const filteredCandidates = useMemo(() => {
    const q = candidateFilter.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.universityId.toLowerCase().includes(q) ||
        c.faculty.toLowerCase().includes(q)
    );
  }, [candidates, candidateFilter]);

  useEffect(() => {
    if (
      filteredCandidates.length > 0 &&
      !filteredCandidates.some((c) => String(c.id) === substituteId)
    ) {
      setSubstituteId(String(filteredCandidates[0].id));
    }
  }, [filteredCandidates, substituteId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const res = await studentFetch('/api/student/swaps', {
        method: 'POST',
        body: JSON.stringify({
          dutyId: Number(dutyId),
          substituteStudentId: Number(substituteId),
          reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر إرسال طلب التبديل.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      setReason('');
      await loadData();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!studentToken || !studentProfile) return null;

  return (
    <DashboardLayout role="student" pageTitle="طلب تبديل مداومة">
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

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
          <ArrowLeftRight className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
          <h2 className="font-display font-bold text-base">طلب تبديل مداومة مع طالب بديل</h2>
        </div>

        {loading ? (
          <div className="py-6 flex justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#0D4A2E]" />
          </div>
        ) : duties.length === 0 ? (
          <p className="text-xs text-[#526158] dark:text-[#98AB9F] py-3">
            لا توجد مداومات مسندة إليك حالياً لطلب تبديلها.
          </p>
        ) : candidates.length === 0 ? (
          <p className="text-xs text-[#526158] dark:text-[#98AB9F] py-3">
            لا يوجد طلبة نشطون آخرون متاحون كبدلاء في النظام حالياً.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">المداومة المراد تبديلها</label>
                <select
                  required
                  value={dutyId}
                  onChange={(e) => setDutyId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
                >
                  {duties.map((d) => (
                    <option key={d.dutyId} value={d.dutyId}>
                      {d.title} — {d.weekdayAr} {d.dutyDate} ({d.startTime} - {d.endTime})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold">الطالب البديل المقترح</label>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute right-3 top-3 text-[#526158]" />
                  <input
                    type="text"
                    value={candidateFilter}
                    onChange={(e) => setCandidateFilter(e.target.value)}
                    placeholder="تصفية الطلبة بالاسم أو الرقم الجامعي..."
                    className="w-full min-h-[36px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] pr-8 pl-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  required
                  value={substituteId}
                  onChange={(e) => setSubstituteId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
                >
                  {filteredCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.universityId}) — {c.faculty}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">سبب طلب التبديل</label>
              <textarea
                required
                rows={3}
                minLength={5}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="وضح سبب طلب التبديل مع الطالب البديل..."
                className="w-full rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-1.5 text-xs text-[#526158] dark:text-[#98AB9F]">
                <Info className="h-3.5 w-3.5 shrink-0 text-[#C9971C]" />
                <span>يبقى تكليفك سارياً حتى تصدر موافقة المسؤول المختص على التبديل.</span>
              </p>

              <button
                type="submit"
                disabled={submitting || !substituteId}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'جارٍ الإرسال...' : 'إرسال طلب التبديل'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden">
        <div className="p-5 border-b border-[#F0ECE2] dark:border-[#1B2D24] flex items-center gap-2">
          <ArrowLeftRight className="h-4 w-4 text-[#C9971C]" />
          <h3 className="font-display font-bold text-sm">سجل طلبات التبديل</h3>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#0D4A2E]" />
          </div>
        ) : swaps.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-[#526158] dark:text-[#98AB9F]">
            لا توجد طلبات تبديل مرتبطة بحسابك حالياً.
          </div>
        ) : (
          <div className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
            {swaps.map((item) => {
              const isRequester = item.requesterStudentId === studentProfile.id;
              return (
                <div key={item.id} className="p-5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-sm">{item.dutyTitle}</h4>
                      <span className="text-[11px] text-[#526158] dark:text-[#98AB9F]">
                        ({isRequester ? 'طلب صادر منك' : 'ترشيح كبديل لك'})
                      </span>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        item.status === 'approved'
                          ? 'text-[#0D4A2E] dark:text-[#34D399]'
                          : item.status === 'rejected'
                          ? 'text-[#B91C1C] dark:text-[#F87171]'
                          : 'text-[#A37408] dark:text-[#E0B034]'
                      }`}
                    >
                      {SWAP_STATUS_LABELS[item.status] || item.status}
                    </span>
                  </div>

                  <p className="text-xs text-[#526158] dark:text-[#98AB9F] font-mono-num">
                    {item.weekdayAr} · {item.dutyDate} · {item.startTime} — {item.endTime}
                  </p>

                  <p className="text-xs">
                    من <span className="font-semibold">{item.requesterName}</span> إلى{' '}
                    <span className="font-semibold">{item.substituteName}</span>
                  </p>

                  <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
                    السبب: {item.reason}
                  </p>

                  {item.adminNote && (
                    <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
                      ملاحظة الإدارة: {item.adminNote}
                    </p>
                  )}

                  <p className="text-[11px] text-[#6B7A70] dark:text-[#7E9286] font-mono-num">
                    تاريخ الطلب: {new Date(item.requestedAt).toLocaleString('ar-MR')}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </DashboardLayout>
  );
}
