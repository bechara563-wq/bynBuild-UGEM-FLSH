import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  getPresidentSessionToken,
  logOutFirebase,
  sendAdminPasswordReset,
  sendVerificationForUser,
  setPresidentSessionToken,
  signInWithEmail,
  signInWithGoogle,
  translateFirebaseAuthError,
} from '../lib/firebase';
import type { AdminUserProfile, StudentRecord } from '../types';

interface AuthContextValue {
  adminProfile: AdminUserProfile | null;
  adminLoading: boolean;
  adminError: string | null;
  clearAdminError: () => void;
  signInPresidentWithCode: (code: string) => Promise<AdminUserProfile | null>;
  updatePresidentToken: (token: string) => void;
  signInAdmin: (rememberSession?: boolean) => Promise<AdminUserProfile | null>;
  signInAdminWithEmail: (
    email: string,
    password: string,
    rememberSession?: boolean
  ) => Promise<AdminUserProfile | null>;
  sendAdminResetEmail: (email: string) => Promise<{ ok: boolean; message: string }>;
  signOutAdmin: () => Promise<void>;
  refreshAdminProfile: () => Promise<void>;
  studentToken: string | null;
  studentProfile: StudentRecord | null;
  setStudentSession: (token: string, student: StudentRecord) => void;
  signOutStudent: () => void;
  studentFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [adminProfile, setAdminProfile] = useState<AdminUserProfile | null>(null);
  const [adminLoading, setAdminLoading] = useState<boolean>(true);
  const [adminError, setAdminError] = useState<string | null>(null);
  const isManualSignInRef = useRef<boolean>(false);

  const [studentToken, setStudentToken] = useState<string | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentRecord | null>(null);

  const clearAdminError = useCallback(() => {
    setAdminError(null);
  }, []);

  const updatePresidentToken = useCallback((token: string) => {
    setPresidentSessionToken(token);
  }, []);

  const recordLoginAudit = async (token: string) => {
    await fetch('/api/admin/auth/log-login', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => undefined);
  };

