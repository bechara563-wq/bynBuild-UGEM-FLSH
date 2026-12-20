import { deleteApp, getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  linkWithCredential,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export function getFirebaseErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code || '');
  }
  return '';
}

export function translateFirebaseAuthError(
  error: unknown,
  context: 'login' | 'google' | 'reset' | 'password_change' | 'provision' = 'login'
): string {
  const code = getFirebaseErrorCode(error);
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return context === 'password_change'
        ? 'كلمة المرور الحالية غير صحيحة.'
        : 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/user-disabled':
      return 'تم تعطيل هذا الحساب في نظام المصادقة.';
    case 'auth/too-many-requests':
      return 'تم تسجيل محاولات متكررة كثيرة. يُرجى الانتظار قليلاً ثم المحاولة مجدداً.';
    case 'auth/network-request-failed':
      return 'تعذر الاتصال بخدمة المصادقة. تحقق من اتصال الإنترنت وحاول مجدداً.';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة جداً؛ يُرجى استخدام 8 أحرف على الأقل تتضمن أرقاماً وحروفاً.';
    case 'auth/requires-recent-login':
      return 'لأسباب أمنية، يُرجى إعادة تسجيل الدخول ثم إعادة تنفيذ تغيير كلمة المرور.';
    case 'auth/popup-closed-by-user':
      return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
    case 'auth/popup-blocked':
      return 'المتصفح حظر نافذة تسجيل الدخول. يُرجى السماح بالنوافذ المنبثقة أو الدخول بالبريد وكلمة المرور.';
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجل مسبقاً في نظام المصادقة.';
    case 'auth/operation-not-allowed':
      return 'طريقة الدخول بالبريد الإلكتروني وكلمة المرور غير مفعلة في إعدادات مشروع المصادقة.';
    default:
      if (context === 'google') {
        return 'تعذر إتمام تسجيل الدخول عبر Google. يُرجى المحاولة مجدداً.';
      }
      if (context === 'reset') {
        return 'تعذر إرسال رابط استعادة كلمة المرور حالياً. يُرجى المحاولة مجدداً.';
      }
      if (context === 'password_change') {
        return 'تعذر تحديث كلمة المرور حالياً. يُرجى المحاولة مجدداً.';
      }
      return 'تعذر إتمام المصادقة بالبريد الإلكتروني وكلمة المرور.';
  }
}

export async function signInWithGoogle(rememberSession = true) {
  await setPersistence(auth, rememberSession ? browserLocalPersistence : browserSessionPersistence);
  return signInWithPopup(auth, googleAuthProvider);
}

export async function signInWithEmail(email: string, password: string, rememberSession = true) {
  await setPersistence(auth, rememberSession ? browserLocalPersistence : browserSessionPersistence);
  return signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
}

export async function sendAdminPasswordReset(email: string) {
  return sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function sendVerificationForUser(user = auth.currentUser) {
  if (!user) return;
  return sendEmailVerification(user);
}

export function getCurrentAuthProviders(): string[] {
  const user = auth.currentUser;
  if (!user) return [];
  return user.providerData.map((p) => p.providerId).filter(Boolean);
}

export async function updateOrLinkCurrentAdminPassword(params: {
  currentPassword?: string;
  newPassword: string;
}): Promise<'updated' | 'linked'> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('يجب تسجيل الدخول بحساب الإدارة أولاً.');
  }

  const newPassword = params.newPassword;
  if (newPassword.length < 8) {
    throw new Error('يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل.');
  }

  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  if (hasPasswordProvider) {
    const currentPassword = String(params.currentPassword || '');
    if (!currentPassword) {
      throw new Error('يرجى إدخال كلمة المرور الحالية للتحقق قبل التغيير.');
    }
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
    return 'updated';
  }

  const linkCred = EmailAuthProvider.credential(user.email, newPassword);
  try {
    await linkWithCredential(user, linkCred);
  } catch (error) {
    if (getFirebaseErrorCode(error) === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(user, googleAuthProvider);
      await linkWithCredential(user, linkCred);
    } else {
      throw error;
    }
  }
  return 'linked';
}

export async function provisionAdminEmailPassword(
  email: string,
  initialPassword: string
): Promise<'created_and_verified_sent' | 'reset_sent'> {
  const normalizedEmail = email.trim().toLowerCase();
  const appName = `ugem-provision-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let secondaryApp: FirebaseApp | null = null;
  let secondaryAuth: ReturnType<typeof getAuth> | null = null;

  try {
    secondaryApp = initializeApp(firebaseConfig, appName);
    secondaryAuth = getAuth(secondaryApp);
    await setPersistence(secondaryAuth, inMemoryPersistence);
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      normalizedEmail,
      initialPassword
    );
    await sendEmailVerification(cred.user).catch(() => undefined);
    return 'created_and_verified_sent';
  } catch (error) {
    if (getFirebaseErrorCode(error) === 'auth/email-already-in-use') {
      await sendPasswordResetEmail(auth, normalizedEmail);
      return 'reset_sent';
    }
    throw error;
  } finally {
    if (secondaryAuth) {
      await signOut(secondaryAuth).catch(() => undefined);
    }
    if (secondaryApp) {
      await deleteApp(secondaryApp).catch(() => undefined);
    }
  }
}

let presidentSessionTokenMemory: string | null = null;

export function setPresidentSessionToken(token: string | null): void {
  presidentSessionTokenMemory = token;
}

export function getPresidentSessionToken(): string | null {
  return presidentSessionTokenMemory;
}

export const logOutFirebase = () => signOut(auth);

export async function adminAuthFetch(input: string, init: RequestInit = {}): Promise<Response> {
  let token: string | null = presidentSessionTokenMemory;
  if (!token) {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      throw new Error('يجب تسجيل الدخول بحساب الإدارة أولاً.');
    }
    token = await user.getIdToken();
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
