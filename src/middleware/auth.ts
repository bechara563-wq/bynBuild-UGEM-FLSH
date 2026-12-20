import type { NextFunction, Request, Response } from 'express';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  adminPermissions,
  administrators,
  auditLogs,
  permissions,
  presidentAccessCredentials,
  profiles,
  roles,
  students,
} from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  isPresidentSessionToken,
  verifyPresidentSessionToken,
} from '../services/presidentSessionService.ts';
import { ensureBaseCatalogSeeded, ensureInitialSuperAdmin } from '../services/seedService.ts';
import { verifyStudentSessionToken } from '../services/studentSessionService.ts';

export interface AdminAuthContext {
  adminId: number;
  profileId: number;
  email: string;
  fullName: string;
  titleAr: string;
  isSuperAdmin: boolean;
  permissions: string[];
  signInProvider?: string;
}

export interface StudentAuthContext {
  studentId: number;
  profileId: number;
  fullName: string;
  phone: string;
  universityId: string;
  faculty: string;
  major: string;
  academicLevel: string;
}

export interface AuthenticatedRequest extends Request {
  adminContext?: AdminAuthContext;
  studentContext?: StudentAuthContext;
}

export async function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'غير مصرح: رمز التحقق مفقود.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'غير مصرح: رمز التحقق فارغ.' });
    return;
  }

  if (isPresidentSessionToken(token)) {
    try {
      const payload = verifyPresidentSessionToken(token);
      if (!payload) {
        res.status(401).json({ error: 'انتهت صلاحية جلسة الرئيس، يُرجى إعادة إدخال الكود السري.' });
        return;
      }

      const [admin] = await db
        .select()
        .from(administrators)
        .where(eq(administrators.id, payload.adminId));

      if (!admin || !admin.isActive || !admin.isSuperAdmin) {
        res.status(403).json({ error: 'ليس لديك صلاحية للوصول إلى لوحة الرئيس.' });
        return;
      }

      const [cred] = await db
        .select()
        .from(presidentAccessCredentials)
        .where(eq(presidentAccessCredentials.adminId, admin.id));

      if (!cred || cred.tokenVersion !== payload.tokenVersion) {
        res.status(401).json({
          error: 'تم تغيير الكود السري أو انتهت الجلسة. يُرجى تسجيل الدخول بالكود الجديد.',
        });
        return;
      }

      const grantedRows = await db
        .select({ code: permissions.code })
        .from(adminPermissions)
        .innerJoin(permissions, eq(adminPermissions.permissionId, permissions.id))
        .where(eq(adminPermissions.adminId, admin.id));

      req.adminContext = {
        adminId: admin.id,
        profileId: admin.profileId,
        email: admin.email,
        fullName: admin.fullName,
        titleAr: admin.titleAr,
        isSuperAdmin: true,
        permissions: grantedRows.map((r) => r.code),
        signInProvider: 'secret_code',
      };

      next();
      return;
    } catch (error) {
      console.error('President session verification error:', error);
      res.status(401).json({ error: 'جلسة الرئيس غير صالحة أو منتهية الصلاحية.' });
      return;
    }
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const identityEmails = decoded.firebase?.identities?.email;
    const rawEmail =
      decoded.email ||
      (Array.isArray(identityEmails) && identityEmails.length > 0 ? String(identityEmails[0]) : '');
    const email = rawEmail.trim().toLowerCase();

    if (!email) {
      res.status(403).json({ error: 'هذا الحساب لا يحتوي على بريد إلكتروني صالح.' });
      return;
    }

    const signInProvider = decoded.firebase?.sign_in_provider;
    if (decoded.email_verified === false && signInProvider !== 'google.com') {
      res.status(403).json({
        code: 'EMAIL_NOT_VERIFIED',
        error: 'يجب تأكيد البريد الإلكتروني عبر الرابط المرسل إليك قبل تسجيل الدخول.',
      });
      return;
    }

    await ensureBaseCatalogSeeded();

    let [admin] = await db
      .select()
      .from(administrators)
      .where(sql`lower(trim(${administrators.email})) = ${email}`);

    if (!admin) {
      const [byUid] = await db
        .select()
        .from(administrators)
        .where(eq(administrators.firebaseUid, decoded.uid));
      if (byUid && byUid.email.trim().toLowerCase() === email) {
        admin = byUid;
      }
    }

    if (!admin) {
      const seeded = await ensureInitialSuperAdmin(email, decoded.uid, decoded.name);
      if (seeded) {
        admin = seeded;
      }
    }

    if (!admin) {
      console.warn(`Admin login denied for authenticated email: ${email} (uid=${decoded.uid})`);
      res.status(403).json({
        error: `ليس لديك صلاحية للوصول إلى لوحة الإدارة للحساب (${email}). يُرجى التأكد من تسجيل الدخول بالبريد المعتمد أو مراجعة الرئيس الأعلى.`,
      });
      return;
    }

    if (!admin.isActive) {
      res.status(403).json({
        error: 'تم تعطيل هذا الحساب الإداري من قبل الرئيس الأعلى.',
      });
      return;
    }

    let effectiveIsSuperAdmin = admin.isSuperAdmin;
    if (!effectiveIsSuperAdmin) {
      const [roleRow] = await db.select().from(roles).where(eq(roles.id, admin.roleId));
      if (roleRow?.code === 'super_admin') {
        effectiveIsSuperAdmin = true;
      }
    }

    if (!admin.firebaseUid || admin.firebaseUid !== decoded.uid) {
      const previousUid = admin.firebaseUid;
      await db.transaction(async (tx) => {
        await tx
          .update(administrators)
          .set({
            email,
            firebaseUid: decoded.uid,
            lastLoginAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(administrators.id, admin.id));

        await tx
          .update(profiles)
          .set({
            email,
            firebaseUid: decoded.uid,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, admin.profileId));

        await tx.insert(auditLogs).values({
          actorProfileId: admin.profileId,
          actorName: admin.fullName,
          actionType: 'admin_firebase_uid_linked',
          entityType: 'administrator',
          entityId: String(admin.id),
          previousValues: { firebaseUid: previousUid },
          newValues: { email, firebaseUid: decoded.uid, signInProvider: signInProvider || 'unknown' },
        });
      });
    } else {
      await db
        .update(administrators)
        .set({ lastLoginAt: new Date() })
        .where(eq(administrators.id, admin.id));
    }

    const grantedRows = await db
      .select({ code: permissions.code })
      .from(adminPermissions)
      .innerJoin(permissions, eq(adminPermissions.permissionId, permissions.id))
      .where(eq(adminPermissions.adminId, admin.id));

    req.adminContext = {
      adminId: admin.id,
      profileId: admin.profileId,
      email,
      fullName: admin.fullName,
      titleAr: admin.titleAr,
      isSuperAdmin: effectiveIsSuperAdmin,
      permissions: grantedRows.map((r) => r.code),
      signInProvider: signInProvider || undefined,
    };

    next();
  } catch (error) {
    console.error('Admin token verification error:', error);
    res.status(401).json({ error: 'جلسة المصادقة غير صالحة أو منتهية الصلاحية.' });
  }
}