  const fetchBackendAdminProfile = useCallback(
    async (options?: {
      forceRefresh?: boolean;
      silentOnUnauthorized?: boolean;
    }): Promise<AdminUserProfile | null> => {
      try {
        const presidentToken = getPresidentSessionToken();
        let token: string | null = presidentToken;

        if (!token) {
          await auth.authStateReady();
          const user = auth.currentUser;
          if (!user) {
            setAdminProfile(null);
            return null;
          }
          token = await user.getIdToken(Boolean(options?.forceRefresh));
        }

        const response = await fetch('/api/admin/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setAdminProfile(null);
          if (response.status === 401 || response.status === 403) {
            setPresidentSessionToken(null);
            await logOutFirebase().catch(() => undefined);
          }
          if (options?.silentOnUnauthorized && (response.status === 401 || response.status === 403)) {
            setAdminError(null);
          } else {
            setAdminError(data.error || 'تعذر التحقق من صلاحية الإدارة.');
          }
          return null;
        }
        setAdminError(null);
        setAdminProfile(data.admin);
        return data.admin as AdminUserProfile;
      } catch (error) {
        setAdminProfile(null);
        setAdminError(error instanceof Error ? error.message : 'تعذر الاتصال بخادم المصادقة.');
        return null;
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (isManualSignInRef.current) {
        return;
      }
      if (getPresidentSessionToken()) {
        setAdminLoading(false);
        return;
      }
      if (!user) {
        setAdminProfile(null);
        setAdminLoading(false);
        return;
      }
      setAdminLoading(true);
      await fetchBackendAdminProfile({ silentOnUnauthorized: true });
      setAdminLoading(false);
    });
    return () => unsubscribe();
  }, [fetchBackendAdminProfile]);

  const signInPresidentWithCode = async (code: string): Promise<AdminUserProfile | null> => {
    const trimmed = code.trim();
    if (!trimmed) {
      setAdminError('يُرجى إدخال الكود السري للرئيس.');
      return null;
    }

    isManualSignInRef.current = true;
    setAdminLoading(true);
    setAdminError(null);

    try {
      if (auth.currentUser) {
        await logOutFirebase().catch(() => undefined);
      }
      setPresidentSessionToken(null);

      const response = await fetch('/api/auth/president/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.token || !data.admin) {
        setAdminProfile(null);
        setPresidentSessionToken(null);
        setAdminError(data.error || 'الكود السري غير صحيح.');
        return null;
      }

      setPresidentSessionToken(String(data.token));
      setAdminError(null);
      setAdminProfile(data.admin as AdminUserProfile);
      return data.admin as AdminUserProfile;
    } catch {
      setPresidentSessionToken(null);
      setAdminProfile(null);
      setAdminError('تعذر الاتصال بخادم التحقق حالياً.');
      return null;
    } finally {
      isManualSignInRef.current = false;
      setAdminLoading(false);
    }
  };

  const signInAdmin = async (rememberSession = true): Promise<AdminUserProfile | null> => {
    isManualSignInRef.current = true;
    setAdminLoading(true);
    setAdminError(null);
    try {
      setPresidentSessionToken(null);
      if (auth.currentUser) {
        await logOutFirebase().catch(() => undefined);
      }
      const credential = await signInWithGoogle(rememberSession);
      const freshToken = await credential.user.getIdToken(true);
      const response = await fetch('/api/admin/me', {
        headers: { Authorization: `Bearer ${freshToken}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        await logOutFirebase().catch(() => undefined);
        setAdminProfile(null);
        setAdminError(data.error || 'تعذر التحقق من صلاحية الإدارة.');
        return null;
      }
      await recordLoginAudit(freshToken);
      setAdminError(null);
      setAdminProfile(data.admin as AdminUserProfile);
      return data.admin as AdminUserProfile;
    } catch (error) {
      setAdminError(translateFirebaseAuthError(error, 'google'));
      return null;
    } finally {
      isManualSignInRef.current = false;
      setAdminLoading(false);
    }
  };

  const signInAdminWithEmail = async (
    email: string,
    password: string,
    rememberSession = true
  ): Promise<AdminUserProfile | null> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setAdminError('يُرجى إدخال بريد إلكتروني صحيح.');
      return null;
    }
    if (!password) {
      setAdminError('يُرجى إدخال كلمة المرور.');
      return null;
    }

    isManualSignInRef.current = true;
    setAdminLoading(true);
    setAdminError(null);

    try {
      setPresidentSessionToken(null);
      if (auth.currentUser) {
        await logOutFirebase().catch(() => undefined);
      }

      const credential = await signInWithEmail(normalizedEmail, password, rememberSession);
      const freshToken = await credential.user.getIdToken(true);
      const response = await fetch('/api/admin/me', {
        headers: { Authorization: `Bearer ${freshToken}` },
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (data.code === 'EMAIL_NOT_VERIFIED') {
          await sendVerificationForUser(credential.user).catch(() => undefined);
          await logOutFirebase().catch(() => undefined);
          setAdminProfile(null);
          setAdminError(
            'البريد الإلكتروني غير مؤكد بعد. تم إرسال رابط تأكيد إلى بريدك الإلكتروني؛ يُرجى فتحه لتفعيل الحساب ثم إعادة تسجيل الدخول.'
          );
          return null;
        }
        await logOutFirebase().catch(() => undefined);
        setAdminProfile(null);
        setAdminError(data.error || 'تعذر التحقق من صلاحية الإدارة.');
        return null;
      }

      await recordLoginAudit(freshToken);
      setAdminError(null);
      setAdminProfile(data.admin as AdminUserProfile);
      return data.admin as AdminUserProfile;
    } catch (error) {
      await logOutFirebase().catch(() => undefined);
      setAdminProfile(null);
      setAdminError(translateFirebaseAuthError(error, 'login'));
      return null;
    } finally {
      isManualSignInRef.current = false;
      setAdminLoading(false);
    }
  };

  const sendAdminResetEmail = async (
    email: string
  ): Promise<{ ok: boolean; message: string }> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return { ok: false, message: 'يُرجى إدخال بريد إلكتروني صحيح.' };
    }

    try {
      await sendAdminPasswordReset(normalizedEmail);
      await fetch('/api/auth/admin-password-reset-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
      }).catch(() => undefined);

      return {
        ok: true,
        message:
          'إذا كان البريد الإلكتروني مسجلاً ومعتمداً في إدارة النظام، فقد تم إرسال رابط تعيين أو استعادة كلمة المرور إليه.',
      };
    } catch (error) {
      return {
        ok: false,
        message: translateFirebaseAuthError(error, 'reset'),
      };
    }
  };

  const signOutAdmin = async () => {
    setPresidentSessionToken(null);
    await logOutFirebase().catch(() => undefined);
    setAdminProfile(null);
    setAdminError(null);
  };

  const refreshAdminProfile = async () => {
    if (getPresidentSessionToken() || auth.currentUser) {
      await fetchBackendAdminProfile({ forceRefresh: true });
    }
  };

  const setStudentSession = (token: string, student: StudentRecord) => {
    setStudentToken(token);
    setStudentProfile(student);
  };

  const signOutStudent = () => {
    setStudentToken(null);
    setStudentProfile(null);
  };

  const studentFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      if (!studentToken) {
        throw new Error('يجب تسجيل الدخول كطالب أولاً.');
      }
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${studentToken}`);
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(input, { ...init, headers });
    },
    [studentToken]
  );

  return (
    <AuthContext.Provider
      value={{
        adminProfile,
        adminLoading,
        adminError,
        clearAdminError,
        signInPresidentWithCode,
        updatePresidentToken,
        signInAdmin,
        signInAdminWithEmail,
        sendAdminResetEmail,
        signOutAdmin,
        refreshAdminProfile,
        studentToken,
        studentProfile,
        setStudentSession,
        signOutStudent,
        studentFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
