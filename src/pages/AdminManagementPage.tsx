import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Plus,
  Shield,
  ShieldOff,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import {
  adminAuthFetch,
  getCurrentAuthProviders,
  provisionAdminEmailPassword,
  sendAdminPasswordReset,
  translateFirebaseAuthError,
  updateOrLinkCurrentAdminPassword,
} from '../lib/firebase';
import type { AdministratorItem, PermissionCatalogItem } from '../types';

export function AdminManagementPage() {
  const navigate = useNavigate();
  const { adminProfile, adminLoading, signOutAdmin } = useAuth();

  const [admins, setAdmins] = useState<AdministratorItem[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newTitle, setNewTitle] = useState('مسؤول إداري');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [sendResetOnCreate, setSendResetOnCreate] = useState(true);
  const [newPerms, setNewPerms] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const [editingAdminId, setEditingAdminId] = useState<number | null>(null);
  const [editingEmail, setEditingEmail] = useState('');
  const [editingTitle, setEditingTitle] = useState('');
  const [editingPerms, setEditingPerms] = useState<string[]>([]);
  const [savingId, setSavingId] = useState<number | null>(null);

  const [nextSuperEmail, setNextSuperEmail] = useState('');
  const [confirmedEmailOwnership, setConfirmedEmailOwnership] = useState(false);
  const [updatingEmail, setUpdatingEmail] = useState(false);

  const [hasPasswordProvider, setHasPasswordProvider] = useState<boolean>(false);
  const [currentSuperPassword, setCurrentSuperPassword] = useState('');
  const [nextSuperPassword, setNextSuperPassword] = useState('');
  const [confirmSuperPassword, setConfirmSuperPassword] = useState('');
  const [showSuperPasswords, setShowSuperPasswords] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);

  useEffect(() => {
    if (!adminLoading) {
      if (!adminProfile) navigate('/admin/login', { replace: true });
      else if (!adminProfile.isSuperAdmin) navigate('/forbidden', { replace: true });
    }
  }, [adminLoading, adminProfile, navigate]);

  const syncAuthProviders = useCallback(() => {
    const providers = getCurrentAuthProviders();
    setHasPasswordProvider(providers.includes('password'));
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [adminsRes, catalogRes] = await Promise.all([
        adminAuthFetch('/api/admin/administrators'),
        adminAuthFetch('/api/admin/permissions-catalog'),
      ]);
      const adminsJson = await adminsRes.json();
      const catalogJson = await catalogRes.json();

      if (adminsRes.ok) setAdmins(adminsJson.administrators || []);
      if (catalogRes.ok) setCatalog(catalogJson.permissions || []);
    } catch {
      setFeedback({ type: 'err', text: 'تعذر تحميل بيانات المسؤولين والصلاحيات.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminProfile?.isSuperAdmin) {
      void loadData();
      syncAuthProviders();
    }
  }, [adminProfile, loadData, syncAuthProviders]);

  const logSecurityEvent = async (
    eventType: 'super_admin_password_updated' | 'admin_password_reset_sent' | 'admin_password_provisioned',
    targetAdminId?: number,
    targetEmail?: string
  ) => {
    await adminAuthFetch('/api/admin/auth/log-security-event', {
      method: 'POST',
      body: JSON.stringify({ eventType, targetAdminId, targetEmail }),
    }).catch(() => undefined);
  };

  const togglePermInList = (list: string[], code: string): string[] =>
    list.includes(code) ? list.filter((c) => c !== code) : [...list, code];

  const handleCreateAdmin = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    const trimmedPassword = newPassword.trim();
    if (trimmedPassword && trimmedPassword.length < 8) {
      setFeedback({
        type: 'err',
        text: 'يجب أن تتكون كلمة المرور الأولية من 8 أحرف على الأقل (أو تركها فارغة لإرسال رابط الإعداد).',
      });
      return;
    }

    setCreating(true);
    try {
      const normalizedEmail = newEmail.trim().toLowerCase();
      const res = await adminAuthFetch('/api/admin/administrators', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newName,
          email: normalizedEmail,
          titleAr: newTitle,
          permissions: newPerms,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر إضافة المسؤول.' });
        return;
      }

      const createdId = Number(json.administrator?.id || 0);
      let extraNote = '';

      if (trimmedPassword) {
        try {
          const provisionStatus = await provisionAdminEmailPassword(normalizedEmail, trimmedPassword);
          if (provisionStatus === 'created_and_verified_sent') {
            await logSecurityEvent('admin_password_provisioned', createdId, normalizedEmail);
            extraNote =
              ' تم إنشاء حساب الدخول بالبريد وكلمة المرور وإرسال رابط تأكيد البريد الإلكتروني للمسؤول.';
          } else {
            await logSecurityEvent('admin_password_reset_sent', createdId, normalizedEmail);
            extraNote =
              ' البريد مسجل مسبقاً في نظام المصادقة، لذا تم إرسال رابط تعيين/تغيير كلمة المرور إليه.';
          }
        } catch (err) {
          extraNote = ` (${translateFirebaseAuthError(err, 'provision')})`;
        }
      } else if (sendResetOnCreate) {
        try {
          await sendAdminPasswordReset(normalizedEmail);
          await logSecurityEvent('admin_password_reset_sent', createdId, normalizedEmail);
          extraNote = ' تم إرسال رابط إعداد كلمة المرور إلى بريده الإلكتروني.';
        } catch (err) {
          extraNote = ` (تعذر إرسال رابط كلمة المرور: ${translateFirebaseAuthError(err, 'reset')})`;
        }
      }

      setFeedback({
        type: 'ok',
        text: `${json.message || 'تمت إضافة المسؤول بنجاح.'}${extraNote}`,
      });
      setNewName('');
      setNewEmail('');
      setNewTitle('مسؤول إداري');
      setNewPassword('');
      setNewPerms([]);
      await loadData();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (admin: AdministratorItem) => {
    setFeedback(null);
    setSavingId(admin.id);
    try {
      const res = await adminAuthFetch(`/api/admin/administrators/${admin.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !admin.isActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحديث حالة الحساب.' });
        return;
      }
      setFeedback({
        type: 'ok',
        text: admin.isActive ? 'تم تعطيل حساب المسؤول.' : 'تمت إعادة تفعيل حساب المسؤول.',
      });
      await loadData();
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveAdminChanges = async (
    adminId: number,
    payload: { email?: string; titleAr?: string; permissions: string[] }
  ) => {
    setFeedback(null);
    setSavingId(adminId);
    try {
      const res = await adminAuthFetch(`/api/admin/administrators/${adminId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحديث بيانات المسؤول.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message || 'تم تحديث بيانات وصلاحيات المسؤول بنجاح.' });
      setEditingAdminId(null);
      await loadData();
    } finally {
      setSavingId(null);
    }
  };

  const handleSendPasswordResetForAdmin = async (admin: AdministratorItem) => {
    setFeedback(null);
    setSavingId(admin.id);
    try {
      await sendAdminPasswordReset(admin.email);
      await logSecurityEvent('admin_password_reset_sent', admin.id, admin.email);
      setFeedback({
        type: 'ok',
        text: `تم إرسال رابط تعيين أو تغيير كلمة المرور إلى البريد (${admin.email}) بنجاح.`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: translateFirebaseAuthError(error, 'reset'),
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleSuperEmailChange = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setUpdatingEmail(true);
    try {
      const res = await adminAuthFetch('/api/admin/super-admin/email', {
        method: 'PATCH',
        body: JSON.stringify({
          newEmail: nextSuperEmail,
          confirmedVerification: confirmedEmailOwnership,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحديث البريد الإلكتروني.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      setTimeout(async () => {
        await signOutAdmin();
        navigate('/admin/login');
      }, 1500);
    } finally {
      setUpdatingEmail(false);
    }
  };

  const handleSuperPasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (nextSuperPassword.length < 8) {
      setFeedback({ type: 'err', text: 'يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل.' });
      return;
    }
    if (nextSuperPassword !== confirmSuperPassword) {
      setFeedback({ type: 'err', text: 'تأكيد كلمة المرور غير متطابق.' });
      return;
    }

    setUpdatingPassword(true);
    try {
      const mode = await updateOrLinkCurrentAdminPassword({
        currentPassword: hasPasswordProvider ? currentSuperPassword : undefined,
        newPassword: nextSuperPassword,
      });
      await logSecurityEvent('super_admin_password_updated', adminProfile?.adminId, adminProfile?.email);
      syncAuthProviders();
      setCurrentSuperPassword('');
      setNextSuperPassword('');
      setConfirmSuperPassword('');
      setFeedback({
        type: 'ok',
        text:
          mode === 'linked'
            ? 'تم تعيين كلمة مرور لحساب الرئيس الأعلى وربطها بنجاح. يمكنك الآن تسجيل الدخول بالبريد وكلمة المرور أو عبر Google.'
            : 'تم تحديث كلمة مرور الرئيس الأعلى بنجاح.',
      });
    } catch (error) {
      const message =
        error instanceof Error && !('code' in error)
          ? error.message
          : translateFirebaseAuthError(error, 'password_change');
      setFeedback({ type: 'err', text: message });
    } finally {
      setUpdatingPassword(false);
    }
  };

  if (adminLoading || !adminProfile?.isSuperAdmin) {
    return null;
  }

  return (
    <DashboardLayout role="admin" pageTitle="إدارة المسؤولين والصلاحيات">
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

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
          <Plus className="h-5 w-5 text-[#0D4A2E] dark:text-[#34D399]" />
          <h2 className="font-display font-bold text-lg">إضافة مسؤول إداري جديد</h2>
        </div>

        <form onSubmit={handleCreateAdmin} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="adminName" className="block text-xs font-semibold mb-1.5">
                الاسم الكامل للمسؤول
              </label>
              <input
                id="adminName"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="مثال: محمد الأمين ولد ..."
                className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="adminEmailNew" className="block text-xs font-semibold mb-1.5">
                البريد الإلكتروني المعتمد
              </label>
              <input
                id="adminEmailNew"
                type="email"
                dir="ltr"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="adminTitle" className="block text-xs font-semibold mb-1.5">
                الصفة الإدارية
              </label>
              <input
                id="adminTitle"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="مشرف المداومة"
                className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="adminPasswordNew" className="block text-xs font-semibold mb-1.5">
                كلمة مرور أولية (اختياري)
              </label>
              <div className="relative">
                <input
                  id="adminPasswordNew"
                  type={showNewPassword ? 'text' : 'password'}
                  dir="ltr"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="8 أحرف فأكثر"
                  className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] pr-3 pl-10 py-2 text-sm font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-2 top-2 h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#526158] hover:bg-[#EDE9DF] dark:hover:bg-[#1B2D24] cursor-pointer"
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          {!newPassword.trim() && (
            <label className="flex items-center gap-2 text-xs text-[#526158] dark:text-[#98AB9F] cursor-pointer">
              <input
                type="checkbox"
                checked={sendResetOnCreate}
                onChange={(e) => setSendResetOnCreate(e.target.checked)}
                className="accent-[#0D4A2E]"
              />
              <span>إرسال رابط تعيين كلمة المرور إلى البريد الإلكتروني تلقائياً بعد الإنشاء</span>
            </label>
          )}

          <div>
            <p className="text-xs font-semibold mb-2.5 text-[#526158] dark:text-[#98AB9F]">
              تحديد الصلاحيات الممنوحة لهذا المسؤول:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {catalog.map((perm) => {
                const checked = newPerms.includes(perm.code);
                return (
                  <label
                    key={perm.code}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#0D4A2E] dark:border-[#34D399] bg-[#0D4A2E]/5 dark:bg-[#34D399]/10 font-semibold'
                        : 'border-[#E2DDD0] dark:border-[#23382D]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setNewPerms((prev) => togglePermInList(prev, perm.code))}
                      className="accent-[#0D4A2E]"
                    />
                    <span>{perm.nameAr}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
            <span>{creating ? 'جارٍ الإضافة...' : 'إضافة المسؤول ومنح الصلاحيات'}</span>
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-4">
        <h2 className="font-display font-bold text-lg">قائمة المسؤولين في النظام</h2>

        {loading ? (
          <div className="py-8 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
          </div>
        ) : (
          <div className="space-y-3">
            {admins.map((admin) => {
              const isEditing = editingAdminId === admin.id;
              return (
                <div
                  key={admin.id}
                  className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm">{admin.fullName}</span>
                        <span className="text-xs text-[#526158] dark:text-[#98AB9F]">
                          · {admin.isSuperAdmin ? 'الرئيس الأعلى' : admin.titleAr}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            admin.isActive
                              ? 'text-[#0D4A2E] dark:text-[#34D399]'
                              : 'text-[#B91C1C] dark:text-[#F87171]'
                          }`}
                        >
                          · {admin.isActive ? 'نشط' : 'معطّل'}
                        </span>
                      </div>
                      <p className="text-xs font-mono-num text-[#526158] dark:text-[#98AB9F] mt-0.5" dir="ltr">
                        {admin.email}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={savingId === admin.id}
                        onClick={() => handleSendPasswordResetForAdmin(admin)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] text-xs font-semibold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-[#C9971C]" />
                        <span>رابط تعيين/تغيير كلمة المرور</span>
                      </button>

                      {!admin.isSuperAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingAdminId(null);
                              } else {
                                setEditingAdminId(admin.id);
                                setEditingEmail(admin.email);
                                setEditingTitle(admin.titleAr);
                                setEditingPerms(admin.permissions);
                              }
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] text-xs font-semibold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
                          >
                            {isEditing ? 'إلغاء التعديل' : 'تعديل البيانات والصلاحيات'}
                          </button>

                          <button
                            type="button"
                            disabled={savingId === admin.id}
                            onClick={() => handleSaveAdminChanges(admin.id, { permissions: [] })}
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] text-xs font-semibold text-[#A37408] dark:text-[#E0B034] hover:bg-[#FFFDF7] dark:hover:bg-[#1A1A11] cursor-pointer"
                          >
                            <ShieldOff className="h-3.5 w-3.5" />
                            <span>إلغاء جميع الصلاحيات</span>
                          </button>

                          <button
                            type="button"
                            disabled={savingId === admin.id}
                            onClick={() => handleToggleActive(admin)}
                            className={`inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                              admin.isActive
                                ? 'border border-[#B91C1C]/35 text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215]'
                                : 'bg-[#0D4A2E] text-white hover:bg-[#145C3A]'
                            }`}
                          >
                            {admin.isActive ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                <span>تعطيل</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>إعادة تفعيل</span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {!admin.isSuperAdmin && !isEditing && (
                    <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
                      الصلاحيات المفعّلة:{' '}
                      {admin.permissions.length === 0
                        ? 'لا توجد صلاحيات ممنوحة حالياً'
                        : admin.permissions
                            .map((code) => catalog.find((c) => c.code === code)?.nameAr || code)
                            .join(' · ')}
                    </p>
                  )}

                  {isEditing && (
                    <div className="pt-3 border-t border-[#F0ECE2] dark:border-[#1B2D24] space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            البريد الإلكتروني للمسؤول
                          </label>
                          <input
                            type="email"
                            dir="ltr"
                            value={editingEmail}
                            onChange={(e) => setEditingEmail(e.target.value)}
                            className="w-full h-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-xs font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">الصفة الإدارية</label>
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            className="w-full h-10 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        {catalog.map((perm) => {
                          const checked = editingPerms.includes(perm.code);
                          return (
                            <label
                              key={perm.code}
                              className="flex items-center gap-2 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] px-2.5 py-2 text-xs cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setEditingPerms((prev) => togglePermInList(prev, perm.code))
                                }
                                className="accent-[#0D4A2E]"
                              />
                              <span>{perm.nameAr}</span>
                            </label>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        disabled={savingId === admin.id}
                        onClick={() =>
                          handleSaveAdminChanges(admin.id, {
                            email: editingEmail,
                            titleAr: editingTitle,
                            permissions: editingPerms,
                          })
                        }
                        className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#0D4A2E] text-white text-xs font-semibold hover:bg-[#145C3A] cursor-pointer"
                      >
                        {savingId === admin.id ? 'جارٍ الحفظ...' : 'حفظ التغييرات والصلاحيات'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
            <Lock className="h-5 w-5 text-[#0D4A2E] dark:text-[#34D399]" />
            <h2 className="font-display font-bold text-lg">
              {hasPasswordProvider
                ? 'تغيير كلمة مرور الرئيس الأعلى'
                : 'تعيين كلمة مرور للرئيس الأعلى'}
            </h2>
          </div>

          <p className="text-xs text-[#526158] dark:text-[#98AB9F] leading-relaxed">
            {hasPasswordProvider
              ? 'يمكنك تحديث كلمة المرور الحالية الخاصة بالدخول بالبريد الإلكتروني مع الإبقاء على تسجيل الدخول عبر Google مفعلاً.'
              : 'حسابك مسجل حالياً عبر Google فقط. يمكنك تعيين كلمة مرور الآن لتمكين تسجيل الدخول المباشر بالبريد الإلكتروني وكلمة المرور.'}
          </p>

          <form onSubmit={handleSuperPasswordChange} className="space-y-3">
            {hasPasswordProvider && (
              <div>
                <label
                  htmlFor="super-current-pass"
                  className="block text-xs font-semibold mb-1"
                >
                  كلمة المرور الحالية
                </label>
                <input
                  id="super-current-pass"
                  type={showSuperPasswords ? 'text' : 'password'}
                  dir="ltr"
                  required
                  value={currentSuperPassword}
                  onChange={(e) => setCurrentSuperPassword(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm font-mono-num"
                />
              </div>
            )}

            <div>
              <label htmlFor="super-new-pass" className="block text-xs font-semibold mb-1">
                كلمة المرور الجديدة (8 أحرف على الأقل)
              </label>
              <input
                id="super-new-pass"
                type={showSuperPasswords ? 'text' : 'password'}
                dir="ltr"
                required
                minLength={8}
                value={nextSuperPassword}
                onChange={(e) => setNextSuperPassword(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="super-confirm-pass" className="block text-xs font-semibold mb-1">
                تأكيد كلمة المرور الجديدة
              </label>
              <input
                id="super-confirm-pass"
                type={showSuperPasswords ? 'text' : 'password'}
                dir="ltr"
                required
                minLength={8}
                value={confirmSuperPassword}
                onChange={(e) => setConfirmSuperPassword(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm font-mono-num"
              />
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer text-[#526158] dark:text-[#98AB9F]">
              <input
                type="checkbox"
                checked={showSuperPasswords}
                onChange={(e) => setShowSuperPasswords(e.target.checked)}
                className="accent-[#0D4A2E]"
              />
              <span>إظهار كلمات المرور</span>
            </label>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={updatingPassword}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {updatingPassword
                  ? 'جارٍ التحديث...'
                  : hasPasswordProvider
                  ? 'تحديث كلمة المرور'
                  : 'تعيين وربط كلمة المرور'}
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
            <Mail className="h-5 w-5 text-[#C9971C]" />
            <h2 className="font-display font-bold text-lg">إعدادات بريد الرئيس الأعلى</h2>
          </div>

          <p className="text-xs text-[#526158] dark:text-[#98AB9F] leading-relaxed">
            البريد الحالي للرئيس الأعلى:{' '}
            <span className="font-mono-num font-semibold" dir="ltr">
              {adminProfile.email}
            </span>
            . لتغيير البريد الإلكتروني المعتمد لحساب الرئيس، يُرجى إدخال البريد الجديد وتأكيد التحقق من ملكيته.
          </p>

          <form onSubmit={handleSuperEmailChange} className="space-y-3">
            <input
              type="email"
              dir="ltr"
              required
              value={nextSuperEmail}
              onChange={(e) => setNextSuperEmail(e.target.value)}
              placeholder="new-president-email@example.com"
              className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3.5 py-2 text-sm font-mono-num"
            />

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedEmailOwnership}
                onChange={(e) => setConfirmedEmailOwnership(e.target.checked)}
                className="accent-[#0D4A2E]"
              />
              <span>أؤكد أن البريد الإلكتروني الجديد مفعل ومُتحقق منه ومملوك لي شخصياً.</span>
            </label>

            <button
              type="submit"
              disabled={updatingEmail || !confirmedEmailOwnership}
              className="min-h-[40px] px-5 py-2 rounded-xl border border-[#0D4A2E] text-[#0D4A2E] dark:text-[#34D399] dark:border-[#34D399] text-xs font-semibold hover:bg-[#0D4A2E]/5 disabled:opacity-50 cursor-pointer"
            >
              {updatingEmail ? 'جارٍ التحديث...' : 'تحديث البريد الإلكتروني للرئيس'}
            </button>
          </form>
        </section>
      </div>
    </DashboardLayout>
  );
}
