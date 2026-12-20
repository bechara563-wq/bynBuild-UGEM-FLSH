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

interface StudentMessageRow {
  id: number;
  subject: string;
  body: string;
  audienceScope: string;
  isRead: boolean;
  createdAt: string;
  senderName?: string;
  recipientName?: string;
}

export function StudentMessagesPage() {
  const navigate = useNavigate();
  const { studentToken, studentProfile, studentFetch, signOutStudent } = useAuth();

  const [inbox, setInbox] = useState<StudentMessageRow[]>([]);
  const [sent, setSent] = useState<StudentMessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'inbox' | 'sent'>('inbox');

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadMessages = useCallback(async () => {
    if (!studentToken) return;
    try {
      setLoading(true);
      const res = await studentFetch('/api/student/messages');
      if (res.status === 401) {
        signOutStudent();
        navigate('/student/login', { replace: true });
        return;
      }
      const json = await res.json();
      if (res.ok) {
        setInbox(json.inbox || []);
        setSent(json.sent || []);
      }
    } catch {
      setFeedback({ type: 'err', text: 'تعذر تحميل الرسائل.' });
    } finally {
      setLoading(false);
    }
  }, [studentToken, studentFetch, signOutStudent, navigate]);

  useEffect(() => {
    if (!studentToken) {
      navigate('/student/login', { replace: true });
      return;
    }
    void loadMessages();
  }, [studentToken, navigate, loadMessages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setFeedback(null);

    try {
      const res = await studentFetch('/api/student/messages', {
        method: 'POST',
        body: JSON.stringify({ subject, body }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر إرسال الرسالة.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      setSubject('');
      setBody('');
      await loadMessages();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSending(false);
    }
  };

  const handleMarkRead = async (id: number) => {
    const res = await studentFetch(`/api/student/messages/${id}/read`, { method: 'PATCH' });
    if (res.ok) {
      setInbox((prev) => prev.map((m) => (m.id === id ? { ...m, isRead: true } : m)));
    }
  };

  if (!studentToken || !studentProfile) return null;

  return (
    <DashboardLayout role="student" pageTitle="الرسائل الداخلية">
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
          <Send className="h-4 w-4 text-[#0D4A2E] dark:text-[#34D399]" />
          <h2 className="font-display font-bold text-base">مراسلة إدارة الاتحاد</h2>
        </div>

        <form onSubmit={handleSend} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">الموضوع</label>
            <input
              type="text"
              required
              minLength={2}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="مثال: استفسار حول جدول المداومة"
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
              placeholder="اكتب رسالتك لإدارة الاتحاد..."
              className="w-full rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 min-h-[40px] px-5 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sending ? 'جارٍ الإرسال...' : 'إرسال إلى الإدارة'}</span>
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
            <span>الواردة ({inbox.length})</span>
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
            <span>الصادرة ({sent.length})</span>
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
          </div>
        ) : activeTab === 'inbox' ? (
          inbox.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#526158] dark:text-[#98AB9F]">
              لا توجد رسائل واردة في صندوقك حالياً.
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
            لم ترسل أي رسائل بعد.
          </p>
        ) : (
          <div className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
            {sent.map((m) => (
              <div key={m.id} className="p-5 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-sm">{m.subject}</h3>
                  <span className="text-xs text-[#526158] dark:text-[#98AB9F]">
                    · إلى: {m.recipientName}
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
