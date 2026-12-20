import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Inbox,
  Loader2,
  Mail,
  Send,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

interface RecipientStudent {
  id: number;
  profileId: number;
  fullName: string;
  universityId: string;
  faculty: string;
  academicLevel: string;
}

interface AdminMessageRow {
  id: number;
  subject: string;
  body: string;
  audienceScope: string;
  isRead: boolean;
  createdAt: string;
  senderName?: string;
  recipientName?: string;
}

const SCOPE_LABELS: Record<string, string> = {
  direct: 'طالب محدد',
  group: 'مجموعة طلبة',
  all_students: 'جميع الطلبة',
  to_admin: 'رسالة من طالب',
};

export function AdminMessagesPage() {
  const navigate = useNavigate();
  const { adminProfile, adminLoading } = useAuth();

  const [students, setStudents] = useState<RecipientStudent[]>([]);
  const [faculties, setFaculties] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>([]);
  const [inbox, setInbox] = useState<AdminMessageRow[]>([]);
  const [sent, setSent] = useState<AdminMessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'inbox' | 'sent'>('inbox');

  const [mode, setMode] = useState<'direct' | 'group' | 'all_students'>('direct');
  const [recipientProfileId, setRecipientProfileId] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canManageMessages =
    adminProfile?.isSuperAdmin || adminProfile?.permissions.includes('manage_messages');

  useEffect(() => {
    if (!adminLoading && !adminProfile) {
      navigate('/admin/login', { replace: true });
      return;
    }
    if (!adminLoading && adminProfile && !canManageMessages) {
      navigate('/forbidden', { replace: true });
    }
  }, [adminLoading, adminProfile, canManageMessages, navigate]);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [recRes, msgRes] = await Promise.all([
        adminAuthFetch('/api/admin/messages/recipients'),
        adminAuthFetch('/api/admin/messages'),
      ]);
      const recJson = await recRes.json();
      const msgJson = await msgRes.json();

      if (recRes.ok) {
        const list: RecipientStudent[] = recJson.students || [];
        setStudents(list);
        setFaculties(recJson.faculties || []);
        setLevels(recJson.academicLevels || []);
        setRecipientProfileId((prev) =>
          prev && list.some((s) => String(s.profileId) === prev)
            ? prev
            : list[0]
            ? String(list[0].profileId)
            : ''
        );
      }
      if (msgRes.ok) {
        setInbox(msgJson.inbox || []);
        setSent(msgJson.sent || []);
      }
    } catch {
      setFeedback({ type: 'err', text: 'تعذر تحميل الرسائل.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminProfile && canManageMessages) {
      void loadAll();
    }
  }, [adminProfile, canManageMessages, loadAll]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setFeedback(null);

    try {
      const payload: Record<string, unknown> = { mode, subject, body };
      if (mode === 'direct') {
        payload.recipientProfileId = Number(recipientProfileId);
      } else if (mode === 'group') {
        payload.faculty = facultyFilter;
        payload.academicLevel = levelFilter;
      }

      const res = await adminAuthFetch('/api/admin/messages', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر إرسال الرسالة.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      setSubject('');
      setBody('');
      await loadAll();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSending(false);
    }
  };

  const handleMarkRead = async (id: number) => {
    const res = await adminAuthFetch(`/api/admin/messages/${id}/read`, { method: 'PATCH' });
    if (res.ok) {
      setInbox((prev) => prev.map((m) => (m.id === id ? { ...m, isRead: true } : m)));
    }
  };

  if (adminLoading || !adminProfile || !canManageMessages) return null;

  return (
    <DashboardLayout role="admin" pageTitle="نظام الرسائل الداخلية">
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
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
            <h2 className="font-display font-bold text-base">إرسال رسالة إدارية</h2>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F2EFE6] dark:bg-[#17271F]">
            {(
              [
                { id: 'direct', label: 'طالب محدد' },
                { id: 'group', label: 'مجموعة طلبة' },
                { id: 'all_students', label: 'جميع الطلبة' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  mode === opt.id
                    ? 'bg-white dark:bg-[#0D4A2E] text-[#0D4A2E] dark:text-white shadow-xs'
                    : 'text-[#526158] dark:text-[#98AB9F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSend} className="space-y-4">
          {mode === 'direct' && (
            <div>
              <label className="block text-xs font-semibold mb-1.5">الطالب المستلم</label>
              {students.length === 0 ? (
                <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
                  لا يوجد طلبة نشطون متاحون حالياً.
                </p>
              ) : (
                <select
                  required
                  value={recipientProfileId}
                  onChange={(e) => setRecipientProfileId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
                >
                  {students.map((st) => (
                    <option key={st.profileId} value={st.profileId}>
                      {st.fullName} ({st.universityId}) — {st.faculty}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {mode === 'group' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1.5">الكلية (اختياري)</label>
                <select
                  value={facultyFilter}
                  onChange={(e) => setFacultyFilter(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
                >
                  <option value="">كل الكليات</option>
                  {faculties.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">المستوى الدراسي (اختياري)</label>
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
                >
                  <option value="">كل المستويات</option>
                  {levels.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {mode === 'all_students' && (
            <p className="text-xs text-[#526158] dark:text-[#98AB9F] font-mono-num">
              سيتم إرسال الرسالة إلى جميع الطلبة النشطين في النظام ({students.length} طالب).
            </p>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1.5">موضوع الرسالة</label>
            <input
              type="text"
              required
              minLength={2}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="مثال: تنبيه بخصوص جدول المداومة"
              className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">نص الرسالة</label>
            <textarea
              required
              minLength={3}
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="اكتب نص الرسالة..."
              className="w-full rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sending || (mode === 'direct' && !recipientProfileId)}
              className="inline-flex items-center gap-2 min-h-[40px] px-5 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sending ? 'جارٍ الإرسال...' : 'إرسال الرسالة'}</span>
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden">
        <div className="p-4 border-b border-[#F0ECE2] dark:border-[#1B2D24] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('inbox')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'inbox'
                ? 'bg-[#0D4A2E] text-white'
                : 'text-[#526158] dark:text-[#98AB9F] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F]'
            }`}
          >
            <Inbox className="h-3.5 w-3.5" />
            <span>الرسائل الواردة ({inbox.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sent')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'sent'
                ? 'bg-[#0D4A2E] text-white'
                : 'text-[#526158] dark:text-[#98AB9F] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F]'
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>الرسائل الصادرة ({sent.length})</span>
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
          </div>
        ) : activeTab === 'inbox' ? (
          inbox.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#526158] dark:text-[#98AB9F]">
              لا توجد رسائل واردة من الطلبة حالياً.
            </p>
          ) : (
            <div className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
              {inbox.map((m) => (
                <div
                  key={m.id}
                  className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    !m.isRead ? 'bg-[#F2FBF6]/70 dark:bg-[#12241B]/60' : ''
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-sm">{m.subject}</h3>
                      <span className="text-xs text-[#526158] dark:text-[#98AB9F]">
                        · من: {m.senderName}
                      </span>
                      {!m.isRead && (
                        <span className="text-[11px] font-bold text-[#0D4A2E] dark:text-[#34D399]">
                          · جديدة
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed whitespace-pre-line">{m.body}</p>
                    <p className="text-[11px] font-mono-num text-[#6B7A70]">
                      {new Date(m.createdAt).toLocaleString('ar-MR')}
                    </p>
                  </div>

                  {!m.isRead && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(m.id)}
                      className="h-8 px-3 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center gap-1 text-xs font-semibold cursor-pointer shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>تعليم كمقروءة</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )
        ) : sent.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#526158] dark:text-[#98AB9F]">
            لم تقم بإرسال أي رسائل صادرة بعد.
          </p>
        ) : (
          <div className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
            {sent.map((m) => (
              <div key={m.id} className="p-5 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-sm">{m.subject}</h3>
                  <span className="text-xs text-[#526158] dark:text-[#98AB9F]">
                    · إلى: {m.recipientName} ({SCOPE_LABELS[m.audienceScope] || m.audienceScope})
                  </span>
                </div>
                <p className="text-xs leading-relaxed whitespace-pre-line">{m.body}</p>
                <p className="text-[11px] font-mono-num text-[#6B7A70]">
                  {new Date(m.createdAt).toLocaleString('ar-MR')}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </DashboardLayout>
  );
}