export function requireSuperAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.adminContext?.isSuperAdmin) {
    res.status(403).json({ error: 'هذا الإجراء متاح للرئيس الأعلى فقط.' });
    return;
  }
  next();
}

export function requirePermission(permissionCode: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const ctx = req.adminContext;
    if (!ctx) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    if (ctx.isSuperAdmin || ctx.permissions.includes(permissionCode)) {
      next();
      return;
    }
    res.status(403).json({ error: 'لا تملك الصلاحية اللازمة لتنفيذ هذه العملية.' });
  };
}

export async function requireStudentAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يجب تسجيل الدخول كطالب أولاً.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyStudentSessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'انتهت صلاحية جلسة الطالب، يُرجى تسجيل الدخول مجدداً.' });
    return;
  }

  try {
    const [student] = await db
      .select()
      .from(students)
      .where(eq(students.id, payload.studentId));

    if (!student) {
      res.status(401).json({ error: 'تعذر العثور على حساب الطالب.' });
      return;
    }

    if (!student.isActive) {
      res.status(403).json({ error: 'تم تعطيل حسابك من قبل الإدارة.' });
      return;
    }

    req.studentContext = {
      studentId: student.id,
      profileId: student.profileId,
      fullName: student.fullName,
      phone: student.phone,
      universityId: student.universityId,
      faculty: student.faculty,
      major: student.major,
      academicLevel: student.academicLevel,
    };

    next();
  } catch (error) {
    console.error('Student auth middleware error:', error);
    res.status(500).json({ error: 'حدث خطأ أثناء التحقق من جلسة الطالب.' });
  }
}
