import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { and, count, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  adminPermissions,
  administrators,
  announcements,
  attendance,
  auditLogs,
  duties,
  dutyAssignments,
  dutyConfirmations,
  dutySwapRequests,
  excuses,
  messages,
  notifications,
  permissions,
  presidentAccessCredentials,
  profiles,
  roles,
  studentCards,
  studentDuties,
  students,
  systemSettings,
} from './src/db/schema.ts';
import {
  requireAdminAuth,
  requirePermission,
  requireStudentAuth,
  requireSuperAdmin,
  type AuthenticatedRequest,
} from './src/middleware/auth.ts';
import {
  findStudentDutyConflicts,
  getArabicWeekdayFromDate,
  isValidCalendarDate,
  isValidTimeHHMM,
  notifyActiveAdmins,
  timesOverlap,
} from './src/services/dutyService.ts';
import {
  cancelSchedulesForDuty,
  dispatchDueDutyReminders,
  getOrCreateStudentNotificationPreferences,
  resolveSystemTimeZone,
  syncSchedulesForOfficialDuty,
  syncSchedulesForSelfDuty,
  updateStudentNotificationPreferences,
} from './src/services/reminderService.ts';
import {
  VapidConfigurationError,
  countActivePushSubscriptions,
  deactivateStudentPushSubscription,
  getVapidPublicKey,
  sendPushToProfile,
  upsertStudentPushSubscription,
  validatePushSubscriptionInput,
} from './src/services/pushService.ts';
import {
  ensureDefaultSystemSettings,
  exportFullBackupSnapshot,
  restoreBackupSnapshot,
  validateBackupPayload,
} from './src/services/backupService.ts';
import {
  generateReportPdfBuffer,
  generateStudentCardPdfBuffer,
} from './src/services/pdfService.ts';
import { FIXED_STUDENT_FACULTY } from './src/utils/constants.ts';
import {
  AUDIT_ACTION_AR,
  REPORT_CATALOG,
  generateReportData,
  getReportAnalytics,
  isValidReportType,
} from './src/services/reportService.ts';
import {
  checkPresidentLoginRateLimit,
  hashSecretCode,
  resetPresidentLoginRateLimit,
  signPresidentSessionToken,
  verifySecretCodeHash,
} from './src/services/presidentSessionService.ts';
import {
  MAX_STUDENTS_PER_DUTY_SLOT,
  ensurePresidentCredentialSeeded,
  ensureStudentDutyConstraints,
} from './src/services/seedService.ts';
import {
  checkStudentLoginRateLimit,
  resetStudentLoginRateLimit,
  signStudentSessionToken,
} from './src/services/studentSessionService.ts';

function normalizeMauritanianPhoneServer(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '');
  const local = digits.startsWith('222') && digits.length === 11 ? digits.slice(3) : digits;
  if (!/^[234]\d{7}$/.test(local)) {
    return null;
  }
  return `+222${local}`;
}

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const standardJsonParser = express.json({ limit: '1mb' });
  const backupJsonParser = express.json({ limit: '10mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/admin/backup/restore') {
      backupJsonParser(req, res, next);
      return;
    }
    standardJsonParser(req, res, next);
  });

  await Promise.all([
    ensureStudentDutyConstraints().catch((err) => {
      console.error('Failed to ensure student_duties DB constraints:', err);
    }),
    ensurePresidentCredentialSeeded().catch((err) => {
      console.error('Failed to ensure president access credential:', err);
    }),
    ensureDefaultSystemSettings().catch((err) => {
      console.error('Failed to ensure default system settings:', err);
    }),
  ]);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'ugem-duty-system' });
  });

  // =========================================================
  // Student Self-Registration (Instant Automatic Activation)
  // =========================================================
  app.post('/api/students/register', async (req, res) => {
    try {
      const [regSetting] = await db
        .select({ settingValue: systemSettings.settingValue })
        .from(systemSettings)
        .where(eq(systemSettings.settingKey, 'allow_student_self_registration'));

      if (regSetting && regSetting.settingValue === 'false') {
        res.status(403).json({
          error: 'التسجيل الذاتي للطلبة مغلق حالياً من قبل إدارة الاتحاد.',
        });
        return;
      }

      const fullName = String(req.body?.fullName || '').trim();
      const normalizedPhone = normalizeMauritanianPhoneServer(String(req.body?.phone || ''));
      const universityId = String(req.body?.universityId || '').trim();
      const faculty = FIXED_STUDENT_FACULTY;
      const major = String(req.body?.major || '').trim();
      const academicLevel = String(req.body?.academicLevel || '').trim();

      if (fullName.length < 4) {
        res.status(400).json({ error: 'يرجى كتابة الاسم الكامل للطالب (4 أحرف على الأقل).' });
        return;
      }
      if (!normalizedPhone) {
        res.status(400).json({
          error: 'رقم الهاتف الموريتاني غير صالح. يجب أن يتكون من 8 أرقام تبدأ بـ 2 أو 3 أو 4 بعد المفتاح +222.',
        });
        return;
      }
      if (universityId.length < 3) {
        res.status(400).json({ error: 'يرجى إدخال الرقم الجامعي بشكل صحيح.' });
        return;
      }
      if (!major || !academicLevel) {
        res.status(400).json({ error: 'يرجى تعبئة حقول التخصص والمستوى الدراسي.' });
        return;
      }

      const [existingPhone] = await db
        .select({ id: students.id })
        .from(students)
        .where(eq(students.phone, normalizedPhone));

      if (existingPhone) {
        res.status(409).json({
          error: 'رقم الهاتف هذا مسجل مسبقاً في النظام. يمكنك تسجيل الدخول مباشرة برقم هاتفك.',
        });
        return;
      }

      const [existingUniId] = await db
        .select({ id: students.id })
        .from(students)
        .where(eq(students.universityId, universityId));

      if (existingUniId) {
        res.status(409).json({
          error: 'الرقم الجامعي هذا مسجل مسبقاً في النظام. يُرجى التحقق من الرقم الجامعي.',
        });
        return;
      }

      const created = await db.transaction(async (tx) => {
        const [profile] = await tx
          .insert(profiles)
          .values({
            userType: 'student',
            fullName,
            phone: normalizedPhone,
            isActive: true,
          })
          .returning();

        const [student] = await tx
          .insert(students)
          .values({
            profileId: profile.id,
            fullName,
            phone: normalizedPhone,
            universityId,
            faculty,
            major,
            academicLevel,
            isActive: true,
          })
          .returning();

        const verificationToken = crypto.randomBytes(24).toString('hex');
        await tx.insert(studentCards).values({
          studentId: student.id,
          verificationToken,
          isRevoked: false,
        });

        await tx.insert(auditLogs).values({
          actorProfileId: profile.id,
          actorName: fullName,
          actionType: 'student_self_registered',
          entityType: 'student',
          entityId: String(student.id),
          previousValues: null,
          newValues: {
            fullName,
            universityId,
            faculty,
            major,
            academicLevel,
            isActive: true,
          },
        });

        return { student, profileId: profile.id };
      });

      const token = signStudentSessionToken(created.student.id, created.profileId);

      res.status(201).json({
        message: 'تم إنشاء حسابك بنجاح، مرحباً بك في نظام الاتحاد العام للطلبة الموريتانيين.',
        token,
        student: {
          id: created.student.id,
          fullName: created.student.fullName,
          phone: created.student.phone,
          universityId: created.student.universityId,
          faculty: created.student.faculty,
          major: created.student.major,
          academicLevel: created.student.academicLevel,
          isActive: created.student.isActive,
          registeredAt: created.student.registeredAt,
        },
      });
    } catch (error) {
      console.error('Student registration error:', error);
      res.status(500).json({ error: 'تعذر إتمام التسجيل حالياً. يُرجى المحاولة لاحقاً.' });
    }
  });

  // =========================================================
  // Student Phone-Only Login (Rate-Limited)
  // =========================================================
  app.post('/api/students/login', async (req, res) => {
    try {
      const ip = getClientIp(req);
      const ipLimit = checkStudentLoginRateLimit(`ip:${ip}`);
      if (!ipLimit.allowed) {
        res.status(429).json({
          error: `تم تجاوز الحد المسموح لمحاولات الدخول. يُرجى الانتظار ${ipLimit.retryAfterSeconds} ثانية والمحاولة مجدداً.`,
        });
        return;
      }

      const normalizedPhone = normalizeMauritanianPhoneServer(String(req.body?.phone || ''));
      if (!normalizedPhone) {
        res.status(400).json({
          error: 'رقم الهاتف الموريتاني غير صالح. أدخل 8 أرقام تبدأ بـ 2 أو 3 أو 4 بعد المفتاح +222.',
        });
        return;
      }

      const phoneLimit = checkStudentLoginRateLimit(`phone:${normalizedPhone}`);
      if (!phoneLimit.allowed) {
        res.status(429).json({
          error: `تم تقييد محاولات الدخول لهذا الرقم مؤقتاً. يُرجى المحاولة بعد ${phoneLimit.retryAfterSeconds} ثانية.`,
        });
        return;
      }

      const [student] = await db
        .select()
        .from(students)
        .where(eq(students.phone, normalizedPhone));

      if (!student) {
        res.status(404).json({
          code: 'STUDENT_NOT_FOUND',
          error: 'رقم الهاتف غير مسجل في النظام. يمكنك إنشاء حساب طالب جديد الآن والدخول فوراً.',
        });
        return;
      }

      if (!student.isActive) {
        res.status(403).json({
          code: 'STUDENT_DISABLED',
          error: 'هذا الحساب معطّل حالياً من قبل الإدارة. يُرجى مراجعة إدارة الاتحاد لتفعيله.',
        });
        return;
      }

      resetStudentLoginRateLimit(`phone:${normalizedPhone}`);
      const token = signStudentSessionToken(student.id, student.profileId);

      res.json({
        message: 'تم تسجيل الدخول بنجاح.',
        token,
        student: {
          id: student.id,
          fullName: student.fullName,
          phone: student.phone,
          universityId: student.universityId,
          faculty: student.faculty,
          major: student.major,
          academicLevel: student.academicLevel,
          isActive: student.isActive,
          registeredAt: student.registeredAt,
        },
      });
    } catch (error) {
      console.error('Student login error:', error);
      res.status(500).json({ error: 'حدث خطأ أثناء تسجيل الدخول. يُرجى المحاولة لاحقاً.' });
    }
  });

  // =========================================================
  // Authenticated Student Profile & Own Data Only
  // =========================================================
  app.get('/api/student/me', requireStudentAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.studentContext!;
      const [card] = await db
        .select({
          verificationToken: studentCards.verificationToken,
          issuedAt: studentCards.issuedAt,
          isRevoked: studentCards.isRevoked,
        })
        .from(studentCards)
        .where(eq(studentCards.studentId, ctx.studentId));

      const myAssignments = await db
        .select({
          dutyId: duties.id,
          title: duties.title,
          dutyDate: duties.dutyDate,
          weekdayAr: duties.weekdayAr,
          startTime: duties.startTime,
          endTime: duties.endTime,
          notes: duties.notes,
          status: duties.status,
          confirmationStatus: dutyConfirmations.status,
          confirmedAt: dutyConfirmations.confirmedAt,
          attendanceStatus: attendance.status,
        })
        .from(dutyAssignments)
        .innerJoin(duties, eq(dutyAssignments.dutyId, duties.id))
        .leftJoin(
          dutyConfirmations,
          and(
            eq(dutyConfirmations.dutyId, duties.id),
            eq(dutyConfirmations.studentId, ctx.studentId)
          )
        )
        .leftJoin(
          attendance,
          and(eq(attendance.dutyId, duties.id), eq(attendance.studentId, ctx.studentId))
        )
        .where(eq(dutyAssignments.studentId, ctx.studentId))
        .orderBy(duties.dutyDate, duties.startTime);

      const myNotifications = await db
        .select()
        .from(notifications)
        .where(eq(notifications.recipientProfileId, ctx.profileId))
        .orderBy(desc(notifications.createdAt))
        .limit(10);

      const mySelfDuties = await db
        .select()
        .from(studentDuties)
        .where(eq(studentDuties.studentId, ctx.studentId))
        .orderBy(studentDuties.date, studentDuties.startTime);

      res.json({
        student: ctx,
        card: card || null,
        assignments: myAssignments,
        selfDuties: mySelfDuties,
        notifications: myNotifications,
      });
    } catch (error) {
      console.error('Failed to fetch student profile:', error);
      res.status(500).json({ error: 'تعذر تحميل بيانات الطالب.' });
    }
  });

  // =========================================================
  // Admin Auth Profile & Real Dashboard Stats
  // =========================================================
  app.get('/api/admin/me', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    res.json({ admin: req.adminContext });
  });

  const resetAuditCooldowns = new Map<string, number>();

  app.post('/api/admin/auth/log-login', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.adminContext!;
      const provider = ctx.signInProvider || 'unknown';
      const method =
        provider === 'password' ? 'email_password' : provider === 'google.com' ? 'google' : 'firebase';

      await db.insert(auditLogs).values({
        actorProfileId: ctx.profileId,
        actorName: ctx.fullName,
        actionType: 'admin_logged_in',
        entityType: 'administrator',
        entityId: String(ctx.adminId),
        previousValues: null,
        newValues: {
          email: ctx.email,
          provider,
          method,
        },
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Admin login audit error:', error);
      res.status(500).json({ error: 'تعذر تسجيل عملية الدخول.' });
    }
  });

  app.post(
    '/api/admin/auth/log-security-event',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.adminContext!;
        const eventType = String(req.body?.eventType || '').trim();
        const targetAdminId = req.body?.targetAdminId ? Number(req.body.targetAdminId) : ctx.adminId;
        const targetEmail = String(req.body?.targetEmail || ctx.email)
          .trim()
          .toLowerCase();

        const allowedEvents = new Set([
          'super_admin_password_updated',
          'admin_password_reset_sent',
          'admin_password_provisioned',
        ]);

        if (!allowedEvents.has(eventType)) {
          res.status(400).json({ error: 'نوع حدث الأمان غير صالح.' });
          return;
        }

        if (!ctx.isSuperAdmin) {
          res.status(403).json({ error: 'هذا الإجراء متاح للرئيس الأعلى فقط.' });
          return;
        }

        await db.insert(auditLogs).values({
          actorProfileId: ctx.profileId,
          actorName: ctx.fullName,
          actionType: eventType,
          entityType: 'administrator',
          entityId: String(Number.isInteger(targetAdminId) && targetAdminId > 0 ? targetAdminId : ctx.adminId),
          previousValues: null,
          newValues: {
            email: targetEmail,
            via: 'firebase_auth',
          },
        });

        res.json({ ok: true });
      } catch (error) {
        console.error('Security audit event error:', error);
        res.status(500).json({ error: 'تعذر توثيق حدث الأمان.' });
      }
    }
  );

  app.post('/api/auth/admin-password-reset-audit', async (req, res) => {
    try {
      const email = String(req.body?.email || '')
        .trim()
        .toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.json({ ok: true });
        return;
      }

      const now = Date.now();
      const lastLogged = resetAuditCooldowns.get(email) || 0;
      if (now - lastLogged < 60_000) {
        res.json({ ok: true });
        return;
      }
      resetAuditCooldowns.set(email, now);
      if (resetAuditCooldowns.size > 500) {
        resetAuditCooldowns.clear();
      }

      const [admin] = await db
        .select()
        .from(administrators)
        .where(sql`lower(trim(${administrators.email})) = ${email}`);

      if (admin && admin.isActive) {
        await db.insert(auditLogs).values({
          actorProfileId: admin.profileId,
          actorName: admin.fullName,
          actionType: 'admin_password_reset_requested',
          entityType: 'administrator',
          entityId: String(admin.id),
          previousValues: null,
          newValues: { email: admin.email },
        });
      }

      res.json({ ok: true });
    } catch (error) {
      console.error('Password reset audit error:', error);
      res.json({ ok: true });
    }
  });

  // =========================================================
  // President Secret Code Auth & Security Settings
  // =========================================================
  app.post('/api/auth/president/login', async (req, res) => {
    try {
      const code = String(req.body?.code || '').trim();
      if (!code) {
        res.status(400).json({ error: 'يُرجى إدخال الكود السري للرئيس.' });
        return;
      }

      const ip = getClientIp(req);
      const limitKey = `pres_login:${ip}`;
      const rate = checkPresidentLoginRateLimit(limitKey);
      if (!rate.allowed) {
        res.status(429).json({
          error: `تم تسجيل محاولات دخول متكررة خاطئة. يُرجى الانتظار ${rate.retryAfterSeconds} ثانية ثم المحاولة مجدداً.`,
        });
        return;
      }

      const { superAdmin, credential } = await ensurePresidentCredentialSeeded();
      if (!superAdmin.isActive) {
        res.status(403).json({ error: 'حساب الرئيس الأعلى معطّل حالياً.' });
        return;
      }

      const isMatch = verifySecretCodeHash(code, credential.codeHash);
      if (!isMatch) {
        res.status(401).json({ error: 'الكود السري غير صحيح. يُرجى التحقق والمحاولة مجدداً.' });
        return;
      }

      resetPresidentLoginRateLimit(limitKey);

      const grantedRows = await db
        .select({ code: permissions.code })
        .from(adminPermissions)
        .innerJoin(permissions, eq(adminPermissions.permissionId, permissions.id))
        .where(eq(adminPermissions.adminId, superAdmin.id));

      await db.transaction(async (tx) => {
        await tx
          .update(administrators)
          .set({ lastLoginAt: new Date(), updatedAt: new Date() })
          .where(eq(administrators.id, superAdmin.id));

        await tx.insert(auditLogs).values({
          actorProfileId: superAdmin.profileId,
          actorName: superAdmin.fullName,
          actionType: 'admin_logged_in',
          entityType: 'administrator',
          entityId: String(superAdmin.id),
          previousValues: null,
          newValues: {
            email: superAdmin.email,
            provider: 'secret_code',
            method: 'secret_code',
          },
        });
      });

      const token = signPresidentSessionToken(
        superAdmin.id,
        superAdmin.profileId,
        credential.tokenVersion
      );

      res.json({
        message: 'تم تسجيل دخول الرئيس الأعلى بنجاح.',
        token,
        admin: {
          adminId: superAdmin.id,
          profileId: superAdmin.profileId,
          email: superAdmin.email,
          fullName: superAdmin.fullName,
          titleAr: superAdmin.titleAr,
          isSuperAdmin: true,
          permissions: grantedRows.map((r) => r.code),
          signInProvider: 'secret_code',
        },
      });
    } catch (error) {
      console.error('President secret code login error:', error);
      res.status(500).json({ error: 'تعذر إتمام تسجيل الدخول حالياً. يُرجى المحاولة لاحقاً.' });
    }
  });

  app.patch(
    '/api/admin/security/secret-code',
    requireAdminAuth,
    requireSuperAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const currentCode = String(req.body?.currentCode || '').trim();
        const newCode = String(req.body?.newCode || '').trim();
        const confirmCode = String(req.body?.confirmCode || '').trim();

        if (!currentCode || !newCode || !confirmCode) {
          res.status(400).json({ error: 'يُرجى تعبئة الكود الحالي والكود الجديد وتأكيده.' });
          return;
        }
        if (newCode.length < 4 || newCode.length > 128) {
          res.status(400).json({ error: 'يجب أن يتكون الكود الجديد من 4 إلى 128 حرفاً أو رقماً.' });
          return;
        }
        if (newCode !== confirmCode) {
          res.status(400).json({ error: 'الكود الجديد وتأكيد الكود غير متطابقين.' });
          return;
        }
        if (newCode === currentCode) {
          res.status(400).json({ error: 'يجب أن يختلف الكود الجديد عن الكود الحالي.' });
          return;
        }

        const { superAdmin, credential } = await ensurePresidentCredentialSeeded();
        if (!verifySecretCodeHash(currentCode, credential.codeHash)) {
          res.status(400).json({ error: 'الكود السري الحالي غير صحيح.' });
          return;
        }

        const nextHash = hashSecretCode(newCode);
        const nextVersion = credential.tokenVersion + 1;

        await db.transaction(async (tx) => {
          await tx
            .update(presidentAccessCredentials)
            .set({
              codeHash: nextHash,
              tokenVersion: nextVersion,
              updatedByAdminId: req.adminContext!.adminId,
              updatedAt: new Date(),
            })
            .where(eq(presidentAccessCredentials.id, credential.id));

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'president_secret_code_changed',
            entityType: 'administrator',
            entityId: String(superAdmin.id),
            previousValues: { tokenVersion: credential.tokenVersion },
            newValues: { tokenVersion: nextVersion },
          });
        });

        const freshToken =
          req.adminContext!.signInProvider === 'secret_code'
            ? signPresidentSessionToken(superAdmin.id, superAdmin.profileId, nextVersion)
            : undefined;

        res.json({
          message: 'تم تغيير الكود السري للرئيس بنجاح. أصبح الكود الجديد صالحاً فوراً وتم إبطال الكود القديم.',
          ...(freshToken ? { token: freshToken } : {}),
        });
      } catch (error) {
        console.error('Update president secret code error:', error);
        res.status(500).json({ error: 'تعذر تحديث الكود السري للرئيس.' });
      }
    }
  );

  app.get('/api/admin/dashboard-stats', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const todayStr = new Date().toISOString().slice(0, 10);

      const [totalStudentsRow] = await db.select({ value: count() }).from(students);
      const [activeStudentsRow] = await db
        .select({ value: count() })
        .from(students)
        .where(eq(students.isActive, true));
      const [adminsRow] = await db
        .select({ value: count() })
        .from(administrators)
        .where(eq(administrators.isActive, true));
      const [todayDutiesRow] = await db
        .select({ value: count() })
        .from(duties)
        .where(eq(duties.dutyDate, todayStr));
      const [todaySelfDutiesRow] = await db
        .select({ value: count() })
        .from(studentDuties)
        .where(and(eq(studentDuties.date, todayStr), eq(studentDuties.status, 'confirmed')));
      const [upcomingDutiesRow] = await db
        .select({ value: count() })
        .from(duties)
        .where(eq(duties.status, 'scheduled'));
      const [confirmedRow] = await db
        .select({ value: count() })
        .from(dutyConfirmations)
        .where(eq(dutyConfirmations.status, 'confirmed'));
      const [confirmedSelfRow] = await db
        .select({ value: count() })
        .from(studentDuties)
        .where(eq(studentDuties.status, 'confirmed'));
      const [unconfirmedRow] = await db
        .select({ value: count() })
        .from(dutyConfirmations)
        .where(eq(dutyConfirmations.status, 'pending'));
      const [presentRow] = await db
        .select({ value: count() })
        .from(attendance)
        .where(eq(attendance.status, 'present'));
      const [absentRow] = await db
        .select({ value: count() })
        .from(attendance)
        .where(eq(attendance.status, 'absent'));
      const [lateRow] = await db
        .select({ value: count() })
        .from(attendance)
        .where(eq(attendance.status, 'late'));
      const [excusesRow] = await db.select({ value: count() }).from(excuses);
      const [swapsRow] = await db.select({ value: count() }).from(dutySwapRequests);

      const recentLogs = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(8);

      const upcomingDuties = await db
        .select()
        .from(duties)
        .where(eq(duties.status, 'scheduled'))
        .orderBy(duties.dutyDate, duties.startTime)
        .limit(6);

      const recentNotifications = await db
        .select()
        .from(notifications)
        .where(eq(notifications.recipientProfileId, req.adminContext!.profileId))
        .orderBy(desc(notifications.createdAt))
        .limit(8);

      res.json({
        stats: {
          totalStudents: Number(totalStudentsRow?.value || 0),
          activeStudents: Number(activeStudentsRow?.value || 0),
          admins: Number(adminsRow?.value || 0),
          todayDuties: Number(todayDutiesRow?.value || 0) + Number(todaySelfDutiesRow?.value || 0),
          upcomingDuties: Number(upcomingDutiesRow?.value || 0),
          confirmedDuties: Number(confirmedRow?.value || 0) + Number(confirmedSelfRow?.value || 0),
          selfDutiesCount: Number(confirmedSelfRow?.value || 0),
          unconfirmedDuties: Number(unconfirmedRow?.value || 0),
          presentCount: Number(presentRow?.value || 0),
          absentCount: Number(absentRow?.value || 0),
          lateCount: Number(lateRow?.value || 0),
          excusesCount: Number(excusesRow?.value || 0),
          swapsCount: Number(swapsRow?.value || 0),
        },
        recentLogs: recentLogs.map((row) => ({
          ...row,
          actionLabelAr: AUDIT_ACTION_AR[row.actionType] || row.actionType,
        })),
        upcomingDuties,
        recentNotifications,
      });
    } catch (error) {
      console.error('Failed to fetch dashboard stats:', error);
      res.status(500).json({ error: 'تعذر تحميل إحصائيات لوحة التحكم.' });
    }
  });

  // =========================================================
  // Super Admin: Administrators & Granular Permissions
  // =========================================================
  app.get('/api/admin/permissions-catalog', requireAdminAuth, async (_req, res) => {
    try {
      const list = await db.select().from(permissions).orderBy(permissions.id);
      res.json({ permissions: list });
    } catch (error) {
      console.error('Failed to load permissions catalog:', error);
      res.status(500).json({ error: 'تعذر تحميل قائمة الصلاحيات.' });
    }
  });

  app.get(
    '/api/admin/administrators',
    requireAdminAuth,
    requireSuperAdmin,
    async (_req, res) => {
      try {
        const adminRows = await db
          .select()
          .from(administrators)
          .orderBy(desc(administrators.isSuperAdmin), administrators.createdAt);

        const permLinks = await db
          .select({
            adminId: adminPermissions.adminId,
            code: permissions.code,
          })
          .from(adminPermissions)
          .innerJoin(permissions, eq(adminPermissions.permissionId, permissions.id));

        const permsByAdmin = new Map<number, string[]>();
        for (const row of permLinks) {
          const list = permsByAdmin.get(row.adminId) || [];
          list.push(row.code);
          permsByAdmin.set(row.adminId, list);
        }

        res.json({
          administrators: adminRows.map((a) => ({
            id: a.id,
            email: a.email,
            fullName: a.fullName,
            titleAr: a.titleAr,
            isSuperAdmin: a.isSuperAdmin,
            isActive: a.isActive,
            lastLoginAt: a.lastLoginAt,
            createdAt: a.createdAt,
            permissions: permsByAdmin.get(a.id) || [],
          })),
        });
      } catch (error) {
        console.error('Failed to list administrators:', error);
        res.status(500).json({ error: 'تعذر تحميل قائمة المسؤولين.' });
      }
    }
  );

  app.post(
    '/api/admin/administrators',
    requireAdminAuth,
    requireSuperAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const email = String(req.body?.email || '')
          .trim()
          .toLowerCase();
        const fullName = String(req.body?.fullName || '').trim();
        const titleAr = String(req.body?.titleAr || 'مسؤول إداري').trim();
        const permissionCodes: string[] = Array.isArray(req.body?.permissions)
          ? req.body.permissions.map((p: unknown) => String(p))
          : [];

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res.status(400).json({ error: 'صيغة البريد الإلكتروني غير صحيحة.' });
          return;
        }
        if (fullName.length < 3) {
          res.status(400).json({ error: 'يرجى كتابة الاسم الكامل للمسؤول.' });
          return;
        }

        const [existing] = await db
          .select({ id: administrators.id })
          .from(administrators)
          .where(sql`lower(trim(${administrators.email})) = ${email}`);

        if (existing) {
          res.status(409).json({ error: 'يوجد مسؤول مسجل بهذا البريد الإلكتروني مسبقاً.' });
          return;
        }

        const [adminRole] = await db.select().from(roles).where(eq(roles.code, 'admin'));
        const validPerms =
          permissionCodes.length > 0
            ? await db
                .select()
                .from(permissions)
                .where(inArray(permissions.code, permissionCodes))
            : [];

        const created = await db.transaction(async (tx) => {
          const [profile] = await tx
            .insert(profiles)
            .values({
              userType: 'admin',
              fullName,
              email,
              isActive: true,
            })
            .returning();

          const [newAdmin] = await tx
            .insert(administrators)
            .values({
              profileId: profile.id,
              roleId: adminRole.id,
              email,
              fullName,
              titleAr,
              isSuperAdmin: false, // Never allow creating another super admin via API
              isActive: true,
              createdByAdminId: req.adminContext!.adminId,
            })
            .returning();

          if (validPerms.length > 0) {
            await tx.insert(adminPermissions).values(
              validPerms.map((perm) => ({
                adminId: newAdmin.id,
                permissionId: perm.id,
                grantedByAdminId: req.adminContext!.adminId,
              }))
            );
          }

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'admin_created',
            entityType: 'administrator',
            entityId: String(newAdmin.id),
            previousValues: null,
            newValues: {
              email,
              fullName,
              titleAr,
              permissions: validPerms.map((p) => p.code),
            },
          });

          return newAdmin;
        });

        res.status(201).json({
          message: 'تمت إضافة المسؤول وتحديد صلاحياته بنجاح.',
          administrator: {
            ...created,
            permissions: validPerms.map((p) => p.code),
          },
        });
      } catch (error) {
        console.error('Create administrator error:', error);
        res.status(500).json({ error: 'تعذر إضافة المسؤول حالياً.' });
      }
    }
  );

  app.patch(
    '/api/admin/administrators/:id',
    requireAdminAuth,
    requireSuperAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          res.status(400).json({ error: 'معرف المسؤول غير صالح.' });
          return;
        }

        const [target] = await db
          .select()
          .from(administrators)
          .where(eq(administrators.id, targetId));

        if (!target) {
          res.status(404).json({ error: 'تعذر العثور على المسؤول.' });
          return;
        }

        if (target.isSuperAdmin && req.body?.isActive === false) {
          res.status(400).json({ error: 'لا يمكن تعطيل حساب الرئيس الأعلى.' });
          return;
        }

        const rawNextEmail =
          typeof req.body?.email === 'string' && req.body.email.trim()
            ? req.body.email.trim().toLowerCase()
            : target.email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawNextEmail)) {
          res.status(400).json({ error: 'صيغة البريد الإلكتروني غير صحيحة.' });
          return;
        }

        const emailChanged = rawNextEmail !== target.email.trim().toLowerCase();
        if (emailChanged && target.isSuperAdmin) {
          res.status(400).json({
            error: 'لتغيير بريد الرئيس الأعلى، يُرجى استخدام نموذج إعدادات بريد الرئيس الأعلى المخصص.',
          });
          return;
        }

        if (emailChanged) {
          const [conflict] = await db
            .select({ id: administrators.id })
            .from(administrators)
            .where(sql`lower(trim(${administrators.email})) = ${rawNextEmail}`);

          if (conflict && conflict.id !== target.id) {
            res.status(409).json({ error: 'يوجد مسؤول آخر مسجل بهذا البريد الإلكتروني.' });
            return;
          }
        }

        const nextIsActive =
          typeof req.body?.isActive === 'boolean' ? req.body.isActive : target.isActive;
        const nextTitle =
          typeof req.body?.titleAr === 'string' && req.body.titleAr.trim()
            ? req.body.titleAr.trim()
            : target.titleAr;
        const nextPermCodes: string[] | null = Array.isArray(req.body?.permissions)
          ? req.body.permissions.map((p: unknown) => String(p))
          : null;

        const prevPermRows = await db
          .select({ code: permissions.code })
          .from(adminPermissions)
          .innerJoin(permissions, eq(adminPermissions.permissionId, permissions.id))
          .where(eq(adminPermissions.adminId, target.id));

        await db.transaction(async (tx) => {
          await tx
            .update(administrators)
            .set({
              email: rawNextEmail,
              firebaseUid: emailChanged ? null : target.firebaseUid,
              isActive: nextIsActive,
              titleAr: nextTitle,
              updatedAt: new Date(),
            })
            .where(eq(administrators.id, target.id));

          await tx
            .update(profiles)
            .set({
              email: rawNextEmail,
              firebaseUid: emailChanged ? null : target.firebaseUid,
              isActive: nextIsActive,
              updatedAt: new Date(),
            })
            .where(eq(profiles.id, target.profileId));

          if (nextPermCodes !== null && !target.isSuperAdmin) {
            await tx.delete(adminPermissions).where(eq(adminPermissions.adminId, target.id));
            if (nextPermCodes.length > 0) {
              const validPerms = await tx
                .select()
                .from(permissions)
                .where(inArray(permissions.code, nextPermCodes));
              if (validPerms.length > 0) {
                await tx.insert(adminPermissions).values(
                  validPerms.map((perm) => ({
                    adminId: target.id,
                    permissionId: perm.id,
                    grantedByAdminId: req.adminContext!.adminId,
                  }))
                );
              }
            }
          }

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: emailChanged ? 'admin_email_updated' : 'admin_updated',
            entityType: 'administrator',
            entityId: String(target.id),
            previousValues: {
              email: target.email,
              isActive: target.isActive,
              titleAr: target.titleAr,
              permissions: prevPermRows.map((r) => r.code),
            },
            newValues: {
              email: rawNextEmail,
              isActive: nextIsActive,
              titleAr: nextTitle,
              permissions: nextPermCodes ?? prevPermRows.map((r) => r.code),
            },
          });
        });

        res.json({ message: 'تم تحديث بيانات وصلاحيات المسؤول بنجاح.' });
      } catch (error) {
        console.error('Update administrator error:', error);
        res.status(500).json({ error: 'تعذر تحديث المسؤول.' });
      }
    }
  );

  app.patch(
    '/api/admin/super-admin/email',
    requireAdminAuth,
    requireSuperAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const newEmail = String(req.body?.newEmail || '')
          .trim()
          .toLowerCase();
        const confirmedVerification = Boolean(req.body?.confirmedVerification);

        if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
          res.status(400).json({ error: 'صيغة البريد الإلكتروني الجديد غير صحيحة.' });
          return;
        }
        if (!confirmedVerification) {
          res.status(400).json({
            error: 'يجب تأكيد التحقق من ملكية البريد الإلكتروني الجديد قبل التغيير.',
          });
          return;
        }

        const [conflict] = await db
          .select({ id: administrators.id })
          .from(administrators)
          .where(eq(administrators.email, newEmail));

        if (conflict && conflict.id !== req.adminContext!.adminId) {
          res.status(409).json({ error: 'البريد الإلكتروني مستخدم لحساب إداري آخر.' });
          return;
        }

        const prevEmail = req.adminContext!.email;
        await db.transaction(async (tx) => {
          await tx
            .update(administrators)
            .set({ email: newEmail, firebaseUid: null, updatedAt: new Date() })
            .where(eq(administrators.id, req.adminContext!.adminId));

          await tx
            .update(profiles)
            .set({ email: newEmail, firebaseUid: null, updatedAt: new Date() })
            .where(eq(profiles.id, req.adminContext!.profileId));

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'super_admin_email_changed',
            entityType: 'administrator',
            entityId: String(req.adminContext!.adminId),
            previousValues: { email: prevEmail },
            newValues: { email: newEmail },
          });
        });

        res.json({
          message: 'تم تحديث البريد الإلكتروني للرئيس الأعلى بنجاح. يُرجى تسجيل الدخول بالبريد الجديد في الجلسة القادمة.',
        });
      } catch (error) {
        console.error('Update super admin email error:', error);
        res.status(500).json({ error: 'تعذر تحديث البريد الإلكتروني.' });
      }
    }
  );

  // =========================================================
  // Admin: Student Accounts Management
  // =========================================================
  app.get(
    '/api/admin/students',
    requireAdminAuth,
    requirePermission('manage_students'),
    async (req, res) => {
      try {
        const search = String(req.query.q || '').trim();
        const faculty = String(req.query.faculty || '').trim();
        const major = String(req.query.major || '').trim();
        const academicLevel = String(req.query.level || '').trim();

        const conditions = [];
        if (search) {
          conditions.push(
            or(
              ilike(students.fullName, `%${search}%`),
              ilike(students.universityId, `%${search}%`),
              ilike(students.phone, `%${search}%`)
            )
          );
        }
        if (faculty) conditions.push(ilike(students.faculty, `%${faculty}%`));
        if (major) conditions.push(ilike(students.major, `%${major}%`));
        if (academicLevel) conditions.push(ilike(students.academicLevel, `%${academicLevel}%`));

        const rows =
          conditions.length > 0
            ? await db
                .select()
                .from(students)
                .where(and(...conditions))
                .orderBy(desc(students.registeredAt))
            : await db.select().from(students).orderBy(desc(students.registeredAt));

        res.json({ students: rows });
      } catch (error) {
        console.error('List students error:', error);
        res.status(500).json({ error: 'تعذر تحميل قائمة الطلبة.' });
      }
    }
  );

  app.post(
    '/api/admin/students',
    requireAdminAuth,
    requirePermission('edit_students'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const fullName = String(req.body?.fullName || '').trim();
        const normalizedPhone = normalizeMauritanianPhoneServer(String(req.body?.phone || ''));
        const universityId = String(req.body?.universityId || '').trim();
        const faculty = String(req.body?.faculty || '').trim() || FIXED_STUDENT_FACULTY;
        const major = String(req.body?.major || '').trim();
        const academicLevel = String(req.body?.academicLevel || '').trim();

        if (fullName.length < 4 || !normalizedPhone || universityId.length < 3 || !faculty || !major || !academicLevel) {
          res.status(400).json({ error: 'جميع بيانات الطالب مطلوبة وبصيغة صحيحة.' });
          return;
        }

        const [dupPhone] = await db
          .select({ id: students.id })
          .from(students)
          .where(eq(students.phone, normalizedPhone));
        if (dupPhone) {
          res.status(409).json({ error: 'رقم الهاتف مسجل لطالب آخر.' });
          return;
        }

        const [dupUni] = await db
          .select({ id: students.id })
          .from(students)
          .where(eq(students.universityId, universityId));
        if (dupUni) {
          res.status(409).json({ error: 'الرقم الجامعي مسجل لطالب آخر.' });
          return;
        }

        const created = await db.transaction(async (tx) => {
          const [profile] = await tx
            .insert(profiles)
            .values({
              userType: 'student',
              fullName,
              phone: normalizedPhone,
              isActive: true,
            })
            .returning();

          const [student] = await tx
            .insert(students)
            .values({
              profileId: profile.id,
              fullName,
              phone: normalizedPhone,
              universityId,
              faculty,
              major,
              academicLevel,
              isActive: true,
            })
            .returning();

          await tx.insert(studentCards).values({
            studentId: student.id,
            verificationToken: crypto.randomBytes(24).toString('hex'),
            isRevoked: false,
          });

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'student_added_by_admin',
            entityType: 'student',
            entityId: String(student.id),
            previousValues: null,
            newValues: { fullName, universityId, faculty, major, academicLevel },
          });

          return student;
        });

        res.status(201).json({ message: 'تمت إضافة الطالب بنجاح.', student: created });
      } catch (error) {
        console.error('Admin add student error:', error);
        res.status(500).json({ error: 'تعذر إضافة الطالب.' });
      }
    }
  );

  app.patch(
    '/api/admin/students/:id',
    requireAdminAuth,
    requirePermission('edit_students'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const studentId = Number(req.params.id);
        if (!Number.isInteger(studentId) || studentId <= 0) {
          res.status(400).json({ error: 'معرف الطالب غير صالح.' });
          return;
        }

        const [existing] = await db.select().from(students).where(eq(students.id, studentId));
        if (!existing) {
          res.status(404).json({ error: 'الطالب غير موجود.' });
          return;
        }

        const nextFullName =
          typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 4
            ? req.body.fullName.trim()
            : existing.fullName;

        let nextPhone = existing.phone;
        if (typeof req.body?.phone === 'string' && req.body.phone.trim()) {
          const normalized = normalizeMauritanianPhoneServer(req.body.phone);
          if (!normalized) {
            res.status(400).json({ error: 'صيغة رقم الهاتف غير صالحة.' });
            return;
          }
          if (normalized !== existing.phone) {
            const [dup] = await db
              .select({ id: students.id })
              .from(students)
              .where(eq(students.phone, normalized));
            if (dup) {
              res.status(409).json({ error: 'رقم الهاتف مستخدم لطالب آخر.' });
              return;
            }
          }
          nextPhone = normalized;
        }

        const nextUniversityId =
          typeof req.body?.universityId === 'string' && req.body.universityId.trim()
            ? req.body.universityId.trim()
            : existing.universityId;

        if (nextUniversityId !== existing.universityId) {
          const [dupUni] = await db
            .select({ id: students.id })
            .from(students)
            .where(eq(students.universityId, nextUniversityId));
          if (dupUni) {
            res.status(409).json({ error: 'الرقم الجامعي مستخدم لطالب آخر.' });
            return;
          }
        }

        const nextFaculty =
          typeof req.body?.faculty === 'string' && req.body.faculty.trim()
            ? req.body.faculty.trim()
            : existing.faculty;
        const nextMajor =
          typeof req.body?.major === 'string' && req.body.major.trim()
            ? req.body.major.trim()
            : existing.major;
        const nextLevel =
          typeof req.body?.academicLevel === 'string' && req.body.academicLevel.trim()
            ? req.body.academicLevel.trim()
            : existing.academicLevel;
        const nextActive =
          typeof req.body?.isActive === 'boolean' ? req.body.isActive : existing.isActive;

        const updated = await db.transaction(async (tx) => {
          const [row] = await tx
            .update(students)
            .set({
              fullName: nextFullName,
              phone: nextPhone,
              universityId: nextUniversityId,
              faculty: nextFaculty,
              major: nextMajor,
              academicLevel: nextLevel,
              isActive: nextActive,
              updatedAt: new Date(),
            })
            .where(eq(students.id, studentId))
            .returning();

          await tx
            .update(profiles)
            .set({
              fullName: nextFullName,
              phone: nextPhone,
              isActive: nextActive,
              updatedAt: new Date(),
            })
            .where(eq(profiles.id, existing.profileId));

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType:
              nextActive !== existing.isActive
                ? nextActive
                  ? 'student_reactivated'
                  : 'student_disabled'
                : 'student_updated',
            entityType: 'student',
            entityId: String(studentId),
            previousValues: {
              fullName: existing.fullName,
              phone: existing.phone,
              universityId: existing.universityId,
              faculty: existing.faculty,
              major: existing.major,
              academicLevel: existing.academicLevel,
              isActive: existing.isActive,
            },
            newValues: {
              fullName: nextFullName,
              phone: nextPhone,
              universityId: nextUniversityId,
              faculty: nextFaculty,
              major: nextMajor,
              academicLevel: nextLevel,
              isActive: nextActive,
            },
          });

          return row;
        });

        res.json({ message: 'تم تحديث بيانات الطالب بنجاح.', student: updated });
      } catch (error) {
        console.error('Update student error:', error);
        res.status(500).json({ error: 'تعذر تحديث بيانات الطالب.' });
      }
    }
  );

  app.delete(
    '/api/admin/students/:id',
    requireAdminAuth,
    requirePermission('manage_students'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const studentId = Number(req.params.id);
        if (!Number.isInteger(studentId) || studentId <= 0) {
          res.status(400).json({ error: 'معرف الطالب غير صالح.' });
          return;
        }

        const [existing] = await db.select().from(students).where(eq(students.id, studentId));
        if (!existing) {
          res.status(404).json({ error: 'الطالب غير موجود.' });
          return;
        }

        await db.transaction(async (tx) => {
          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'student_deleted',
            entityType: 'student',
            entityId: String(studentId),
            previousValues: {
              fullName: existing.fullName,
              universityId: existing.universityId,
              phone: existing.phone,
            },
            newValues: null,
          });

          await tx.delete(profiles).where(eq(profiles.id, existing.profileId));
        });

        res.json({ message: 'تم حذف حساب الطالب وسجله بنجاح.' });
      } catch (error) {
        console.error('Delete student error:', error);
        res.status(500).json({ error: 'تعذر حذف حساب الطالب.' });
      }
    }
  );

  // =========================================================
  // Student: Duty Details & Confirmation (Own Assigned Duties Only)
  // =========================================================
  app.get(
    '/api/student/duties/:id',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const dutyId = Number(req.params.id);
        if (!Number.isInteger(dutyId) || dutyId <= 0) {
          res.status(400).json({ error: 'معرف المداومة غير صالح.' });
          return;
        }

        const ctx = req.studentContext!;
        const [assignment] = await db
          .select({
            dutyId: duties.id,
            title: duties.title,
            dutyDate: duties.dutyDate,
            weekdayAr: duties.weekdayAr,
            startTime: duties.startTime,
            endTime: duties.endTime,
            notes: duties.notes,
            status: duties.status,
            confirmationStatus: dutyConfirmations.status,
            confirmedAt: dutyConfirmations.confirmedAt,
            attendanceStatus: attendance.status,
          })
          .from(dutyAssignments)
          .innerJoin(duties, eq(dutyAssignments.dutyId, duties.id))
          .leftJoin(
            dutyConfirmations,
            and(
              eq(dutyConfirmations.dutyId, duties.id),
              eq(dutyConfirmations.studentId, ctx.studentId)
            )
          )
          .leftJoin(
            attendance,
            and(eq(attendance.dutyId, duties.id), eq(attendance.studentId, ctx.studentId))
          )
          .where(
            and(eq(dutyAssignments.dutyId, dutyId), eq(dutyAssignments.studentId, ctx.studentId))
          );

        if (!assignment) {
          res.status(403).json({ error: 'ليس لديك صلاحية لعرض هذه المداومة.' });
          return;
        }

        res.json({ duty: assignment });
      } catch (error) {
        console.error('Fetch student duty details error:', error);
        res.status(500).json({ error: 'تعذر تحميل تفاصيل المداومة.' });
      }
    }
  );

  app.post(
    '/api/student/duties/:id/confirm',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const dutyId = Number(req.params.id);
        if (!Number.isInteger(dutyId) || dutyId <= 0) {
          res.status(400).json({ error: 'معرف المداومة غير صالح.' });
          return;
        }

        const ctx = req.studentContext!;
        const [assignment] = await db
          .select({
            assignmentId: dutyAssignments.id,
            dutyTitle: duties.title,
            dutyDate: duties.dutyDate,
            dutyStatus: duties.status,
          })
          .from(dutyAssignments)
          .innerJoin(duties, eq(dutyAssignments.dutyId, duties.id))
          .where(
            and(eq(dutyAssignments.dutyId, dutyId), eq(dutyAssignments.studentId, ctx.studentId))
          );

        if (!assignment) {
          res.status(403).json({ error: 'أنت غير مكلف بهذه المداومة.' });
          return;
        }

        if (assignment.dutyStatus === 'cancelled') {
          res.status(400).json({ error: 'لا يمكن تأكيد مداومة ملغاة.' });
          return;
        }

        const confirmedAt = new Date();
        await db.transaction(async (tx) => {
          await tx
            .insert(dutyConfirmations)
            .values({
              dutyId,
              studentId: ctx.studentId,
              status: 'confirmed',
              confirmedAt,
              updatedAt: confirmedAt,
            })
            .onConflictDoUpdate({
              target: [dutyConfirmations.dutyId, dutyConfirmations.studentId],
              set: {
                status: 'confirmed',
                confirmedAt,
                updatedAt: confirmedAt,
              },
            });

          await tx.insert(auditLogs).values({
            actorProfileId: ctx.profileId,
            actorName: ctx.fullName,
            actionType: 'duty_confirmed_by_student',
            entityType: 'duty_confirmation',
            entityId: `${dutyId}:${ctx.studentId}`,
            previousValues: null,
            newValues: { status: 'confirmed', confirmedAt: confirmedAt.toISOString() },
          });
        });

        await notifyActiveAdmins({
          type: 'duty_confirmed',
          title: 'تأكيد مداومة جديد',
          body: `أكد الطالب ${ctx.fullName} التزامه بمداومة «${assignment.dutyTitle}» بتاريخ ${assignment.dutyDate}.`,
          relatedEntityType: 'duty',
          relatedEntityId: dutyId,
        });

        res.json({
          message: 'تم تأكيد المداومة بنجاح وحفظ وقت التأكيد. (تأكيد المداومة لا يعني تسجيل الحضور الفعلي).',
          confirmedAt: confirmedAt.toISOString(),
          status: 'confirmed',
        });
      } catch (error) {
        console.error('Student confirm duty error:', error);
        res.status(500).json({ error: 'تعذر حفظ تأكيد المداومة.' });
      }
    }
  );

  // =========================================================
  // Admin: Duties Management, Conflict Prevention & Calendar
  // =========================================================
  app.get('/api/admin/students/active-options', requireAdminAuth, async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: students.id,
          fullName: students.fullName,
          universityId: students.universityId,
          faculty: students.faculty,
          major: students.major,
        })
        .from(students)
        .where(eq(students.isActive, true))
        .orderBy(students.fullName);

      res.json({ students: rows });
    } catch (error) {
      console.error('Active student options error:', error);
      res.status(500).json({ error: 'تعذر تحميل قائمة الطلبة النشطين.' });
    }
  });

  app.get('/api/admin/duties', requireAdminAuth, async (req, res) => {
    try {
      const scope = String(req.query.scope || 'all'); // 'upcoming' | 'past' | 'cancelled' | 'all'
      const search = String(req.query.q || '').trim().toLowerCase();
      const todayStr = new Date().toISOString().slice(0, 10);

      const allDuties = await db
        .select()
        .from(duties)
        .orderBy(desc(duties.dutyDate), duties.startTime);

      const assignmentRows = await db
        .select({
          dutyId: dutyAssignments.dutyId,
          studentId: students.id,
          fullName: students.fullName,
          universityId: students.universityId,
          confirmationStatus: dutyConfirmations.status,
          confirmedAt: dutyConfirmations.confirmedAt,
          attendanceStatus: attendance.status,
        })
        .from(dutyAssignments)
        .innerJoin(students, eq(dutyAssignments.studentId, students.id))
        .leftJoin(
          dutyConfirmations,
          and(
            eq(dutyConfirmations.dutyId, dutyAssignments.dutyId),
            eq(dutyConfirmations.studentId, dutyAssignments.studentId)
          )
        )
        .leftJoin(
          attendance,
          and(
            eq(attendance.dutyId, dutyAssignments.dutyId),
            eq(attendance.studentId, dutyAssignments.studentId)
          )
        );

      const assignMap = new Map<number, typeof assignmentRows>();
      for (const row of assignmentRows) {
        const list = assignMap.get(row.dutyId) || [];
        list.push(row);
        assignMap.set(row.dutyId, list);
      }

      const enriched = allDuties
        .map((duty) => ({
          ...duty,
          assignments: assignMap.get(duty.id) || [],
        }))
        .filter((duty) => {
          if (scope === 'upcoming') {
            if (duty.status === 'cancelled' || duty.dutyDate < todayStr) return false;
          } else if (scope === 'past') {
            if (duty.status === 'cancelled' || duty.dutyDate >= todayStr) return false;
          } else if (scope === 'cancelled') {
            if (duty.status !== 'cancelled') return false;
          }
          if (search) {
            const titleMatch = duty.title.toLowerCase().includes(search);
            const studentMatch = duty.assignments.some(
              (a) =>
                a.fullName.toLowerCase().includes(search) ||
                a.universityId.toLowerCase().includes(search)
            );
            return titleMatch || studentMatch;
          }
          return true;
        });

      res.json({ duties: enriched });
    } catch (error) {
      console.error('List duties error:', error);
      res.status(500).json({ error: 'تعذر تحميل قائمة المداومات.' });
    }
  });

  app.get('/api/admin/duties/:id', requireAdminAuth, async (req, res) => {
    try {
      const dutyId = Number(req.params.id);
      if (!Number.isInteger(dutyId) || dutyId <= 0) {
        res.status(400).json({ error: 'معرف المداومة غير صالح.' });
        return;
      }

      const [duty] = await db.select().from(duties).where(eq(duties.id, dutyId));
      if (!duty) {
        res.status(404).json({ error: 'المداومة غير موجودة.' });
        return;
      }

      const assignments = await db
        .select({
          studentId: students.id,
          fullName: students.fullName,
          universityId: students.universityId,
          faculty: students.faculty,
          major: students.major,
          academicLevel: students.academicLevel,
          confirmationStatus: dutyConfirmations.status,
          confirmedAt: dutyConfirmations.confirmedAt,
          attendanceStatus: attendance.status,
        })
        .from(dutyAssignments)
        .innerJoin(students, eq(dutyAssignments.studentId, students.id))
        .leftJoin(
          dutyConfirmations,
          and(
            eq(dutyConfirmations.dutyId, dutyAssignments.dutyId),
            eq(dutyConfirmations.studentId, dutyAssignments.studentId)
          )
        )
        .leftJoin(
          attendance,
          and(
            eq(attendance.dutyId, dutyAssignments.dutyId),
            eq(attendance.studentId, dutyAssignments.studentId)
          )
        )
        .where(eq(dutyAssignments.dutyId, dutyId));

      res.json({ duty: { ...duty, assignments } });
    } catch (error) {
      console.error('Get duty details error:', error);
      res.status(500).json({ error: 'تعذر تحميل تفاصيل المداومة.' });
    }
  });

  app.post(
    '/api/admin/duties',
    requireAdminAuth,
    requirePermission('create_duties'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const title = String(req.body?.title || '').trim();
        const dutyDate = String(req.body?.dutyDate || '').trim();
        const startTime = String(req.body?.startTime || '').trim();
        const endTime = String(req.body?.endTime || '').trim();
        const notes = String(req.body?.notes || '').trim() || null;
        const studentIds: number[] = Array.isArray(req.body?.studentIds)
          ? Array.from(
              new Set(
                req.body.studentIds
                  .map((n: unknown) => Number(n))
                  .filter((n: number) => Number.isInteger(n) && n > 0)
              )
            )
          : [];

        if (title.length < 3) {
          res.status(400).json({ error: 'يرجى إدخال عنوان واضح للمداومة (3 أحرف على الأقل).' });
          return;
        }
        const weekdayAr = getArabicWeekdayFromDate(dutyDate);
        if (!weekdayAr) {
          res.status(400).json({ error: 'تاريخ المداومة غير صالح.' });
          return;
        }
        if (!isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime) || startTime >= endTime) {
          res.status(400).json({
            error: 'توقيت المداومة غير صالح: يجب أن يكون وقت النهاية بعد وقت البداية.',
          });
          return;
        }
        if (studentIds.length === 0) {
          res.status(400).json({ error: 'يرجى تعيين طالب واحد على الأقل للمداومة.' });
          return;
        }

        const activeStudents = await db
          .select({ id: students.id, profileId: students.profileId, isActive: students.isActive })
          .from(students)
          .where(inArray(students.id, studentIds));

        if (activeStudents.length !== studentIds.length || activeStudents.some((s) => !s.isActive)) {
          res.status(400).json({
            error: 'بعض الطلبة المحددين غير موجودين أو حساباتهم معطلة.',
          });
          return;
        }

        const conflicts = await findStudentDutyConflicts(studentIds, dutyDate, startTime, endTime);
        if (conflicts.length > 0) {
          res.status(409).json({
            code: 'DUTY_TIME_CONFLICT',
            error: `تعذر حفظ المداومة لوجود تعارض زمني مع مداومات أخرى للطلبة: ${conflicts
              .map(
                (c) =>
                  `${c.studentName} («${c.conflictingDutyTitle}» من ${c.startTime} إلى ${c.endTime})`
              )
              .join('، ')}.`,
            conflicts,
          });
          return;
        }

        const created = await db.transaction(async (tx) => {
          const [duty] = await tx
            .insert(duties)
            .values({
              title,
              dutyDate,
              weekdayAr,
              startTime,
              endTime,
              notes,
              status: 'scheduled',
              createdByAdminId: req.adminContext!.adminId,
            })
            .returning();

          await tx.insert(dutyAssignments).values(
            studentIds.map((studentId) => ({
              dutyId: duty.id,
              studentId,
              assignedByAdminId: req.adminContext!.adminId,
            }))
          );

          await tx.insert(dutyConfirmations).values(
            studentIds.map((studentId) => ({
              dutyId: duty.id,
              studentId,
              status: 'pending',
            }))
          );

          await tx.insert(notifications).values(
            activeStudents.map((s) => ({
              recipientProfileId: s.profileId,
              type: 'duty_assigned',
              title: 'تكليف بمداومة جديدة',
              body: `تم تكليفك بمداومة «${title}» يوم ${weekdayAr} (${dutyDate}) من ${startTime} إلى ${endTime}. يرجى الدخول لتأكيد المداومة.`,
              relatedEntityType: 'duty',
              relatedEntityId: duty.id,
              isRead: false,
            }))
          );

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'duty_created',
            entityType: 'duty',
            entityId: String(duty.id),
            previousValues: null,
            newValues: { title, dutyDate, weekdayAr, startTime, endTime, studentIds },
          });

          return duty;
        });

        await syncSchedulesForOfficialDuty(created.id).catch((err) => {
          console.error('Sync official duty schedules error:', err);
        });

        res.status(201).json({
          message: 'تم إنشاء المداومة وإسنادها للطلبة بنجاح.',
          duty: created,
        });
      } catch (error) {
        console.error('Create duty error:', error);
        res.status(500).json({ error: 'تعذر إنشاء المداومة.' });
      }
    }
  );

  app.patch(
    '/api/admin/duties/:id',
    requireAdminAuth,
    requirePermission('edit_duties'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const dutyId = Number(req.params.id);
        if (!Number.isInteger(dutyId) || dutyId <= 0) {
          res.status(400).json({ error: 'معرف المداومة غير صالح.' });
          return;
        }

        const [existing] = await db.select().from(duties).where(eq(duties.id, dutyId));
        if (!existing) {
          res.status(404).json({ error: 'المداومة غير موجودة.' });
          return;
        }

        const nextTitle =
          typeof req.body?.title === 'string' && req.body.title.trim().length >= 3
            ? req.body.title.trim()
            : existing.title;
        const nextDate =
          typeof req.body?.dutyDate === 'string' && req.body.dutyDate.trim()
            ? req.body.dutyDate.trim()
            : existing.dutyDate;
        const nextStart =
          typeof req.body?.startTime === 'string' && req.body.startTime.trim()
            ? req.body.startTime.trim()
            : existing.startTime;
        const nextEnd =
          typeof req.body?.endTime === 'string' && req.body.endTime.trim()
            ? req.body.endTime.trim()
            : existing.endTime;
        const nextNotes =
          req.body?.notes !== undefined
            ? String(req.body.notes || '').trim() || null
            : existing.notes;
        const nextStatus =
          typeof req.body?.status === 'string' &&
          ['scheduled', 'completed', 'cancelled'].includes(req.body.status)
            ? req.body.status
            : existing.status;

        const nextWeekday = getArabicWeekdayFromDate(nextDate);
        if (!nextWeekday) {
          res.status(400).json({ error: 'تاريخ المداومة غير صالح.' });
          return;
        }
        if (!isValidTimeHHMM(nextStart) || !isValidTimeHHMM(nextEnd) || nextStart >= nextEnd) {
          res.status(400).json({ error: 'وقت النهاية يجب أن يكون بعد وقت البداية.' });
          return;
        }

        const currentAssignments = await db
          .select({ studentId: dutyAssignments.studentId })
          .from(dutyAssignments)
          .where(eq(dutyAssignments.dutyId, dutyId));
        const currentStudentIds = currentAssignments.map((a) => a.studentId);

        const nextStudentIds: number[] = Array.isArray(req.body?.studentIds)
          ? Array.from(
              new Set(
                req.body.studentIds
                  .map((n: unknown) => Number(n))
                  .filter((n: number) => Number.isInteger(n) && n > 0)
              )
            )
          : currentStudentIds;

        if (nextStudentIds.length === 0) {
          res.status(400).json({ error: 'يجب إسناد طالب واحد على الأقل للمداومة.' });
          return;
        }

        const activeStudents = await db
          .select({ id: students.id, profileId: students.profileId, isActive: students.isActive })
          .from(students)
          .where(inArray(students.id, nextStudentIds));

        if (
          activeStudents.length !== nextStudentIds.length ||
          activeStudents.some((s) => !s.isActive)
        ) {
          res.status(400).json({ error: 'بعض الطلبة المحددين غير نشطين أو غير موجودين.' });
          return;
        }

        if (nextStatus !== 'cancelled') {
          const conflicts = await findStudentDutyConflicts(
            nextStudentIds,
            nextDate,
            nextStart,
            nextEnd,
            dutyId
          );
          if (conflicts.length > 0) {
            res.status(409).json({
              code: 'DUTY_TIME_CONFLICT',
              error: `تعذر تعديل المداومة لوجود تعارض زمني للطلبة: ${conflicts
                .map(
                  (c) =>
                    `${c.studentName} («${c.conflictingDutyTitle}» من ${c.startTime} إلى ${c.endTime})`
                )
                .join('، ')}.`,
              conflicts,
            });
            return;
          }
        }

        await db.transaction(async (tx) => {
          await tx
            .update(duties)
            .set({
              title: nextTitle,
              dutyDate: nextDate,
              weekdayAr: nextWeekday,
              startTime: nextStart,
              endTime: nextEnd,
              notes: nextNotes,
              status: nextStatus,
              updatedAt: new Date(),
            })
            .where(eq(duties.id, dutyId));

          const removedIds = currentStudentIds.filter((id) => !nextStudentIds.includes(id));
          const addedIds = nextStudentIds.filter((id) => !currentStudentIds.includes(id));

          if (removedIds.length > 0) {
            await tx
              .delete(dutyAssignments)
              .where(
                and(
                  eq(dutyAssignments.dutyId, dutyId),
                  inArray(dutyAssignments.studentId, removedIds)
                )
              );
            await tx
              .delete(dutyConfirmations)
              .where(
                and(
                  eq(dutyConfirmations.dutyId, dutyId),
                  inArray(dutyConfirmations.studentId, removedIds)
                )
              );
          }

          if (addedIds.length > 0) {
            await tx.insert(dutyAssignments).values(
              addedIds.map((studentId) => ({
                dutyId,
                studentId,
                assignedByAdminId: req.adminContext!.adminId,
              }))
            );
            await tx.insert(dutyConfirmations).values(
              addedIds.map((studentId) => ({
                dutyId,
                studentId,
                status: 'pending',
              }))
            );
          }

          await tx.insert(notifications).values(
            activeStudents.map((s) => ({
              recipientProfileId: s.profileId,
              type: 'duty_updated',
              title: 'تحديث بيانات المداومة',
              body: `تم تحديث مداومة «${nextTitle}» لتصبح يوم ${nextWeekday} (${nextDate}) من ${nextStart} إلى ${nextEnd}.`,
              relatedEntityType: 'duty',
              relatedEntityId: dutyId,
              isRead: false,
            }))
          );

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'duty_updated',
            entityType: 'duty',
            entityId: String(dutyId),
            previousValues: {
              title: existing.title,
              dutyDate: existing.dutyDate,
              startTime: existing.startTime,
              endTime: existing.endTime,
              status: existing.status,
              studentIds: currentStudentIds,
            },
            newValues: {
              title: nextTitle,
              dutyDate: nextDate,
              startTime: nextStart,
              endTime: nextEnd,
              status: nextStatus,
              studentIds: nextStudentIds,
            },
          });
        });

        await syncSchedulesForOfficialDuty(dutyId).catch((err) => {
          console.error('Sync updated official duty schedules error:', err);
        });

        res.json({ message: 'تم تحديث المداومة وإعادة الإسناد بنجاح.' });
      } catch (error) {
        console.error('Update duty error:', error);
        res.status(500).json({ error: 'تعذر تحديث المداومة.' });
      }
    }
  );

  app.patch(
    '/api/admin/duties/:id/cancel',
    requireAdminAuth,
    requirePermission('edit_duties'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const dutyId = Number(req.params.id);
        if (!Number.isInteger(dutyId) || dutyId <= 0) {
          res.status(400).json({ error: 'معرف المداومة غير صالح.' });
          return;
        }

        const [existing] = await db.select().from(duties).where(eq(duties.id, dutyId));
        if (!existing) {
          res.status(404).json({ error: 'المداومة غير موجودة.' });
          return;
        }

        const assignedProfiles = await db
          .select({ profileId: students.profileId })
          .from(dutyAssignments)
          .innerJoin(students, eq(dutyAssignments.studentId, students.id))
          .where(eq(dutyAssignments.dutyId, dutyId));

        await db.transaction(async (tx) => {
          await tx
            .update(duties)
            .set({ status: 'cancelled', updatedAt: new Date() })
            .where(eq(duties.id, dutyId));

          if (assignedProfiles.length > 0) {
            await tx.insert(notifications).values(
              assignedProfiles.map((p) => ({
                recipientProfileId: p.profileId,
                type: 'duty_cancelled',
                title: 'إلغاء مداومة',
                body: `تم إلغاء مداومة «${existing.title}» المقررة بتاريخ ${existing.dutyDate}.`,
                relatedEntityType: 'duty',
                relatedEntityId: dutyId,
                isRead: false,
              }))
            );
          }

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'duty_cancelled',
            entityType: 'duty',
            entityId: String(dutyId),
            previousValues: { status: existing.status },
            newValues: { status: 'cancelled' },
          });
        });

        await cancelSchedulesForDuty('official_duty', dutyId).catch((err) => {
          console.error('Cancel official duty schedules error:', err);
        });

        res.json({ message: 'تم إلغاء المداومة وإشعار الطلبة المكلفين.' });
      } catch (error) {
        console.error('Cancel duty error:', error);
        res.status(500).json({ error: 'تعذر إلغاء المداومة.' });
      }
    }
  );

  app.delete(
    '/api/admin/duties/:id',
    requireAdminAuth,
    requirePermission('edit_duties'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const dutyId = Number(req.params.id);
        if (!Number.isInteger(dutyId) || dutyId <= 0) {
          res.status(400).json({ error: 'معرف المداومة غير صالح.' });
          return;
        }

        const [existing] = await db.select().from(duties).where(eq(duties.id, dutyId));
        if (!existing) {
          res.status(404).json({ error: 'المداومة غير موجودة.' });
          return;
        }

        await db.transaction(async (tx) => {
          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'duty_deleted',
            entityType: 'duty',
            entityId: String(dutyId),
            previousValues: {
              title: existing.title,
              dutyDate: existing.dutyDate,
              startTime: existing.startTime,
              endTime: existing.endTime,
            },
            newValues: null,
          });

          await tx.delete(duties).where(eq(duties.id, dutyId));
        });

        await cancelSchedulesForDuty('official_duty', dutyId).catch((err) => {
          console.error('Delete official duty schedules error:', err);
        });

        res.json({ message: 'تم حذف المداومة بنجاح.' });
      } catch (error) {
        console.error('Delete duty error:', error);
        res.status(500).json({ error: 'تعذر حذف المداومة.' });
      }
    }
  );

  app.get('/api/admin/calendar', requireAdminAuth, async (req, res) => {
    try {
      const start = String(req.query.start || '').trim();
      const end = String(req.query.end || '').trim();

      const conditions = [];
      if (/^\d{4}-\d{2}-\d{2}$/.test(start)) conditions.push(gte(duties.dutyDate, start));
      if (/^\d{4}-\d{2}-\d{2}$/.test(end)) conditions.push(lte(duties.dutyDate, end));

      const rows = await db
        .select({
          dutyId: duties.id,
          title: duties.title,
          dutyDate: duties.dutyDate,
          weekdayAr: duties.weekdayAr,
          startTime: duties.startTime,
          endTime: duties.endTime,
          dutyStatus: duties.status,
          studentId: students.id,
          studentName: students.fullName,
          confirmationStatus: dutyConfirmations.status,
          attendanceStatus: attendance.status,
        })
        .from(duties)
        .leftJoin(dutyAssignments, eq(dutyAssignments.dutyId, duties.id))
        .leftJoin(students, eq(dutyAssignments.studentId, students.id))
        .leftJoin(
          dutyConfirmations,
          and(
            eq(dutyConfirmations.dutyId, duties.id),
            eq(dutyConfirmations.studentId, students.id)
          )
        )
        .leftJoin(
          attendance,
          and(eq(attendance.dutyId, duties.id), eq(attendance.studentId, students.id))
        )
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(duties.dutyDate, duties.startTime);

      const selfConds = [];
      if (/^\d{4}-\d{2}-\d{2}$/.test(start)) selfConds.push(gte(studentDuties.date, start));
      if (/^\d{4}-\d{2}-\d{2}$/.test(end)) selfConds.push(lte(studentDuties.date, end));

      const selfRows = await db
        .select({
          dutyId: studentDuties.id,
          dutyDate: studentDuties.date,
          weekdayAr: studentDuties.weekdayAr,
          startTime: studentDuties.startTime,
          endTime: studentDuties.endTime,
          dutyStatus: studentDuties.status,
          studentId: students.id,
          studentName: students.fullName,
        })
        .from(studentDuties)
        .innerJoin(students, eq(studentDuties.studentId, students.id))
        .where(selfConds.length > 0 ? and(...selfConds) : undefined)
        .orderBy(studentDuties.date, studentDuties.startTime);

      const mergedEvents = [
        ...rows,
        ...selfRows.map((s) => ({
          dutyId: s.dutyId,
          title: `مداومة ذاتية: ${s.studentName}`,
          dutyDate: s.dutyDate,
          weekdayAr: s.weekdayAr,
          startTime: s.startTime,
          endTime: s.endTime,
          dutyStatus: s.dutyStatus,
          studentId: s.studentId,
          studentName: s.studentName,
          confirmationStatus: s.dutyStatus === 'confirmed' ? 'confirmed' : 'cancelled',
          attendanceStatus: null,
        })),
      ];

      res.json({ events: mergedEvents });
    } catch (error) {
      console.error('Calendar query error:', error);
      res.status(500).json({ error: 'تعذر تحميل بيانات التقويم.' });
    }
  });

  // =========================================================
  // Student Self-Service Duties (Auto-Confirmed, Max 10 per Slot)
  // =========================================================
  const parsePgErrorCode = (err: unknown): { code?: string; message?: string } => {
    if (!err || typeof err !== 'object') return {};
    const anyErr = err as { code?: string; message?: string; cause?: { code?: string; message?: string } };
    return {
      code: anyErr.code || anyErr.cause?.code,
      message: anyErr.message || anyErr.cause?.message,
    };
  };

  app.get(
    '/api/student/self-duties',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        await ensureStudentDutyConstraints();
        const ctx = req.studentContext!;

        const myDuties = await db
          .select()
          .from(studentDuties)
          .where(eq(studentDuties.studentId, ctx.studentId))
          .orderBy(studentDuties.date, studentDuties.startTime);

        const slotCountsRows = await db
          .select({
            date: studentDuties.date,
            startTime: studentDuties.startTime,
            endTime: studentDuties.endTime,
            value: count(),
          })
          .from(studentDuties)
          .where(eq(studentDuties.status, 'confirmed'))
          .groupBy(studentDuties.date, studentDuties.startTime, studentDuties.endTime);

        const slotCountMap = new Map<string, number>();
        for (const r of slotCountsRows) {
          slotCountMap.set(`${r.date}|${r.startTime}|${r.endTime}`, Number(r.value || 0));
        }

        res.json({
          duties: myDuties.map((d) => ({
            ...d,
            slotRegisteredCount:
              slotCountMap.get(`${d.date}|${d.startTime}|${d.endTime}`) || 0,
            maxCapacity: MAX_STUDENTS_PER_DUTY_SLOT,
          })),
          maxPerSlot: MAX_STUDENTS_PER_DUTY_SLOT,
        });
      } catch (error) {
        console.error('List student self-duties error:', error);
        res.status(500).json({ error: 'تعذر تحميل قائمة مداوماتك.' });
      }
    }
  );

  app.get(
    '/api/student/self-duties/availability',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.studentContext!;
        const date = String(req.query.date || '').trim();
        const startTime = String(req.query.startTime || '').trim();
        const endTime = String(req.query.endTime || '').trim();
        const excludeId = req.query.excludeId ? Number(req.query.excludeId) : undefined;

        if (!isValidCalendarDate(date) || !isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime)) {
          res.status(400).json({ error: 'بيانات التاريخ أو الوقت غير صالحة.' });
          return;
        }
        if (startTime >= endTime) {
          res.status(400).json({ error: 'يجب أن يكون وقت النهاية بعد وقت البداية.' });
          return;
        }

        const slotConds = [
          eq(studentDuties.date, date),
          eq(studentDuties.startTime, startTime),
          eq(studentDuties.endTime, endTime),
          eq(studentDuties.status, 'confirmed'),
        ];
        if (excludeId && Number.isInteger(excludeId) && excludeId > 0) {
          slotConds.push(ne(studentDuties.id, excludeId));
        }

        const [countRow] = await db
          .select({ value: count() })
          .from(studentDuties)
          .where(and(...slotConds));

        const mySameDay = await db
          .select()
          .from(studentDuties)
          .where(
            and(
              eq(studentDuties.studentId, ctx.studentId),
              eq(studentDuties.date, date),
              eq(studentDuties.status, 'confirmed'),
              ...(excludeId && Number.isInteger(excludeId) && excludeId > 0
                ? [ne(studentDuties.id, excludeId)]
                : [])
            )
          );

        const hasSelfOverlap = mySameDay.some((d) =>
          timesOverlap(startTime, endTime, d.startTime, d.endTime)
        );
        const officialConflicts = await findStudentDutyConflicts(
          [ctx.studentId],
          date,
          startTime,
          endTime
        );

        const registeredCount = Number(countRow?.value || 0);
        res.json({
          date,
          weekdayAr: getArabicWeekdayFromDate(date),
          startTime,
          endTime,
          registeredCount,
          capacity: MAX_STUDENTS_PER_DUTY_SLOT,
          remaining: Math.max(0, MAX_STUDENTS_PER_DUTY_SLOT - registeredCount),
          isFull: registeredCount >= MAX_STUDENTS_PER_DUTY_SLOT,
          hasOverlap: hasSelfOverlap || officialConflicts.length > 0,
        });
      } catch (error) {
        console.error('Check slot availability error:', error);
        res.status(500).json({ error: 'تعذر التحقق من المقاعد المتاحة للفترة المحددة.' });
      }
    }
  );

  app.post(
    '/api/student/self-duties',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        await ensureStudentDutyConstraints();
        const ctx = req.studentContext!;
        const date = String(req.body?.date || '').trim();
        const startTime = String(req.body?.startTime || '').trim();
        const endTime = String(req.body?.endTime || '').trim();
        const notes = req.body?.notes ? String(req.body.notes).trim() : null;

        if (!isValidCalendarDate(date)) {
          res.status(400).json({ error: 'صيغة التاريخ غير صحيحة.' });
          return;
        }
        const todayStr = new Date().toISOString().slice(0, 10);
        if (date < todayStr) {
          res.status(400).json({ error: 'لا يمكن تسجيل مداومة في تاريخ ماضٍ.' });
          return;
        }
        if (!isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime)) {
          res.status(400).json({ error: 'صيغة ساعة البداية أو النهاية غير صالحة (HH:MM).' });
          return;
        }
        if (startTime >= endTime) {
          res.status(400).json({ error: 'يجب أن تكون ساعة نهاية المداومة بعد ساعة البداية.' });
          return;
        }

        const weekdayAr = getArabicWeekdayFromDate(date)!;

        const officialConflicts = await findStudentDutyConflicts(
          [ctx.studentId],
          date,
          startTime,
          endTime
        );
        if (officialConflicts.length > 0) {
          res.status(409).json({
            error: `لديك مداومة رسمية مسندة تتعارض مع هذه الفترة (${officialConflicts[0].startTime} — ${officialConflicts[0].endTime}).`,
          });
          return;
        }

        const createdResult = await db.transaction(async (tx) => {
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext(${`sd_student:${ctx.studentId}:${date}`}))`
          );
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext(${`sd_slot:${date}:${startTime}:${endTime}`}))`
          );

          const sameDayExisting = await tx
            .select()
            .from(studentDuties)
            .where(
              and(
                eq(studentDuties.studentId, ctx.studentId),
                eq(studentDuties.date, date),
                eq(studentDuties.status, 'confirmed')
              )
            );

          const overlapping = sameDayExisting.find((d) =>
            timesOverlap(startTime, endTime, d.startTime, d.endTime)
          );
          if (overlapping) {
            throw Object.assign(new Error('STUDENT_DUTY_CONFLICT'), { code: 'P0001' });
          }

          const [slotCountRow] = await tx
            .select({ value: count() })
            .from(studentDuties)
            .where(
              and(
                eq(studentDuties.date, date),
                eq(studentDuties.startTime, startTime),
                eq(studentDuties.endTime, endTime),
                eq(studentDuties.status, 'confirmed')
              )
            );

          const currentSlotCount = Number(slotCountRow?.value || 0);
          if (currentSlotCount >= MAX_STUDENTS_PER_DUTY_SLOT) {
            throw Object.assign(new Error('SLOT_CAPACITY_FULL'), { code: 'P0002' });
          }

          const [inserted] = await tx
            .insert(studentDuties)
            .values({
              studentId: ctx.studentId,
              date,
              weekdayAr,
              startTime,
              endTime,
              status: 'confirmed',
              notes,
            })
            .returning();

          await tx.insert(auditLogs).values({
            actorProfileId: ctx.profileId,
            actorName: ctx.fullName,
            actionType: 'student_self_duty_created',
            entityType: 'student_duty',
            entityId: String(inserted.id),
            previousValues: null,
            newValues: {
              studentId: ctx.studentId,
              universityId: ctx.universityId,
              date,
              weekdayAr,
              startTime,
              endTime,
              status: 'confirmed',
            },
          });

          return {
            duty: inserted,
            slotRegisteredCount: currentSlotCount + 1,
          };
        });

        void notifyActiveAdmins({
          type: 'student_self_duty_created',
          title: 'تسجيل مداومة جديدة من طالب',
          body: `سجّل الطالب ${ctx.fullName} (${ctx.universityId}) مداومة يوم ${weekdayAr} (${date}) من ${startTime} إلى ${endTime}، وتم اعتمادها تلقائياً.`,
          relatedEntityType: 'student_duty',
          relatedEntityId: createdResult.duty.id,
        }).catch(() => undefined);

        await syncSchedulesForSelfDuty(createdResult.duty.id).catch((err) => {
          console.error('Sync self-duty schedules error:', err);
        });

        res.status(201).json({
          message: 'تم تسجيل واعتماد المداومة تلقائياً بنجاح.',
          duty: {
            ...createdResult.duty,
            slotRegisteredCount: createdResult.slotRegisteredCount,
            maxCapacity: MAX_STUDENTS_PER_DUTY_SLOT,
          },
        });
      } catch (error) {
        const pgErr = parsePgErrorCode(error);
        if (pgErr.code === 'P0002' || pgErr.message?.includes('SLOT_CAPACITY_FULL')) {
          res.status(409).json({ error: 'اكتمل العدد، هذه الفترة تضم 10 طلاب' });
          return;
        }
        if (
          pgErr.code === 'P0001' ||
          pgErr.code === '23505' ||
          pgErr.message?.includes('STUDENT_DUTY_CONFLICT')
        ) {
          res.status(409).json({
            error: 'لديك مداومة مسجلة بالفعل في هذا اليوم وتتعارض مع نفس الفترة الزمنية.',
          });
          return;
        }
        console.error('Create student self-duty error:', error);
        res.status(500).json({ error: 'تعذر تسجيل المداومة حالياً.' });
      }
    }
  );

  app.patch(
    '/api/student/self-duties/:id',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        await ensureStudentDutyConstraints();
        const ctx = req.studentContext!;
        const dutyId = Number(req.params.id);
        if (!Number.isInteger(dutyId) || dutyId <= 0) {
          res.status(400).json({ error: 'معرف المداومة غير صالح.' });
          return;
        }

        const [existing] = await db
          .select()
          .from(studentDuties)
          .where(eq(studentDuties.id, dutyId));

        if (!existing) {
          res.status(404).json({ error: 'المداومة غير موجودة.' });
          return;
        }
        if (existing.studentId !== ctx.studentId) {
          res.status(403).json({ error: 'ليس لديك صلاحية لتعديل مداومة طالب آخر.' });
          return;
        }
        if (existing.status === 'cancelled') {
          res.status(400).json({ error: 'لا يمكن تعديل مداومة تم إلغاؤها من الإدارة.' });
          return;
        }

        const nextDate =
          typeof req.body?.date === 'string' && req.body.date.trim()
            ? req.body.date.trim()
            : existing.date;
        const nextStart =
          typeof req.body?.startTime === 'string' && req.body.startTime.trim()
            ? req.body.startTime.trim()
            : existing.startTime;
        const nextEnd =
          typeof req.body?.endTime === 'string' && req.body.endTime.trim()
            ? req.body.endTime.trim()
            : existing.endTime;
        const nextNotes =
          req.body?.notes !== undefined
            ? req.body.notes
              ? String(req.body.notes).trim()
              : null
            : existing.notes;

        if (!isValidCalendarDate(nextDate)) {
          res.status(400).json({ error: 'صيغة التاريخ غير صحيحة.' });
          return;
        }
        const todayStr = new Date().toISOString().slice(0, 10);
        if (nextDate < todayStr) {
          res.status(400).json({ error: 'لا يمكن نقل المداومة إلى تاريخ ماضٍ.' });
          return;
        }
        if (!isValidTimeHHMM(nextStart) || !isValidTimeHHMM(nextEnd)) {
          res.status(400).json({ error: 'صيغة ساعة البداية أو النهاية غير صالحة.' });
          return;
        }
        if (nextStart >= nextEnd) {
          res.status(400).json({ error: 'يجب أن تكون ساعة نهاية المداومة بعد ساعة البداية.' });
          return;
        }

        const nextWeekday = getArabicWeekdayFromDate(nextDate)!;

        const officialConflicts = await findStudentDutyConflicts(
          [ctx.studentId],
          nextDate,
          nextStart,
          nextEnd
        );
        if (officialConflicts.length > 0) {
          res.status(409).json({
            error: `يتعارض التوقيت الجديد مع مداومة رسمية مسندة لك (${officialConflicts[0].startTime} — ${officialConflicts[0].endTime}).`,
          });
          return;
        }

        const updated = await db.transaction(async (tx) => {
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext(${`sd_student:${ctx.studentId}:${nextDate}`}))`
          );
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext(${`sd_slot:${nextDate}:${nextStart}:${nextEnd}`}))`
          );

          const sameDayOthers = await tx
            .select()
            .from(studentDuties)
            .where(
              and(
                eq(studentDuties.studentId, ctx.studentId),
                eq(studentDuties.date, nextDate),
                eq(studentDuties.status, 'confirmed'),
                ne(studentDuties.id, dutyId)
              )
            );
          if (sameDayOthers.some((d) => timesOverlap(nextStart, nextEnd, d.startTime, d.endTime))) {
            throw Object.assign(new Error('STUDENT_DUTY_CONFLICT'), { code: 'P0001' });
          }

          const [slotCountRow] = await tx
            .select({ value: count() })
            .from(studentDuties)
            .where(
              and(
                eq(studentDuties.date, nextDate),
                eq(studentDuties.startTime, nextStart),
                eq(studentDuties.endTime, nextEnd),
                eq(studentDuties.status, 'confirmed'),
                ne(studentDuties.id, dutyId)
              )
            );
          if (Number(slotCountRow?.value || 0) >= MAX_STUDENTS_PER_DUTY_SLOT) {
            throw Object.assign(new Error('SLOT_CAPACITY_FULL'), { code: 'P0002' });
          }

          const [row] = await tx
            .update(studentDuties)
            .set({
              date: nextDate,
              weekdayAr: nextWeekday,
              startTime: nextStart,
              endTime: nextEnd,
              notes: nextNotes,
              updatedAt: new Date(),
            })
            .where(and(eq(studentDuties.id, dutyId), eq(studentDuties.studentId, ctx.studentId)))
            .returning();

          await tx.insert(auditLogs).values({
            actorProfileId: ctx.profileId,
            actorName: ctx.fullName,
            actionType: 'student_self_duty_updated',
            entityType: 'student_duty',
            entityId: String(dutyId),
            previousValues: {
              date: existing.date,
              startTime: existing.startTime,
              endTime: existing.endTime,
            },
            newValues: {
              date: nextDate,
              startTime: nextStart,
              endTime: nextEnd,
            },
          });

          return row;
        });

        await syncSchedulesForSelfDuty(dutyId).catch((err) => {
          console.error('Sync updated self-duty schedules error:', err);
        });

        res.json({
          message: 'تم تعديل مداومتك واعتمادها تلقائياً بنجاح.',
          duty: updated,
        });
      } catch (error) {
        const pgErr = parsePgErrorCode(error);
        if (pgErr.code === 'P0002' || pgErr.message?.includes('SLOT_CAPACITY_FULL')) {
          res.status(409).json({ error: 'اكتمل العدد، هذه الفترة تضم 10 طلاب' });
          return;
        }
        if (
          pgErr.code === 'P0001' ||
          pgErr.code === '23505' ||
          pgErr.message?.includes('STUDENT_DUTY_CONFLICT')
        ) {
          res.status(409).json({
            error: 'لديك مداومة أخرى مسجلة تتعارض مع التوقيت المحدد.',
          });
          return;
        }
        console.error('Update student self-duty error:', error);
        res.status(500).json({ error: 'تعذر تعديل المداومة.' });
      }
    }
  );

  app.delete(
    '/api/student/self-duties/:id',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.studentContext!;
        const dutyId = Number(req.params.id);
        if (!Number.isInteger(dutyId) || dutyId <= 0) {
          res.status(400).json({ error: 'معرف المداومة غير صالح.' });
          return;
        }

        const [existing] = await db
          .select()
          .from(studentDuties)
          .where(eq(studentDuties.id, dutyId));

        if (!existing) {
          res.status(404).json({ error: 'المداومة غير موجودة.' });
          return;
        }
        if (existing.studentId !== ctx.studentId) {
          res.status(403).json({ error: 'ليس لديك صلاحية لحذف مداومة طالب آخر.' });
          return;
        }

        await db.transaction(async (tx) => {
          await tx
            .delete(studentDuties)
            .where(and(eq(studentDuties.id, dutyId), eq(studentDuties.studentId, ctx.studentId)));

          await tx.insert(auditLogs).values({
            actorProfileId: ctx.profileId,
            actorName: ctx.fullName,
            actionType: 'student_self_duty_deleted',
            entityType: 'student_duty',
            entityId: String(dutyId),
            previousValues: {
              date: existing.date,
              startTime: existing.startTime,
              endTime: existing.endTime,
              status: existing.status,
            },
            newValues: null,
          });
        });

        await cancelSchedulesForDuty('self_duty', dutyId).catch((err) => {
          console.error('Cancel deleted self-duty schedules error:', err);
        });

        res.json({ message: 'تم حذف المداومة وإتاحة المقعد لطالب آخر بنجاح.' });
      } catch (error) {
        console.error('Delete student self-duty error:', error);
        res.status(500).json({ error: 'تعذر حذف المداومة.' });
      }
    }
  );

  // =========================================================
  // Admin / President: Live Self-Service Group Duties Management
  // =========================================================
  app.get(
    '/api/admin/self-duties',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        await ensureStudentDutyConstraints();
        const q = String(req.query.q || '').trim().toLowerCase();
        const weekday = String(req.query.weekday || '').trim();
        const dateFilter = String(req.query.date || '').trim();
        const statusFilter = String(req.query.status || 'all').trim(); // 'confirmed' | 'cancelled' | 'all'

        const conds = [];
        if (weekday) {
          conds.push(eq(studentDuties.weekdayAr, weekday));
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
          conds.push(eq(studentDuties.date, dateFilter));
        }
        if (statusFilter === 'confirmed' || statusFilter === 'cancelled') {
          conds.push(eq(studentDuties.status, statusFilter));
        }

        const rows = await db
          .select({
            id: studentDuties.id,
            studentId: studentDuties.studentId,
            studentName: students.fullName,
            universityId: students.universityId,
            phone: students.phone,
            faculty: students.faculty,
            major: students.major,
            date: studentDuties.date,
            weekdayAr: studentDuties.weekdayAr,
            startTime: studentDuties.startTime,
            endTime: studentDuties.endTime,
            status: studentDuties.status,
            notes: studentDuties.notes,
            createdAt: studentDuties.createdAt,
            updatedAt: studentDuties.updatedAt,
          })
          .from(studentDuties)
          .innerJoin(students, eq(studentDuties.studentId, students.id))
          .where(conds.length > 0 ? and(...conds) : undefined)
          .orderBy(studentDuties.date, studentDuties.startTime, studentDuties.createdAt);

        const filteredRows = q
          ? rows.filter(
              (r) =>
                r.studentName.toLowerCase().includes(q) ||
                r.universityId.toLowerCase().includes(q) ||
                r.phone.toLowerCase().includes(q)
            )
          : rows;

        // Build full slot summaries across confirmed rows (matching date/weekday filters if any)
        const allConfirmedRows = await db
          .select({
            dutyId: studentDuties.id,
            studentId: studentDuties.studentId,
            studentName: students.fullName,
            universityId: students.universityId,
            date: studentDuties.date,
            weekdayAr: studentDuties.weekdayAr,
            startTime: studentDuties.startTime,
            endTime: studentDuties.endTime,
          })
          .from(studentDuties)
          .innerJoin(students, eq(studentDuties.studentId, students.id))
          .where(
            and(
              eq(studentDuties.status, 'confirmed'),
              ...(weekday ? [eq(studentDuties.weekdayAr, weekday)] : []),
              ...(/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)
                ? [eq(studentDuties.date, dateFilter)]
                : [])
            )
          )
          .orderBy(studentDuties.date, studentDuties.startTime, studentDuties.createdAt);

        const slotMap = new Map<
          string,
          {
            key: string;
            date: string;
            weekdayAr: string;
            startTime: string;
            endTime: string;
            count: number;
            capacity: number;
            students: Array<{ dutyId: number; studentId: number; fullName: string; universityId: string }>;
          }
        >();

        for (const r of allConfirmedRows) {
          const key = `${r.date}|${r.startTime}|${r.endTime}`;
          const existingSlot = slotMap.get(key) || {
            key,
            date: r.date,
            weekdayAr: r.weekdayAr,
            startTime: r.startTime,
            endTime: r.endTime,
            count: 0,
            capacity: MAX_STUDENTS_PER_DUTY_SLOT,
            students: [],
          };
          existingSlot.count += 1;
          existingSlot.students.push({
            dutyId: r.dutyId,
            studentId: r.studentId,
            fullName: r.studentName,
            universityId: r.universityId,
          });
          slotMap.set(key, existingSlot);
        }

        const slotSummaries = Array.from(slotMap.values()).filter((slot) =>
          q
            ? slot.students.some(
                (st) =>
                  st.fullName.toLowerCase().includes(q) ||
                  st.universityId.toLowerCase().includes(q)
              )
            : true
        );

        res.json({
          duties: filteredRows.map((r) => ({
            ...r,
            slotRegisteredCount:
              slotMap.get(`${r.date}|${r.startTime}|${r.endTime}`)?.count || 0,
            maxCapacity: MAX_STUDENTS_PER_DUTY_SLOT,
          })),
          slotSummaries,
          maxPerSlot: MAX_STUDENTS_PER_DUTY_SLOT,
        });
      } catch (error) {
        console.error('Admin list self-duties error:', error);
        res.status(500).json({ error: 'تعذر تحميل مداومات الطلبة.' });
      }
    }
  );

  app.patch(
    '/api/admin/self-duties/:id',
    requireAdminAuth,
    requirePermission('edit_duties'),
    async (req: AuthenticatedRequest, res) => {
      try {
        await ensureStudentDutyConstraints();
        const dutyId = Number(req.params.id);
        if (!Number.isInteger(dutyId) || dutyId <= 0) {
          res.status(400).json({ error: 'معرف المداومة غير صالح.' });
          return;
        }

        const [existing] = await db
          .select()
          .from(studentDuties)
          .where(eq(studentDuties.id, dutyId));

        if (!existing) {
          res.status(404).json({ error: 'المداومة غير موجودة.' });
          return;
        }

        const [studentRow] = await db
          .select()
          .from(students)
          .where(eq(students.id, existing.studentId));

        const nextDate =
          typeof req.body?.date === 'string' && req.body.date.trim()
            ? req.body.date.trim()
            : existing.date;
        const nextStart =
          typeof req.body?.startTime === 'string' && req.body.startTime.trim()
            ? req.body.startTime.trim()
            : existing.startTime;
        const nextEnd =
          typeof req.body?.endTime === 'string' && req.body.endTime.trim()
            ? req.body.endTime.trim()
            : existing.endTime;
        const nextStatus =
          req.body?.status === 'confirmed' || req.body?.status === 'cancelled'
            ? req.body.status
            : existing.status;
        const nextNotes =
          req.body?.notes !== undefined
            ? req.body.notes
              ? String(req.body.notes).trim()
              : null
            : existing.notes;

        if (!isValidCalendarDate(nextDate)) {
          res.status(400).json({ error: 'صيغة التاريخ غير صحيحة.' });
          return;
        }
        if (!isValidTimeHHMM(nextStart) || !isValidTimeHHMM(nextEnd) || nextStart >= nextEnd) {
          res.status(400).json({ error: 'ساعة البداية أو النهاية غير صالحة.' });
          return;
        }

        const nextWeekday = getArabicWeekdayFromDate(nextDate)!;

        const updated = await db.transaction(async (tx) => {
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext(${`sd_student:${existing.studentId}:${nextDate}`}))`
          );
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext(${`sd_slot:${nextDate}:${nextStart}:${nextEnd}`}))`
          );

          if (nextStatus === 'confirmed') {
            const sameDayOthers = await tx
              .select()
              .from(studentDuties)
              .where(
                and(
                  eq(studentDuties.studentId, existing.studentId),
                  eq(studentDuties.date, nextDate),
                  eq(studentDuties.status, 'confirmed'),
                  ne(studentDuties.id, dutyId)
                )
              );
            if (sameDayOthers.some((d) => timesOverlap(nextStart, nextEnd, d.startTime, d.endTime))) {
              throw Object.assign(new Error('STUDENT_DUTY_CONFLICT'), { code: 'P0001' });
            }

            const [slotCountRow] = await tx
              .select({ value: count() })
              .from(studentDuties)
              .where(
                and(
                  eq(studentDuties.date, nextDate),
                  eq(studentDuties.startTime, nextStart),
                  eq(studentDuties.endTime, nextEnd),
                  eq(studentDuties.status, 'confirmed'),
                  ne(studentDuties.id, dutyId)
                )
              );
            if (Number(slotCountRow?.value || 0) >= MAX_STUDENTS_PER_DUTY_SLOT) {
              throw Object.assign(new Error('SLOT_CAPACITY_FULL'), { code: 'P0002' });
            }
          }

          const [row] = await tx
            .update(studentDuties)
            .set({
              date: nextDate,
              weekdayAr: nextWeekday,
              startTime: nextStart,
              endTime: nextEnd,
              status: nextStatus,
              notes: nextNotes,
              updatedAt: new Date(),
            })
            .where(eq(studentDuties.id, dutyId))
            .returning();

          if (studentRow) {
            await tx.insert(notifications).values({
              recipientProfileId: studentRow.profileId,
              type: 'self_duty_updated_by_admin',
              title: 'تحديث مداومتك من الإدارة',
              body: `تم تحديث مداومتك لتصبح يوم ${nextWeekday} (${nextDate}) من ${nextStart} إلى ${nextEnd} (${
                nextStatus === 'confirmed' ? 'مؤكدة' : 'ملغاة'
              }).`,
              relatedEntityType: 'student_duty',
              relatedEntityId: dutyId,
              isRead: false,
            });
          }

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'admin_self_duty_updated',
            entityType: 'student_duty',
            entityId: String(dutyId),
            previousValues: {
              date: existing.date,
              startTime: existing.startTime,
              endTime: existing.endTime,
              status: existing.status,
            },
            newValues: {
              date: nextDate,
              startTime: nextStart,
              endTime: nextEnd,
              status: nextStatus,
            },
          });

          return row;
        });

        await syncSchedulesForSelfDuty(dutyId).catch((err) => {
          console.error('Sync admin-updated self-duty schedules error:', err);
        });

        res.json({ message: 'تم تحديث مداومة الطالب بنجاح.', duty: updated });
      } catch (error) {
        const pgErr = parsePgErrorCode(error);
        if (pgErr.code === 'P0002' || pgErr.message?.includes('SLOT_CAPACITY_FULL')) {
          res.status(409).json({ error: 'اكتمل العدد، هذه الفترة تضم 10 طلاب' });
          return;
        }
        if (
          pgErr.code === 'P0001' ||
          pgErr.code === '23505' ||
          pgErr.message?.includes('STUDENT_DUTY_CONFLICT')
        ) {
          res.status(409).json({
            error: 'يوجد تعارض مع مداومة أخرى مسجلة لنفس الطالب في هذا التوقيت.',
          });
          return;
        }
        console.error('Admin update self-duty error:', error);
        res.status(500).json({ error: 'تعذر تحديث مداومة الطالب.' });
      }
    }
  );

  app.patch(
    '/api/admin/self-duties/:id/cancel',
    requireAdminAuth,
    requirePermission('edit_duties'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const dutyId = Number(req.params.id);
        if (!Number.isInteger(dutyId) || dutyId <= 0) {
          res.status(400).json({ error: 'معرف المداومة غير صالح.' });
          return;
        }

        const [existing] = await db
          .select()
          .from(studentDuties)
          .where(eq(studentDuties.id, dutyId));

        if (!existing) {
          res.status(404).json({ error: 'المداومة غير موجودة.' });
          return;
        }

        const [studentRow] = await db
          .select()
          .from(students)
          .where(eq(students.id, existing.studentId));

        await db.transaction(async (tx) => {
          await tx
            .update(studentDuties)
            .set({ status: 'cancelled', updatedAt: new Date() })
            .where(eq(studentDuties.id, dutyId));

          if (studentRow) {
            await tx.insert(notifications).values({
              recipientProfileId: studentRow.profileId,
              type: 'self_duty_cancelled_by_admin',
              title: 'إلغاء مداومة من الإدارة',
              body: `تم إلغاء مداومتك المقررة يوم ${existing.weekdayAr} (${existing.date}) من ${existing.startTime} إلى ${existing.endTime}.`,
              relatedEntityType: 'student_duty',
              relatedEntityId: dutyId,
              isRead: false,
            });
          }

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'admin_self_duty_cancelled',
            entityType: 'student_duty',
            entityId: String(dutyId),
            previousValues: { status: existing.status },
            newValues: { status: 'cancelled' },
          });
        });

        await cancelSchedulesForDuty('self_duty', dutyId).catch((err) => {
          console.error('Cancel admin self-duty schedules error:', err);
        });

        res.json({ message: 'تم إلغاء مداومة الطالب وإتاحة المقعد في الفترة بنجاح.' });
      } catch (error) {
        console.error('Admin cancel self-duty error:', error);
        res.status(500).json({ error: 'تعذر إلغاء مداومة الطالب.' });
      }
    }
  );

  app.delete(
    '/api/admin/self-duties/:id',
    requireAdminAuth,
    requirePermission('edit_duties'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const dutyId = Number(req.params.id);
        if (!Number.isInteger(dutyId) || dutyId <= 0) {
          res.status(400).json({ error: 'معرف المداومة غير صالح.' });
          return;
        }

        const [existing] = await db
          .select()
          .from(studentDuties)
          .where(eq(studentDuties.id, dutyId));

        if (!existing) {
          res.status(404).json({ error: 'المداومة غير موجودة.' });
          return;
        }

        await db.transaction(async (tx) => {
          await tx.delete(studentDuties).where(eq(studentDuties.id, dutyId));
          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'admin_self_duty_deleted',
            entityType: 'student_duty',
            entityId: String(dutyId),
            previousValues: {
              studentId: existing.studentId,
              date: existing.date,
              startTime: existing.startTime,
              endTime: existing.endTime,
            },
            newValues: null,
          });
        });

        await cancelSchedulesForDuty('self_duty', dutyId).catch((err) => {
          console.error('Delete admin self-duty schedules error:', err);
        });

        res.json({ message: 'تم حذف مداومة الطالب وإتاحة المقعد بنجاح.' });
      } catch (error) {
        console.error('Admin delete self-duty error:', error);
        res.status(500).json({ error: 'تعذر حذف مداومة الطالب.' });
      }
    }
  );

  // =========================================================
  // Phase 4: Excuses & Apologies
  // =========================================================
  app.get('/api/student/excuses', requireStudentAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.studentContext!;
      const rows = await db
        .select({
          id: excuses.id,
          dutyId: excuses.dutyId,
          dutyTitle: duties.title,
          dutyDate: duties.dutyDate,
          weekdayAr: duties.weekdayAr,
          startTime: duties.startTime,
          endTime: duties.endTime,
          reason: excuses.reason,
          status: excuses.status,
          adminNote: excuses.adminNote,
          submittedAt: excuses.submittedAt,
          reviewedAt: excuses.reviewedAt,
        })
        .from(excuses)
        .innerJoin(duties, eq(excuses.dutyId, duties.id))
        .where(eq(excuses.studentId, ctx.studentId))
        .orderBy(desc(excuses.submittedAt));

      res.json({ excuses: rows });
    } catch (error) {
      console.error('Student list excuses error:', error);
      res.status(500).json({ error: 'تعذر تحميل طلبات الاعتذار.' });
    }
  });

  app.post('/api/student/excuses', requireStudentAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.studentContext!;
      const dutyId = Number(req.body?.dutyId);
      const reason = String(req.body?.reason || '').trim();

      if (!Number.isInteger(dutyId) || dutyId <= 0) {
        res.status(400).json({ error: 'يرجى اختيار المداومة المطلوبة.' });
        return;
      }
      if (reason.length < 5) {
        res.status(400).json({ error: 'يرجى كتابة سبب واضح للاعتذار (5 أحرف على الأقل).' });
        return;
      }

      const [assigned] = await db
        .select({
          dutyTitle: duties.title,
          dutyDate: duties.dutyDate,
          dutyStatus: duties.status,
        })
        .from(dutyAssignments)
        .innerJoin(duties, eq(dutyAssignments.dutyId, duties.id))
        .where(and(eq(dutyAssignments.dutyId, dutyId), eq(dutyAssignments.studentId, ctx.studentId)));

      if (!assigned) {
        res.status(403).json({ error: 'أنت غير مكلف بهذه المداومة.' });
        return;
      }
      if (assigned.dutyStatus === 'cancelled') {
        res.status(400).json({ error: 'لا يمكن تقديم اعتذار عن مداومة ملغاة.' });
        return;
      }

      const [existingPending] = await db
        .select({ id: excuses.id })
        .from(excuses)
        .where(
          and(
            eq(excuses.dutyId, dutyId),
            eq(excuses.studentId, ctx.studentId),
            eq(excuses.status, 'pending')
          )
        );

      if (existingPending) {
        res.status(409).json({ error: 'يوجد طلب اعتذار قيد المراجعة لهذه المداومة بالفعل.' });
        return;
      }

      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(excuses)
          .values({
            dutyId,
            studentId: ctx.studentId,
            reason,
            status: 'pending',
          })
          .returning();

        await tx.insert(auditLogs).values({
          actorProfileId: ctx.profileId,
          actorName: ctx.fullName,
          actionType: 'excuse_submitted',
          entityType: 'excuse',
          entityId: String(row.id),
          previousValues: null,
          newValues: { dutyId, reason, status: 'pending' },
        });

        return row;
      });

      await notifyActiveAdmins({
        type: 'excuse_submitted',
        title: 'طلب اعتذار عن مداومة',
        body: `قدّم الطالب ${ctx.fullName} اعتذاراً عن مداومة «${assigned.dutyTitle}» بتاريخ ${assigned.dutyDate}.`,
        relatedEntityType: 'excuse',
        relatedEntityId: created.id,
      });

      res.status(201).json({
        message: 'تم إرسال طلب الاعتذار بنجاح. لن يتغير الجدول إلا بعد مراجعة الإدارة.',
        excuse: created,
      });
    } catch (error) {
      console.error('Submit excuse error:', error);
      res.status(500).json({ error: 'تعذر إرسال طلب الاعتذار.' });
    }
  });

  app.get(
    '/api/admin/excuses',
    requireAdminAuth,
    requirePermission('review_excuses'),
    async (_req, res) => {
      try {
        const rows = await db
          .select({
            id: excuses.id,
            dutyId: excuses.dutyId,
            dutyTitle: duties.title,
            dutyDate: duties.dutyDate,
            weekdayAr: duties.weekdayAr,
            startTime: duties.startTime,
            endTime: duties.endTime,
            studentId: students.id,
            studentName: students.fullName,
            universityId: students.universityId,
            reason: excuses.reason,
            status: excuses.status,
            adminNote: excuses.adminNote,
            submittedAt: excuses.submittedAt,
            reviewedAt: excuses.reviewedAt,
          })
          .from(excuses)
          .innerJoin(duties, eq(excuses.dutyId, duties.id))
          .innerJoin(students, eq(excuses.studentId, students.id))
          .orderBy(desc(excuses.submittedAt));

        res.json({ excuses: rows });
      } catch (error) {
        console.error('Admin list excuses error:', error);
        res.status(500).json({ error: 'تعذر تحميل طلبات الأعذار.' });
      }
    }
  );

  app.patch(
    '/api/admin/excuses/:id',
    requireAdminAuth,
    requirePermission('review_excuses'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const excuseId = Number(req.params.id);
        const decision = String(req.body?.decision || '');
        const adminNote = String(req.body?.adminNote || '').trim() || null;

        if (!Number.isInteger(excuseId) || excuseId <= 0) {
          res.status(400).json({ error: 'معرف طلب الاعتذار غير صالح.' });
          return;
        }
        if (decision !== 'approved' && decision !== 'rejected') {
          res.status(400).json({ error: 'القرار يجب أن يكون قبولاً أو رفضاً.' });
          return;
        }

        const [existing] = await db
          .select({
            id: excuses.id,
            dutyId: excuses.dutyId,
            studentId: excuses.studentId,
            status: excuses.status,
            adminNote: excuses.adminNote,
            studentProfileId: students.profileId,
            dutyTitle: duties.title,
            dutyDate: duties.dutyDate,
          })
          .from(excuses)
          .innerJoin(students, eq(excuses.studentId, students.id))
          .innerJoin(duties, eq(excuses.dutyId, duties.id))
          .where(eq(excuses.id, excuseId));

        if (!existing) {
          res.status(404).json({ error: 'طلب الاعتذار غير موجود.' });
          return;
        }

        const reviewedAt = new Date();
        await db.transaction(async (tx) => {
          await tx
            .update(excuses)
            .set({
              status: decision,
              adminNote,
              reviewedByAdminId: req.adminContext!.adminId,
              reviewedAt,
            })
            .where(eq(excuses.id, excuseId));

          if (decision === 'approved') {
            await tx
              .insert(dutyConfirmations)
              .values({
                dutyId: existing.dutyId,
                studentId: existing.studentId,
                status: 'excused',
                updatedAt: reviewedAt,
              })
              .onConflictDoUpdate({
                target: [dutyConfirmations.dutyId, dutyConfirmations.studentId],
                set: { status: 'excused', updatedAt: reviewedAt },
              });
          }

          await tx.insert(notifications).values({
            recipientProfileId: existing.studentProfileId,
            type: 'excuse_reviewed',
            title: decision === 'approved' ? 'تم قبول اعتذارك' : 'تم رفض اعتذارك',
            body: `تم ${decision === 'approved' ? 'قبول' : 'رفض'} اعتذارك عن مداومة «${existing.dutyTitle}» (${existing.dutyDate})${adminNote ? ` · ملاحظة الإدارة: ${adminNote}` : ''}.`,
            relatedEntityType: 'excuse',
            relatedEntityId: excuseId,
            isRead: false,
          });

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: decision === 'approved' ? 'excuse_approved' : 'excuse_rejected',
            entityType: 'excuse',
            entityId: String(excuseId),
            previousValues: { status: existing.status, adminNote: existing.adminNote },
            newValues: { status: decision, adminNote },
          });
        });

        res.json({
          message: decision === 'approved' ? 'تم قبول الاعتذار بنجاح.' : 'تم رفض الاعتذار بنجاح.',
        });
      } catch (error) {
        console.error('Review excuse error:', error);
        res.status(500).json({ error: 'تعذر مراجعة طلب الاعتذار.' });
      }
    }
  );

  // =========================================================
  // Phase 4: Attendance, Absence & Lateness
  // =========================================================
  app.get('/api/admin/attendance', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.adminContext!;
      if (
        !ctx.isSuperAdmin &&
        !ctx.permissions.includes('record_attendance') &&
        !ctx.permissions.includes('record_absence')
      ) {
        res.status(403).json({ error: 'لا تملك صلاحية الاطلاع على سجل الحضور.' });
        return;
      }

      const dutyId = Number(req.query.dutyId);
      if (!Number.isInteger(dutyId) || dutyId <= 0) {
        const dutiesList = await db
          .select()
          .from(duties)
          .where(ne(duties.status, 'cancelled'))
          .orderBy(desc(duties.dutyDate), duties.startTime);
        res.json({ duties: dutiesList });
        return;
      }

      const [duty] = await db.select().from(duties).where(eq(duties.id, dutyId));
      if (!duty) {
        res.status(404).json({ error: 'المداومة غير موجودة.' });
        return;
      }

      const roster = await db
        .select({
          studentId: students.id,
          fullName: students.fullName,
          universityId: students.universityId,
          faculty: students.faculty,
          confirmationStatus: dutyConfirmations.status,
          attendanceId: attendance.id,
          attendanceStatus: attendance.status,
          notes: attendance.notes,
          recordedAt: attendance.recordedAt,
          recordedByName: administrators.fullName,
        })
        .from(dutyAssignments)
        .innerJoin(students, eq(dutyAssignments.studentId, students.id))
        .leftJoin(
          dutyConfirmations,
          and(
            eq(dutyConfirmations.dutyId, dutyAssignments.dutyId),
            eq(dutyConfirmations.studentId, dutyAssignments.studentId)
          )
        )
        .leftJoin(
          attendance,
          and(
            eq(attendance.dutyId, dutyAssignments.dutyId),
            eq(attendance.studentId, dutyAssignments.studentId)
          )
        )
        .leftJoin(administrators, eq(attendance.recordedByAdminId, administrators.id))
        .where(eq(dutyAssignments.dutyId, dutyId));

      const history = await db
        .select()
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.entityType, 'attendance'),
            ilike(auditLogs.entityId, `${dutyId}:%`)
          )
        )
        .orderBy(desc(auditLogs.createdAt))
        .limit(30);

      res.json({ duty, roster, history });
    } catch (error) {
      console.error('Get attendance error:', error);
      res.status(500).json({ error: 'تعذر تحميل سجل الحضور والغياب.' });
    }
  });

  app.post('/api/admin/attendance', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.adminContext!;
      const dutyId = Number(req.body?.dutyId);
      const studentId = Number(req.body?.studentId);
      const status = String(req.body?.status || '');
      const notes = String(req.body?.notes || '').trim() || null;

      if (!Number.isInteger(dutyId) || !Number.isInteger(studentId)) {
        res.status(400).json({ error: 'بيانات المداومة والطالب غير صالحة.' });
        return;
      }
      if (!['present', 'absent', 'late', 'excused'].includes(status)) {
        res.status(400).json({ error: 'حالة الحضور غير صالحة.' });
        return;
      }

      const needsAbsencePerm = status === 'absent';
      const hasPerm =
        ctx.isSuperAdmin ||
        (needsAbsencePerm
          ? ctx.permissions.includes('record_absence')
          : ctx.permissions.includes('record_attendance'));

      if (!hasPerm) {
        res.status(403).json({
          error: needsAbsencePerm
            ? 'لا تملك صلاحية تسجيل الغياب.'
            : 'لا تملك صلاحية تسجيل الحضور أو التأخر.',
        });
        return;
      }

      const [assigned] = await db
        .select({ id: dutyAssignments.id })
        .from(dutyAssignments)
        .where(and(eq(dutyAssignments.dutyId, dutyId), eq(dutyAssignments.studentId, studentId)));

      if (!assigned) {
        res.status(400).json({ error: 'الطالب غير مكلف بهذه المداومة.' });
        return;
      }

      const [prev] = await db
        .select()
        .from(attendance)
        .where(and(eq(attendance.dutyId, dutyId), eq(attendance.studentId, studentId)));

      const now = new Date();
      await db.transaction(async (tx) => {
        await tx
          .insert(attendance)
          .values({
            dutyId,
            studentId,
            status,
            notes,
            recordedByAdminId: ctx.adminId,
            recordedAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [attendance.dutyId, attendance.studentId],
            set: {
              status,
              notes,
              recordedByAdminId: ctx.adminId,
              recordedAt: now,
              updatedAt: now,
            },
          });

        await tx.insert(auditLogs).values({
          actorProfileId: ctx.profileId,
          actorName: ctx.fullName,
          actionType:
            status === 'absent' ? 'attendance_absent_recorded' : 'attendance_status_recorded',
          entityType: 'attendance',
          entityId: `${dutyId}:${studentId}`,
          previousValues: prev ? { status: prev.status, notes: prev.notes } : null,
          newValues: { status, notes, recordedAt: now.toISOString() },
        });
      });

      res.json({ message: 'تم حفظ حالة الحضور بنجاح وتوثيقها في سجل العمليات.' });
    } catch (error) {
      console.error('Record attendance error:', error);
      res.status(500).json({ error: 'تعذر تسجيل حالة الحضور.' });
    }
  });

  // =========================================================
  // Phase 4: Duty Swap Requests
  // =========================================================
  app.get(
    '/api/student/swap-candidates',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.studentContext!;
        const rows = await db
          .select({
            id: students.id,
            fullName: students.fullName,
            universityId: students.universityId,
            faculty: students.faculty,
          })
          .from(students)
          .where(and(eq(students.isActive, true), ne(students.id, ctx.studentId)))
          .orderBy(students.fullName);

        res.json({ candidates: rows });
      } catch (error) {
        console.error('Swap candidates error:', error);
        res.status(500).json({ error: 'تعذر تحميل قائمة الطلبة البدلاء.' });
      }
    }
  );

  app.get('/api/student/swaps', requireStudentAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.studentContext!;
      const rows = await db
        .select({
          id: dutySwapRequests.id,
          dutyId: dutySwapRequests.dutyId,
          dutyTitle: duties.title,
          dutyDate: duties.dutyDate,
          weekdayAr: duties.weekdayAr,
          startTime: duties.startTime,
          endTime: duties.endTime,
          requesterStudentId: dutySwapRequests.requesterStudentId,
          substituteStudentId: dutySwapRequests.substituteStudentId,
          reason: dutySwapRequests.reason,
          status: dutySwapRequests.status,
          adminNote: dutySwapRequests.adminNote,
          requestedAt: dutySwapRequests.requestedAt,
          reviewedAt: dutySwapRequests.reviewedAt,
        })
        .from(dutySwapRequests)
        .innerJoin(duties, eq(dutySwapRequests.dutyId, duties.id))
        .where(
          or(
            eq(dutySwapRequests.requesterStudentId, ctx.studentId),
            eq(dutySwapRequests.substituteStudentId, ctx.studentId)
          )
        )
        .orderBy(desc(dutySwapRequests.requestedAt));

      const allStudentIds = Array.from(
        new Set(rows.flatMap((r) => [r.requesterStudentId, r.substituteStudentId]))
      );
      const studentNames =
        allStudentIds.length > 0
          ? await db
              .select({ id: students.id, fullName: students.fullName })
              .from(students)
              .where(inArray(students.id, allStudentIds))
          : [];
      const nameMap = new Map(studentNames.map((s) => [s.id, s.fullName]));

      res.json({
        swaps: rows.map((r) => ({
          ...r,
          requesterName: nameMap.get(r.requesterStudentId) || 'طالب',
          substituteName: nameMap.get(r.substituteStudentId) || 'طالب',
        })),
      });
    } catch (error) {
      console.error('Student swaps error:', error);
      res.status(500).json({ error: 'تعذر تحميل طلبات التبديل.' });
    }
  });

  app.post('/api/student/swaps', requireStudentAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.studentContext!;
      const dutyId = Number(req.body?.dutyId);
      const substituteStudentId = Number(req.body?.substituteStudentId);
      const reason = String(req.body?.reason || '').trim();

      if (!Number.isInteger(dutyId) || !Number.isInteger(substituteStudentId)) {
        res.status(400).json({ error: 'يرجى تحديد المداومة والطالب البديل.' });
        return;
      }
      if (substituteStudentId === ctx.studentId) {
        res.status(400).json({ error: 'لا يمكنك اختيار نفسك كطالب بديل.' });
        return;
      }
      if (reason.length < 5) {
        res.status(400).json({ error: 'يرجى كتابة سبب واضح لطلب التبديل.' });
        return;
      }

      const [assigned] = await db
        .select({
          dutyTitle: duties.title,
          dutyDate: duties.dutyDate,
          dutyStatus: duties.status,
        })
        .from(dutyAssignments)
        .innerJoin(duties, eq(dutyAssignments.dutyId, duties.id))
        .where(and(eq(dutyAssignments.dutyId, dutyId), eq(dutyAssignments.studentId, ctx.studentId)));

      if (!assigned || assigned.dutyStatus === 'cancelled') {
        res.status(400).json({ error: 'لا يمكن طلب التبديل لهذه المداومة.' });
        return;
      }

      const [substitute] = await db
        .select({ id: students.id, fullName: students.fullName, isActive: students.isActive })
        .from(students)
        .where(eq(students.id, substituteStudentId));

      if (!substitute || !substitute.isActive) {
        res.status(400).json({ error: 'الطالب البديل غير موجود أو حسابه معطّل.' });
        return;
      }

      const [existingPending] = await db
        .select({ id: dutySwapRequests.id })
        .from(dutySwapRequests)
        .where(
          and(
            eq(dutySwapRequests.dutyId, dutyId),
            eq(dutySwapRequests.requesterStudentId, ctx.studentId),
            eq(dutySwapRequests.status, 'under_review')
          )
        );

      if (existingPending) {
        res.status(409).json({ error: 'يوجد طلب تبديل قيد المراجعة لهذه المداومة بالفعل.' });
        return;
      }

      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(dutySwapRequests)
          .values({
            dutyId,
            requesterStudentId: ctx.studentId,
            substituteStudentId,
            reason,
            status: 'under_review',
          })
          .returning();

        await tx.insert(auditLogs).values({
          actorProfileId: ctx.profileId,
          actorName: ctx.fullName,
          actionType: 'swap_requested',
          entityType: 'duty_swap_request',
          entityId: String(row.id),
          previousValues: null,
          newValues: { dutyId, substituteStudentId, reason, status: 'under_review' },
        });

        return row;
      });

      await notifyActiveAdmins({
        type: 'swap_requested',
        title: 'طلب تبديل مداومة جديد',
        body: `طلب الطالب ${ctx.fullName} تبديل مداومة «${assigned.dutyTitle}» (${assigned.dutyDate}) مع الطالب ${substitute.fullName}.`,
        relatedEntityType: 'duty_swap_request',
        relatedEntityId: created.id,
      });

      res.status(201).json({
        message: 'تم إرسال طلب التبديل للمراجعة. لن يتغير الجدول إلا بعد موافقة المسؤول المخول.',
        swap: created,
      });
    } catch (error) {
      console.error('Create swap request error:', error);
      res.status(500).json({ error: 'تعذر إرسال طلب التبديل.' });
    }
  });

  app.get(
    '/api/admin/swaps',
    requireAdminAuth,
    requirePermission('review_swaps'),
    async (_req, res) => {
      try {
        const rows = await db
          .select({
            id: dutySwapRequests.id,
            dutyId: dutySwapRequests.dutyId,
            dutyTitle: duties.title,
            dutyDate: duties.dutyDate,
            weekdayAr: duties.weekdayAr,
            startTime: duties.startTime,
            endTime: duties.endTime,
            requesterStudentId: dutySwapRequests.requesterStudentId,
            substituteStudentId: dutySwapRequests.substituteStudentId,
            reason: dutySwapRequests.reason,
            status: dutySwapRequests.status,
            adminNote: dutySwapRequests.adminNote,
            requestedAt: dutySwapRequests.requestedAt,
            reviewedAt: dutySwapRequests.reviewedAt,
          })
          .from(dutySwapRequests)
          .innerJoin(duties, eq(dutySwapRequests.dutyId, duties.id))
          .orderBy(desc(dutySwapRequests.requestedAt));

        const ids = Array.from(
          new Set(rows.flatMap((r) => [r.requesterStudentId, r.substituteStudentId]))
        );
        const stRows =
          ids.length > 0
            ? await db
                .select({
                  id: students.id,
                  fullName: students.fullName,
                  universityId: students.universityId,
                })
                .from(students)
                .where(inArray(students.id, ids))
            : [];
        const stMap = new Map(stRows.map((s) => [s.id, s]));

        res.json({
          swaps: rows.map((r) => ({
            ...r,
            requesterName: stMap.get(r.requesterStudentId)?.fullName || 'طالب',
            requesterUniversityId: stMap.get(r.requesterStudentId)?.universityId || '',
            substituteName: stMap.get(r.substituteStudentId)?.fullName || 'طالب',
            substituteUniversityId: stMap.get(r.substituteStudentId)?.universityId || '',
          })),
        });
      } catch (error) {
        console.error('Admin list swaps error:', error);
        res.status(500).json({ error: 'تعذر تحميل طلبات التبديل.' });
      }
    }
  );

  app.patch(
    '/api/admin/swaps/:id',
    requireAdminAuth,
    requirePermission('review_swaps'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const swapId = Number(req.params.id);
        const decision = String(req.body?.decision || '');
        const adminNote = String(req.body?.adminNote || '').trim() || null;

        if (!Number.isInteger(swapId) || swapId <= 0) {
          res.status(400).json({ error: 'معرف طلب التبديل غير صالح.' });
          return;
        }
        if (decision !== 'approved' && decision !== 'rejected') {
          res.status(400).json({ error: 'القرار يجب أن يكون قبولاً أو رفضاً.' });
          return;
        }

        const [swap] = await db
          .select()
          .from(dutySwapRequests)
          .where(eq(dutySwapRequests.id, swapId));

        if (!swap) {
          res.status(404).json({ error: 'طلب التبديل غير موجود.' });
          return;
        }
        if (swap.status !== 'under_review') {
          res.status(400).json({ error: 'تم البت في طلب التبديل هذا مسبقاً.' });
          return;
        }

        const [duty] = await db.select().from(duties).where(eq(duties.id, swap.dutyId));
        if (!duty || duty.status === 'cancelled') {
          res.status(400).json({ error: 'المداومة غير متاحة أو تم إلغاؤها.' });
          return;
        }

        const [requester] = await db
          .select()
          .from(students)
          .where(eq(students.id, swap.requesterStudentId));
        const [substitute] = await db
          .select()
          .from(students)
          .where(eq(students.id, swap.substituteStudentId));

        if (!requester || !substitute) {
          res.status(400).json({ error: 'تعذر العثور على الطالب الأصلي أو البديل.' });
          return;
        }

        if (decision === 'approved') {
          if (!substitute.isActive) {
            res.status(400).json({ error: 'لا يمكن الموافقة: حساب الطالب البديل معطّل.' });
            return;
          }

          const conflicts = await findStudentDutyConflicts(
            [substitute.id],
            duty.dutyDate,
            duty.startTime,
            duty.endTime,
            duty.id
          );
          if (conflicts.length > 0) {
            res.status(409).json({
              error: `تعذر الموافقة على التبديل لوجود تعارض في جدول الطالب البديل (${substitute.fullName}) مع مداومة «${conflicts[0].conflictingDutyTitle}» (${conflicts[0].startTime} - ${conflicts[0].endTime}).`,
            });
            return;
          }

          const [alreadyInSameDuty] = await db
            .select({ id: dutyAssignments.id })
            .from(dutyAssignments)
            .where(
              and(
                eq(dutyAssignments.dutyId, duty.id),
                eq(dutyAssignments.studentId, substitute.id)
              )
            );

          if (alreadyInSameDuty) {
            res.status(409).json({
              error: 'الطالب البديل مكلف بالفعل في هذه المداومة نفسها.',
            });
            return;
          }
        }

        const reviewedAt = new Date();
        await db.transaction(async (tx) => {
          await tx
            .update(dutySwapRequests)
            .set({
              status: decision,
              adminNote,
              reviewedByAdminId: req.adminContext!.adminId,
              reviewedAt,
            })
            .where(eq(dutySwapRequests.id, swapId));

          if (decision === 'approved') {
            await tx
              .update(dutyAssignments)
              .set({
                studentId: substitute.id,
                assignedByAdminId: req.adminContext!.adminId,
                assignedAt: reviewedAt,
              })
              .where(
                and(
                  eq(dutyAssignments.dutyId, duty.id),
                  eq(dutyAssignments.studentId, requester.id)
                )
              );

            await tx
              .delete(dutyConfirmations)
              .where(
                and(
                  eq(dutyConfirmations.dutyId, duty.id),
                  eq(dutyConfirmations.studentId, requester.id)
                )
              );

            await tx
              .insert(dutyConfirmations)
              .values({
                dutyId: duty.id,
                studentId: substitute.id,
                status: 'pending',
                updatedAt: reviewedAt,
              })
              .onConflictDoNothing();

            await tx.insert(notifications).values([
              {
                recipientProfileId: requester.profileId,
                type: 'swap_approved',
                title: 'تمت الموافقة على طلب التبديل',
                body: `تمت الموافقة على تبديل مداومتك «${duty.title}» (${duty.dutyDate}) إلى الطالب ${substitute.fullName}.`,
                relatedEntityType: 'duty_swap_request',
                relatedEntityId: swapId,
                isRead: false,
              },
              {
                recipientProfileId: substitute.profileId,
                type: 'swap_approved',
                title: 'تم إسناد مداومة إليك بعد التبديل',
                body: `تمت الموافقة على تبديل مداومة «${duty.title}» (${duty.dutyDate} من ${duty.startTime} إلى ${duty.endTime}) لتصبح مكلفاً بها بدلاً من ${requester.fullName}.`,
                relatedEntityType: 'duty',
                relatedEntityId: duty.id,
                isRead: false,
              },
            ]);
          } else {
            await tx.insert(notifications).values({
              recipientProfileId: requester.profileId,
              type: 'swap_rejected',
              title: 'تم رفض طلب التبديل',
              body: `تم رفض طلب تبديل مداومة «${duty.title}» (${duty.dutyDate})${adminNote ? ` · ملاحظة: ${adminNote}` : ''}.`,
              relatedEntityType: 'duty_swap_request',
              relatedEntityId: swapId,
              isRead: false,
            });
          }

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: decision === 'approved' ? 'swap_approved' : 'swap_rejected',
            entityType: 'duty_swap_request',
            entityId: String(swapId),
            previousValues: {
              status: 'under_review',
              assignedStudentId: requester.id,
            },
            newValues: {
              status: decision,
              assignedStudentId: decision === 'approved' ? substitute.id : requester.id,
              adminNote,
            },
          });
        });

        res.json({
          message:
            decision === 'approved'
              ? 'تمت الموافقة على التبديل وتحديث الجدول وإشعار الطالبين.'
              : 'تم رفض طلب التبديل وإشعار الطالب.',
        });
      } catch (error) {
        console.error('Review swap error:', error);
        res.status(500).json({ error: 'تعذر مراجعة طلب التبديل.' });
      }
    }
  );

  // =========================================================
  // Phase 4: Notifications Center & Reminders
  // =========================================================
  app.get(
    '/api/admin/notifications',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const rows = await db
          .select()
          .from(notifications)
          .where(eq(notifications.recipientProfileId, req.adminContext!.profileId))
          .orderBy(desc(notifications.createdAt))
          .limit(100);
        const unreadCount = rows.filter((r) => !r.isRead).length;
        res.json({ notifications: rows, unreadCount });
      } catch (error) {
        console.error('Admin notifications error:', error);
        res.status(500).json({ error: 'تعذر تحميل الإشعارات.' });
      }
    }
  );

  app.patch(
    '/api/admin/notifications/:id/read',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف الإشعار غير صالح.' });
        return;
      }
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.recipientProfileId, req.adminContext!.profileId)
          )
        );
      res.json({ message: 'تم تعليم الإشعار كمقروء.' });
    }
  );

  app.patch(
    '/api/admin/notifications/read-all',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res) => {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.recipientProfileId, req.adminContext!.profileId));
      res.json({ message: 'تم تعليم جميع الإشعارات كمقروءة.' });
    }
  );

  app.get(
    '/api/student/notifications',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const rows = await db
          .select()
          .from(notifications)
          .where(eq(notifications.recipientProfileId, req.studentContext!.profileId))
          .orderBy(desc(notifications.createdAt))
          .limit(100);
        const unreadCount = rows.filter((r) => !r.isRead).length;
        res.json({ notifications: rows, unreadCount });
      } catch (error) {
        console.error('Student notifications error:', error);
        res.status(500).json({ error: 'تعذر تحميل الإشعارات.' });
      }
    }
  );

  app.patch(
    '/api/student/notifications/:id/read',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف الإشعار غير صالح.' });
        return;
      }
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.recipientProfileId, req.studentContext!.profileId)
          )
        );
      res.json({ message: 'تم تعليم الإشعار كمقروء.' });
    }
  );

  app.patch(
    '/api/student/notifications/read-all',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.recipientProfileId, req.studentContext!.profileId));
      res.json({ message: 'تم تعليم جميع الإشعارات كمقروءة.' });
    }
  );

  app.post('/api/admin/reminders/check', requireAdminAuth, async (_req, res) => {
    try {
      const result = await dispatchDueDutyReminders();
      res.json({
        message: `تم فحص المداومات القادمة وإرسال ${result.remindersCreated} تذكير(ات) جديدة.`,
        ...result,
      });
    } catch (error) {
      console.error('Reminders check error:', error);
      res.status(500).json({ error: 'تعذر فحص تذكيرات المداومة.' });
    }
  });

  app.get('/api/push/vapid-public-key', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const publicKey = await getVapidPublicKey();
      res.status(200).json({ publicKey });
    } catch (error) {
      if (error instanceof VapidConfigurationError) {
        console.warn(`[WebPush] VAPID config unavailable (${error.code}): ${error.message}`);
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      console.error('Get VAPID public key error:', error);
      res.status(503).json({
        error: 'خدمة الإشعارات الفورية غير متاحة حالياً بسبب نقص أو تعذر التحقق من إعدادات الخادم.',
        code: 'VAPID_UNAVAILABLE',
      });
    }
  });

  app.get(
    '/api/student/notification-preferences',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.studentContext!;
        const [preferences, systemTimeZone] = await Promise.all([
          getOrCreateStudentNotificationPreferences(ctx.studentId),
          resolveSystemTimeZone(),
        ]);
        res.json({ preferences, systemTimeZone });
      } catch (error) {
        console.error('Get student notification prefs error:', error);
        res.status(500).json({ error: 'تعذر تحميل إعدادات الإشعارات.' });
      }
    }
  );

  app.patch(
    '/api/student/notification-preferences',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.studentContext!;
        const { remind24h, remind1h, remind15m, pushEnabled } = req.body || {};
        const updated = await updateStudentNotificationPreferences(ctx.studentId, {
          remind24h,
          remind1h,
          remind15m,
          pushEnabled,
        });
        res.json({
          message: 'تم حفظ إعدادات الإشعارات وتحديث الجدولة تلقائياً.',
          preferences: updated,
        });
      } catch (error) {
        console.error('Update student notification prefs error:', error);
        res.status(500).json({ error: 'تعذر حفظ إعدادات الإشعارات.' });
      }
    }
  );

  app.post(
    '/api/student/push/subscribe',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.studentContext!;
        await getVapidPublicKey();

        const validation = validatePushSubscriptionInput({
          endpoint: req.body?.endpoint,
          p256dh: req.body?.keys?.p256dh,
          auth: req.body?.keys?.auth,
        });

        if (!validation.valid) {
          res.status(400).json({ error: validation.error });
          return;
        }

        await upsertStudentPushSubscription({
          profileId: ctx.profileId,
          studentId: ctx.studentId,
          endpoint: validation.endpoint,
          p256dh: validation.p256dh,
          auth: validation.auth,
          userAgent: String(req.headers['user-agent'] || '').slice(0, 250) || null,
        });

        await updateStudentNotificationPreferences(ctx.studentId, { pushEnabled: true });
        const preferences = await getOrCreateStudentNotificationPreferences(ctx.studentId);
        res.status(201).json({
          message: 'تم تفعيل إشعارات الهاتف / المتصفح لحسابك بنجاح.',
          preferences,
        });
      } catch (error) {
        if (error instanceof VapidConfigurationError) {
          res.status(error.statusCode).json({ error: error.message, code: error.code });
          return;
        }
        console.error('Push subscribe error:', error);
        res.status(500).json({ error: 'تعذر تفعيل إشعارات الجهاز.' });
      }
    }
  );

  app.post(
    '/api/student/push/unsubscribe',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.studentContext!;
        const endpoint = req.body?.endpoint ? String(req.body.endpoint).trim() : undefined;
        await deactivateStudentPushSubscription(ctx.profileId, endpoint);
        if (!endpoint) {
          await updateStudentNotificationPreferences(ctx.studentId, { pushEnabled: false });
        }
        const preferences = await getOrCreateStudentNotificationPreferences(ctx.studentId);
        res.json({
          message: 'تم إيقاف استقبال الإشعارات الفورية على هذا الجهاز.',
          preferences,
        });
      } catch (error) {
        console.error('Push unsubscribe error:', error);
        res.status(500).json({ error: 'تعذر إلغاء اشتراك الإشعارات.' });
      }
    }
  );

  app.post(
    '/api/student/notifications/test-push',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.studentContext!;
        const title = 'إشعار تجريبي — نظام المداومة U.G.E.M 📢';
        const body = `مرحباً ${ctx.fullName}، نظام التنبيهات داخل الموقع وإشعارات الهاتف يعملان بشكل صحيح.`;

        await db.insert(notifications).values({
          recipientProfileId: ctx.profileId,
          studentId: ctx.studentId,
          type: 'duty_reminder_test',
          title,
          body,
          relatedEntityType: 'student',
          relatedEntityId: ctx.studentId,
          isRead: false,
        });

        const [prefs, activeDevices] = await Promise.all([
          getOrCreateStudentNotificationPreferences(ctx.studentId),
          countActivePushSubscriptions(ctx.profileId),
        ]);

        let pushRes = { sent: 0, failed: 0, expiredDeactivated: 0 };
        let pushErrorMessage: string | undefined;

        if (prefs.pushEnabled && activeDevices > 0) {
          try {
            pushRes = await sendPushToProfile(ctx.profileId, {
              title,
              body,
              url: '/student/notifications',
              tag: `ugem-test-${ctx.profileId}-${Date.now()}`,
              allowDuplicates: true,
            });
          } catch (pushErr) {
            if (pushErr instanceof VapidConfigurationError) {
              pushErrorMessage = pushErr.message;
            } else {
              pushErrorMessage = 'تعذر إرسال إشعار Push إلى الجهاز المسجل.';
            }
          }
        }

        const message =
          pushRes.sent > 0
            ? `تم إرسال الإشعار التجريبي داخل الموقع وإلى ${pushRes.sent} جهاز(أجهزة) بنجاح.`
            : pushErrorMessage
            ? `تم حفظ الإشعار داخل الموقع، لكن تعذر إرساله للجهاز: ${pushErrorMessage}`
            : activeDevices === 0
            ? 'تم إرسال الإشعار داخل الموقع. فعّل «تفعيل إشعارات الهاتف / المتصفح» ليصل الإشعار والجهاز خارج التطبيق.'
            : !prefs.pushEnabled
            ? 'تم إرسال الإشعار داخل الموقع (إشعارات Push معطلة في تفضيلاتك).'
            : 'تم إرسال الإشعار داخل الموقع، لكن لم ينجح التوصيل للجهاز المسجل (تم تنظيف الاشتراكات المنتهية إن وجدت).';

        res.json({
          message,
          pushSent: pushRes.sent,
          pushFailed: pushRes.failed,
          expiredDeactivated: pushRes.expiredDeactivated,
          activeDevices,
        });
      } catch (error) {
        console.error('Test push notification error:', error);
        res.status(500).json({ error: 'تعذر إرسال الإشعار التجريبي.' });
      }
    }
  );

  // =========================================================
  // Phase 5: Public Announcements
  // =========================================================
  app.get('/api/announcements', async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: announcements.id,
          title: announcements.title,
          content: announcements.content,
          publishedAt: announcements.publishedAt,
          authorName: administrators.fullName,
        })
        .from(announcements)
        .leftJoin(administrators, eq(announcements.authorAdminId, administrators.id))
        .where(eq(announcements.isPublished, true))
        .orderBy(desc(announcements.publishedAt))
        .limit(30);

      res.json({ announcements: rows });
    } catch (error) {
      console.error('Public announcements error:', error);
      res.status(500).json({ error: 'تعذر تحميل الإعلانات.' });
    }
  });

  app.get('/api/student/announcements', requireStudentAuth, async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: announcements.id,
          title: announcements.title,
          content: announcements.content,
          publishedAt: announcements.publishedAt,
          authorName: administrators.fullName,
        })
        .from(announcements)
        .leftJoin(administrators, eq(announcements.authorAdminId, administrators.id))
        .where(eq(announcements.isPublished, true))
        .orderBy(desc(announcements.publishedAt));

      res.json({ announcements: rows });
    } catch (error) {
      console.error('Student announcements error:', error);
      res.status(500).json({ error: 'تعذر تحميل الإعلانات.' });
    }
  });

  app.get(
    '/api/admin/announcements',
    requireAdminAuth,
    requirePermission('publish_announcements'),
    async (_req, res) => {
      try {
        const rows = await db
          .select({
            id: announcements.id,
            title: announcements.title,
            content: announcements.content,
            isPublished: announcements.isPublished,
            publishedAt: announcements.publishedAt,
            updatedAt: announcements.updatedAt,
            authorName: administrators.fullName,
          })
          .from(announcements)
          .leftJoin(administrators, eq(announcements.authorAdminId, administrators.id))
          .orderBy(desc(announcements.publishedAt));

        res.json({ announcements: rows });
      } catch (error) {
        console.error('Admin list announcements error:', error);
        res.status(500).json({ error: 'تعذر تحميل قائمة الإعلانات.' });
      }
    }
  );

  app.post(
    '/api/admin/announcements',
    requireAdminAuth,
    requirePermission('publish_announcements'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const title = String(req.body?.title || '').trim();
        const content = String(req.body?.content || '').trim();
        const isPublished =
          typeof req.body?.isPublished === 'boolean' ? req.body.isPublished : true;

        if (title.length < 3) {
          res.status(400).json({ error: 'يرجى كتابة عنوان واضح للإعلان (3 أحرف على الأقل).' });
          return;
        }
        if (content.length < 5) {
          res.status(400).json({ error: 'يرجى كتابة محتوى الإعلان.' });
          return;
        }

        const created = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(announcements)
            .values({
              title,
              content,
              isPublished,
              authorAdminId: req.adminContext!.adminId,
            })
            .returning();

          if (isPublished) {
            const activeStudents = await tx
              .select({ profileId: students.profileId })
              .from(students)
              .where(eq(students.isActive, true));

            if (activeStudents.length > 0) {
              await tx.insert(notifications).values(
                activeStudents.map((s) => ({
                  recipientProfileId: s.profileId,
                  type: 'announcement_published',
                  title: 'إعلان جديد من الاتحاد',
                  body: title,
                  relatedEntityType: 'announcement',
                  relatedEntityId: row.id,
                  isRead: false,
                }))
              );
            }
          }

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'announcement_created',
            entityType: 'announcement',
            entityId: String(row.id),
            previousValues: null,
            newValues: { title, isPublished },
          });

          return row;
        });

        res.status(201).json({
          message: isPublished
            ? 'تم نشر الإعلان وإشعار جميع الطلبة النشطين بنجاح.'
            : 'تم حفظ الإعلان كمسودة بنجاح.',
          announcement: created,
        });
      } catch (error) {
        console.error('Create announcement error:', error);
        res.status(500).json({ error: 'تعذر حفظ الإعلان.' });
      }
    }
  );

  app.patch(
    '/api/admin/announcements/:id',
    requireAdminAuth,
    requirePermission('publish_announcements'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'معرف الإعلان غير صالح.' });
          return;
        }

        const [existing] = await db.select().from(announcements).where(eq(announcements.id, id));
        if (!existing) {
          res.status(404).json({ error: 'الإعلان غير موجود.' });
          return;
        }

        const nextTitle =
          typeof req.body?.title === 'string' && req.body.title.trim().length >= 3
            ? req.body.title.trim()
            : existing.title;
        const nextContent =
          typeof req.body?.content === 'string' && req.body.content.trim().length >= 5
            ? req.body.content.trim()
            : existing.content;
        const nextPublished =
          typeof req.body?.isPublished === 'boolean'
            ? req.body.isPublished
            : existing.isPublished;

        const now = new Date();
        await db.transaction(async (tx) => {
          await tx
            .update(announcements)
            .set({
              title: nextTitle,
              content: nextContent,
              isPublished: nextPublished,
              publishedAt: !existing.isPublished && nextPublished ? now : existing.publishedAt,
              updatedAt: now,
            })
            .where(eq(announcements.id, id));

          if (!existing.isPublished && nextPublished) {
            const activeStudents = await tx
              .select({ profileId: students.profileId })
              .from(students)
              .where(eq(students.isActive, true));

            if (activeStudents.length > 0) {
              await tx.insert(notifications).values(
                activeStudents.map((s) => ({
                  recipientProfileId: s.profileId,
                  type: 'announcement_published',
                  title: 'إعلان جديد من الاتحاد',
                  body: nextTitle,
                  relatedEntityType: 'announcement',
                  relatedEntityId: id,
                  isRead: false,
                }))
              );
            }
          }

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'announcement_updated',
            entityType: 'announcement',
            entityId: String(id),
            previousValues: {
              title: existing.title,
              isPublished: existing.isPublished,
            },
            newValues: {
              title: nextTitle,
              isPublished: nextPublished,
            },
          });
        });

        res.json({ message: 'تم تحديث الإعلان بنجاح.' });
      } catch (error) {
        console.error('Update announcement error:', error);
        res.status(500).json({ error: 'تعذر تحديث الإعلان.' });
      }
    }
  );

  app.delete(
    '/api/admin/announcements/:id',
    requireAdminAuth,
    requirePermission('publish_announcements'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'معرف الإعلان غير صالح.' });
          return;
        }

        const [existing] = await db.select().from(announcements).where(eq(announcements.id, id));
        if (!existing) {
          res.status(404).json({ error: 'الإعلان غير موجود.' });
          return;
        }

        await db.transaction(async (tx) => {
          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'announcement_deleted',
            entityType: 'announcement',
            entityId: String(id),
            previousValues: { title: existing.title },
            newValues: null,
          });

          await tx.delete(announcements).where(eq(announcements.id, id));
        });

        res.json({ message: 'تم حذف الإعلان بنجاح.' });
      } catch (error) {
        console.error('Delete announcement error:', error);
        res.status(500).json({ error: 'تعذر حذف الإعلان.' });
      }
    }
  );

  // =========================================================
  // Phase 5: Internal Messaging (Strict Ownership & Scopes)
  // =========================================================
  app.get(
    '/api/admin/messages/recipients',
    requireAdminAuth,
    requirePermission('manage_messages'),
    async (_req, res) => {
      try {
        const activeStudents = await db
          .select({
            id: students.id,
            profileId: students.profileId,
            fullName: students.fullName,
            universityId: students.universityId,
            faculty: students.faculty,
            academicLevel: students.academicLevel,
          })
          .from(students)
          .where(eq(students.isActive, true))
          .orderBy(students.fullName);

        const faculties = Array.from(new Set(activeStudents.map((s) => s.faculty))).sort();
        const academicLevels = Array.from(
          new Set(activeStudents.map((s) => s.academicLevel))
        ).sort();

        res.json({ students: activeStudents, faculties, academicLevels });
      } catch (error) {
        console.error('Message recipients error:', error);
        res.status(500).json({ error: 'تعذر تحميل قائمة المستلمين.' });
      }
    }
  );

  app.get(
    '/api/admin/messages',
    requireAdminAuth,
    requirePermission('manage_messages'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.adminContext!;
        const allProfiles = await db
          .select({
            id: profiles.id,
            fullName: profiles.fullName,
            userType: profiles.userType,
          })
          .from(profiles);
        const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

        const inboxRows = await db
          .select()
          .from(messages)
          .where(
            or(
              eq(messages.recipientProfileId, ctx.profileId),
              and(eq(messages.audienceScope, 'to_admin'), isNull(messages.recipientProfileId))
            )
          )
          .orderBy(desc(messages.createdAt))
          .limit(100);

        const sentRows = await db
          .select()
          .from(messages)
          .where(eq(messages.senderProfileId, ctx.profileId))
          .orderBy(desc(messages.createdAt))
          .limit(100);

        res.json({
          inbox: inboxRows.map((m) => ({
            ...m,
            senderName: profileMap.get(m.senderProfileId)?.fullName || 'طالب',
          })),
          sent: sentRows.map((m) => ({
            ...m,
            recipientName: m.recipientProfileId
              ? profileMap.get(m.recipientProfileId)?.fullName || 'مستلم'
              : 'مجموعة / الكل',
          })),
        });
      } catch (error) {
        console.error('Admin messages list error:', error);
        res.status(500).json({ error: 'تعذر تحميل الرسائل.' });
      }
    }
  );

  app.post(
    '/api/admin/messages',
    requireAdminAuth,
    requirePermission('manage_messages'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const ctx = req.adminContext!;
        const mode = String(req.body?.mode || 'direct'); // 'direct' | 'group' | 'all_students'
        const subject = String(req.body?.subject || '').trim();
        const body = String(req.body?.body || '').trim();

        if (subject.length < 2) {
          res.status(400).json({ error: 'يرجى كتابة موضوع الرسالة.' });
          return;
        }
        if (body.length < 3) {
          res.status(400).json({ error: 'يرجى كتابة نص الرسالة.' });
          return;
        }

        let targetRecipients: Array<{ profileId: number; fullName: string }> = [];
        let audienceScope: 'direct' | 'group' | 'all_students' = 'direct';

        if (mode === 'direct') {
          const recipientProfileId = Number(req.body?.recipientProfileId);
          if (!Number.isInteger(recipientProfileId) || recipientProfileId <= 0) {
            res.status(400).json({ error: 'يرجى اختيار الطالب المستلم.' });
            return;
          }
          const [target] = await db
            .select({ profileId: students.profileId, fullName: students.fullName })
            .from(students)
            .where(and(eq(students.profileId, recipientProfileId), eq(students.isActive, true)));

          if (!target) {
            res.status(404).json({ error: 'الطالب المستلم غير موجود أو حسابه معطّل.' });
            return;
          }
          targetRecipients = [target];
          audienceScope = 'direct';
        } else if (mode === 'group') {
          const faculty = String(req.body?.faculty || '').trim();
          const academicLevel = String(req.body?.academicLevel || '').trim();
          if (!faculty && !academicLevel) {
            res.status(400).json({ error: 'يرجى تحديد الكلية أو المستوى الدراسي للمجموعة.' });
            return;
          }
          const groupConditions = [eq(students.isActive, true)];
          if (faculty) groupConditions.push(eq(students.faculty, faculty));
          if (academicLevel) groupConditions.push(eq(students.academicLevel, academicLevel));

          targetRecipients = await db
            .select({ profileId: students.profileId, fullName: students.fullName })
            .from(students)
            .where(and(...groupConditions));

          if (targetRecipients.length === 0) {
            res.status(400).json({ error: 'لا يوجد طلبة نشطون يطابقون معايير المجموعة المحددة.' });
            return;
          }
          audienceScope = 'group';
        } else if (mode === 'all_students') {
          targetRecipients = await db
            .select({ profileId: students.profileId, fullName: students.fullName })
            .from(students)
            .where(eq(students.isActive, true));

          if (targetRecipients.length === 0) {
            res.status(400).json({ error: 'لا يوجد طلبة نشطون مسجلون لإرسال الرسالة إليهم.' });
            return;
          }
          audienceScope = 'all_students';
        } else {
          res.status(400).json({ error: 'نطاق الإرسال غير صالح.' });
          return;
        }

        await db.transaction(async (tx) => {
          const inserted = await tx
            .insert(messages)
            .values(
              targetRecipients.map((r) => ({
                senderProfileId: ctx.profileId,
                recipientProfileId: r.profileId,
                audienceScope,
                subject,
                body,
                isRead: false,
              }))
            )
            .returning({ id: messages.id });

          await tx.insert(notifications).values(
            targetRecipients.map((r, idx) => ({
              recipientProfileId: r.profileId,
              type: 'new_message',
              title: 'رسالة إدارية جديدة',
              body: `${subject} — من ${ctx.fullName}`,
              relatedEntityType: 'message',
              relatedEntityId: inserted[idx]?.id ?? null,
              isRead: false,
            }))
          );

          await tx.insert(auditLogs).values({
            actorProfileId: ctx.profileId,
            actorName: ctx.fullName,
            actionType: 'admin_message_sent',
            entityType: 'message',
            entityId: String(inserted[0]?.id || 0),
            previousValues: null,
            newValues: {
              audienceScope,
              recipientCount: targetRecipients.length,
              subject,
            },
          });
        });

        res.status(201).json({
          message: `تم إرسال الرسالة بنجاح إلى ${targetRecipients.length} مستلم(ين).`,
        });
      } catch (error) {
        console.error('Admin send message error:', error);
        res.status(500).json({ error: 'تعذر إرسال الرسالة.' });
      }
    }
  );

  app.patch(
    '/api/admin/messages/:id/read',
    requireAdminAuth,
    requirePermission('manage_messages'),
    async (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف الرسالة غير صالح.' });
        return;
      }
      await db
        .update(messages)
        .set({ isRead: true })
        .where(
          and(
            eq(messages.id, id),
            or(
              eq(messages.recipientProfileId, req.adminContext!.profileId),
              and(eq(messages.audienceScope, 'to_admin'), isNull(messages.recipientProfileId))
            )
          )
        );
      res.json({ message: 'تم تعليم الرسالة كمقروءة.' });
    }
  );

  app.get('/api/student/messages', requireStudentAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.studentContext!;
      const rows = await db
        .select()
        .from(messages)
        .where(
          or(
            eq(messages.recipientProfileId, ctx.profileId),
            eq(messages.senderProfileId, ctx.profileId)
          )
        )
        .orderBy(desc(messages.createdAt))
        .limit(100);

      const senderIds = Array.from(new Set(rows.map((r) => r.senderProfileId)));
      const senderProfiles =
        senderIds.length > 0
          ? await db
              .select({ id: profiles.id, fullName: profiles.fullName, userType: profiles.userType })
              .from(profiles)
              .where(inArray(profiles.id, senderIds))
          : [];
      const senderMap = new Map(senderProfiles.map((p) => [p.id, p]));

      const inbox = rows
        .filter((r) => r.recipientProfileId === ctx.profileId)
        .map((r) => ({
          ...r,
          senderName: senderMap.get(r.senderProfileId)?.fullName || 'إدارة الاتحاد',
        }));

      const sent = rows
        .filter((r) => r.senderProfileId === ctx.profileId)
        .map((r) => ({
          ...r,
          recipientName: 'إدارة الاتحاد',
        }));

      res.json({ inbox, sent });
    } catch (error) {
      console.error('Student messages error:', error);
      res.status(500).json({ error: 'تعذر تحميل الرسائل.' });
    }
  });

  app.post('/api/student/messages', requireStudentAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.studentContext!;
      const subject = String(req.body?.subject || '').trim();
      const body = String(req.body?.body || '').trim();

      if (subject.length < 2) {
        res.status(400).json({ error: 'يرجى كتابة موضوع الرسالة.' });
        return;
      }
      if (body.length < 3) {
        res.status(400).json({ error: 'يرجى كتابة محتوى الرسالة.' });
        return;
      }

      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(messages)
          .values({
            senderProfileId: ctx.profileId,
            recipientProfileId: null,
            audienceScope: 'to_admin',
            subject,
            body,
            isRead: false,
          })
          .returning();

        await tx.insert(auditLogs).values({
          actorProfileId: ctx.profileId,
          actorName: ctx.fullName,
          actionType: 'student_message_sent',
          entityType: 'message',
          entityId: String(row.id),
          previousValues: null,
          newValues: { subject, audienceScope: 'to_admin' },
        });

        return row;
      });

      await notifyActiveAdmins({
        type: 'student_message',
        title: 'رسالة جديدة من طالب',
        body: `أرسل الطالب ${ctx.fullName} رسالة بعنوان «${subject}».`,
        relatedEntityType: 'message',
        relatedEntityId: created.id,
      });

      res.status(201).json({
        message: 'تم إرسال رسالتك إلى إدارة الاتحاد بنجاح.',
        sentMessage: created,
      });
    } catch (error) {
      console.error('Student send message error:', error);
      res.status(500).json({ error: 'تعذر إرسال الرسالة.' });
    }
  });

  app.patch(
    '/api/student/messages/:id/read',
    requireStudentAuth,
    async (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف الرسالة غير صالح.' });
        return;
      }
      await db
        .update(messages)
        .set({ isRead: true })
        .where(
          and(eq(messages.id, id), eq(messages.recipientProfileId, req.studentContext!.profileId))
        );
      res.json({ message: 'تم تعليم الرسالة كمقروءة.' });
    }
  );

  // =========================================================
  // Phase 5: Digital Student Card & QR Verification (No Phone in QR)
  // =========================================================
  app.get('/api/student/card', requireStudentAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.studentContext!;
      let [card] = await db
        .select()
        .from(studentCards)
        .where(eq(studentCards.studentId, ctx.studentId));

      if (!card) {
        const verificationToken = crypto.randomBytes(24).toString('hex');
        const [createdCard] = await db
          .insert(studentCards)
          .values({
            studentId: ctx.studentId,
            verificationToken,
            isRevoked: false,
          })
          .returning();
        card = createdCard;
      }

      const [studentRow] = await db
        .select({
          isActive: students.isActive,
          registeredAt: students.registeredAt,
        })
        .from(students)
        .where(eq(students.id, ctx.studentId));

      res.json({
        card: {
          fullName: ctx.fullName,
          universityId: ctx.universityId,
          faculty: FIXED_STUDENT_FACULTY,
          major: ctx.major,
          academicLevel: ctx.academicLevel,
          isActive: studentRow?.isActive ?? true,
          registeredAt: studentRow?.registeredAt ?? card.issuedAt,
          verificationToken: card.verificationToken,
          issuedAt: card.issuedAt,
          isRevoked: card.isRevoked,
        },
      });
    } catch (error) {
      console.error('Student card fetch error:', error);
      res.status(500).json({ error: 'تعذر تحميل البطاقة الرقمية للطالب.' });
    }
  });

  app.get('/api/student/card/pdf', requireStudentAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.studentContext!;
      let [card] = await db
        .select()
        .from(studentCards)
        .where(eq(studentCards.studentId, ctx.studentId));

      if (!card) {
        const verificationToken = crypto.randomBytes(24).toString('hex');
        const [createdCard] = await db
          .insert(studentCards)
          .values({
            studentId: ctx.studentId,
            verificationToken,
            isRevoked: false,
          })
          .returning();
        card = createdCard;
      }

      const [studentRow] = await db
        .select({
          isActive: students.isActive,
        })
        .from(students)
        .where(eq(students.id, ctx.studentId));

      const baseUrl =
        process.env['APP_URL']?.trim() || `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
      const verifyUrl = `${baseUrl.replace(/\/$/, '')}/verify-card/${card.verificationToken}`;

      const pdfBuffer = await generateStudentCardPdfBuffer({
        fullName: ctx.fullName,
        universityId: ctx.universityId,
        major: ctx.major,
        academicLevel: ctx.academicLevel,
        isActive: studentRow?.isActive ?? true,
        isRevoked: card.isRevoked,
        issuedAt: card.issuedAt,
        verificationToken: card.verificationToken,
        verifyUrl,
      });

      const safeFileId = ctx.universityId.replace(/[^a-zA-Z0-9_-]/g, '') || String(ctx.studentId);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="ugem-student-card-${safeFileId}.pdf"`
      );
      res.send(pdfBuffer);
    } catch (error) {
      console.error('Student card PDF error:', error);
      res.status(500).json({ error: 'تعذر تصدير البطاقة الرقمية بصيغة PDF.' });
    }
  });

  app.patch(
    '/api/admin/students/:id/card',
    requireAdminAuth,
    requirePermission('edit_students'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const studentId = Number(req.params.id);
        if (!Number.isInteger(studentId) || studentId <= 0) {
          res.status(400).json({ error: 'معرف الطالب غير صالح.' });
          return;
        }

        const [student] = await db.select().from(students).where(eq(students.id, studentId));
        if (!student) {
          res.status(404).json({ error: 'الطالب غير موجود.' });
          return;
        }

        const action = String(req.body?.action || ''); // 'revoke' | 'restore' | 'reissue'
        if (!['revoke', 'restore', 'reissue'].includes(action)) {
          res.status(400).json({ error: 'الإجراء المطلوب على البطاقة غير صالح.' });
          return;
        }

        const [existingCard] = await db
          .select()
          .from(studentCards)
          .where(eq(studentCards.studentId, studentId));

        const now = new Date();
        const nextToken =
          action === 'reissue' || !existingCard
            ? crypto.randomBytes(24).toString('hex')
            : existingCard.verificationToken;
        const nextRevoked = action === 'revoke';

        await db.transaction(async (tx) => {
          if (!existingCard) {
            await tx.insert(studentCards).values({
              studentId,
              verificationToken: nextToken,
              isRevoked: nextRevoked,
              issuedAt: now,
            });
          } else {
            await tx
              .update(studentCards)
              .set({
                verificationToken: nextToken,
                isRevoked: nextRevoked,
                issuedAt: action === 'reissue' ? now : existingCard.issuedAt,
              })
              .where(eq(studentCards.id, existingCard.id));
          }

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: `student_card_${action}`,
            entityType: 'student_card',
            entityId: String(studentId),
            previousValues: existingCard ? { isRevoked: existingCard.isRevoked } : null,
            newValues: { isRevoked: nextRevoked, reissued: action === 'reissue' },
          });
        });

        res.json({
          message:
            action === 'revoke'
              ? 'تم إبطال بطاقة الطالب بنجاح.'
              : action === 'restore'
              ? 'تمت إعادة تفعيل بطاقة الطالب بنجاح.'
              : 'تم إصدار رمز تحقق جديد لبطاقة الطالب.',
        });
      } catch (error) {
        console.error('Admin update student card error:', error);
        res.status(500).json({ error: 'تعذر تحديث حالة بطاقة الطالب.' });
      }
    }
  );

  // Public QR verification endpoint — explicitly excludes phone number and sensitive info
  app.get('/api/verify-card/:token', async (req, res) => {
    try {
      const token = String(req.params.token || '').trim();
      if (!/^[a-f0-9]{24,96}$/i.test(token)) {
        res.status(404).json({ valid: false, error: 'رمز التحقق غير صالح.' });
        return;
      }

      const [row] = await db
        .select({
          isRevoked: studentCards.isRevoked,
          issuedAt: studentCards.issuedAt,
          fullName: students.fullName,
          universityId: students.universityId,
          faculty: students.faculty,
          major: students.major,
          academicLevel: students.academicLevel,
          isActive: students.isActive,
        })
        .from(studentCards)
        .innerJoin(students, eq(studentCards.studentId, students.id))
        .where(eq(studentCards.verificationToken, token));

      if (!row) {
        res.status(404).json({ valid: false, error: 'لم يتم العثور على بطاقة مطابقة لهذا الرمز.' });
        return;
      }

      const valid = !row.isRevoked && row.isActive;
      res.json({
        valid,
        status: row.isRevoked
          ? 'revoked'
          : !row.isActive
          ? 'student_disabled'
          : 'active',
        student: {
          fullName: row.fullName,
          universityId: row.universityId,
          faculty: FIXED_STUDENT_FACULTY,
          major: row.major,
          academicLevel: row.academicLevel,
          issuedAt: row.issuedAt,
        },
      });
    } catch (error) {
      console.error('Verify card error:', error);
      res.status(500).json({ valid: false, error: 'تعذر التحقق من البطاقة حالياً.' });
    }
  });

  // =========================================================
  // Phase 6: Reports, Arabic PDF Export & Real DB Analytics
  // =========================================================
  app.get(
    '/api/admin/reports/catalog',
    requireAdminAuth,
    requirePermission('view_reports'),
    async (_req, res) => {
      try {
        const studentList = await db
          .select({
            id: students.id,
            fullName: students.fullName,
            universityId: students.universityId,
          })
          .from(students)
          .orderBy(students.fullName);

        res.json({
          reports: REPORT_CATALOG,
          students: studentList,
        });
      } catch (error) {
        console.error('Reports catalog error:', error);
        res.status(500).json({ error: 'تعذر تحميل قائمة التقارير.' });
      }
    }
  );

  app.get(
    '/api/admin/reports/:type',
    requireAdminAuth,
    requirePermission('view_reports'),
    async (req, res) => {
      try {
        const reportType = String(req.params.type || '').trim();
        if (!isValidReportType(reportType)) {
          res.status(400).json({ error: 'نوع التقرير المطلوب غير معروف.' });
          return;
        }

        const from = String(req.query.from || '').trim();
        const to = String(req.query.to || '').trim();
        const studentIdRaw = Number(req.query.studentId);
        const studentId =
          Number.isInteger(studentIdRaw) && studentIdRaw > 0 ? studentIdRaw : undefined;

        const [report, analytics] = await Promise.all([
          generateReportData(reportType, { from, to, studentId }),
          getReportAnalytics(from, to),
        ]);

        res.json({ report, analytics });
      } catch (error) {
        console.error('Generate report error:', error);
        res.status(500).json({ error: 'تعذر إعداد التقرير المطلوب.' });
      }
    }
  );

  app.get(
    '/api/admin/reports/:type/pdf',
    requireAdminAuth,
    requirePermission('export_reports'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const reportType = String(req.params.type || '').trim();
        if (!isValidReportType(reportType)) {
          res.status(400).json({ error: 'نوع التقرير المطلوب غير معروف.' });
          return;
        }

        const from = String(req.query.from || '').trim();
        const to = String(req.query.to || '').trim();
        const studentIdRaw = Number(req.query.studentId);
        const studentId =
          Number.isInteger(studentIdRaw) && studentIdRaw > 0 ? studentIdRaw : undefined;

        const report = await generateReportData(reportType, { from, to, studentId });
        const pdfBuffer = await generateReportPdfBuffer(report);

        await db.insert(auditLogs).values({
          actorProfileId: req.adminContext!.profileId,
          actorName: req.adminContext!.fullName,
          actionType: 'report_pdf_exported',
          entityType: 'report',
          entityId: reportType,
          previousValues: null,
          newValues: { from: report.filters.from, to: report.filters.to, rows: report.rows.length },
        });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="ugem-report-${reportType}.pdf"`
        );
        res.send(pdfBuffer);
      } catch (error) {
        console.error('Export PDF error:', error);
        res.status(500).json({ error: 'تعذر تصدير التقرير بصيغة PDF.' });
      }
    }
  );

  // =========================================================
  // Phase 6: Global Advanced Search
  // =========================================================
  app.get('/api/admin/search', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.adminContext!;
      const q = String(req.query.q || '').trim();
      if (q.length < 2) {
        res.json({
          query: q,
          students: [],
          duties: [],
          excuses: [],
          swaps: [],
          announcements: [],
        });
        return;
      }

      const pattern = `%${q}%`;
      const canStudents = ctx.isSuperAdmin || ctx.permissions.includes('manage_students');
      const canExcuses = ctx.isSuperAdmin || ctx.permissions.includes('review_excuses');
      const canSwaps = ctx.isSuperAdmin || ctx.permissions.includes('review_swaps');
      const canAnnouncements =
        ctx.isSuperAdmin || ctx.permissions.includes('publish_announcements');

      const [studentHits, dutyHits, excuseHits, swapHits, announcementHits] = await Promise.all([
        canStudents
          ? db
              .select({
                id: students.id,
                fullName: students.fullName,
                universityId: students.universityId,
                faculty: students.faculty,
                major: students.major,
                isActive: students.isActive,
              })
              .from(students)
              .where(
                or(
                  ilike(students.fullName, pattern),
                  ilike(students.universityId, pattern),
                  ilike(students.faculty, pattern),
                  ilike(students.major, pattern),
                  ilike(students.phone, pattern)
                )
              )
              .limit(20)
          : Promise.resolve([]),
        db
          .select({
            id: duties.id,
            title: duties.title,
            dutyDate: duties.dutyDate,
            weekdayAr: duties.weekdayAr,
            startTime: duties.startTime,
            endTime: duties.endTime,
            status: duties.status,
          })
          .from(duties)
          .where(or(ilike(duties.title, pattern), ilike(duties.dutyDate, pattern)))
          .orderBy(desc(duties.dutyDate))
          .limit(20),
        canExcuses
          ? db
              .select({
                id: excuses.id,
                dutyId: excuses.dutyId,
                dutyTitle: duties.title,
                dutyDate: duties.dutyDate,
                studentName: students.fullName,
                reason: excuses.reason,
                status: excuses.status,
              })
              .from(excuses)
              .innerJoin(duties, eq(excuses.dutyId, duties.id))
              .innerJoin(students, eq(excuses.studentId, students.id))
              .where(
                or(
                  ilike(excuses.reason, pattern),
                  ilike(students.fullName, pattern),
                  ilike(duties.title, pattern)
                )
              )
              .orderBy(desc(excuses.submittedAt))
              .limit(20)
          : Promise.resolve([]),
        canSwaps
          ? db
              .select({
                id: dutySwapRequests.id,
                dutyTitle: duties.title,
                dutyDate: duties.dutyDate,
                reason: dutySwapRequests.reason,
                status: dutySwapRequests.status,
              })
              .from(dutySwapRequests)
              .innerJoin(duties, eq(dutySwapRequests.dutyId, duties.id))
              .where(or(ilike(dutySwapRequests.reason, pattern), ilike(duties.title, pattern)))
              .orderBy(desc(dutySwapRequests.requestedAt))
              .limit(20)
          : Promise.resolve([]),
        canAnnouncements
          ? db
              .select({
                id: announcements.id,
                title: announcements.title,
                content: announcements.content,
                isPublished: announcements.isPublished,
                publishedAt: announcements.publishedAt,
              })
              .from(announcements)
              .where(or(ilike(announcements.title, pattern), ilike(announcements.content, pattern)))
              .orderBy(desc(announcements.publishedAt))
              .limit(15)
          : Promise.resolve([]),
      ]);

      res.json({
        query: q,
        students: studentHits,
        duties: dutyHits,
        excuses: excuseHits,
        swaps: swapHits,
        announcements: announcementHits,
      });
    } catch (error) {
      console.error('Admin search error:', error);
      res.status(500).json({ error: 'تعذر تنفيذ البحث المتقدم.' });
    }
  });

  // =========================================================
  // Phase 6: Read-Only Audit Logs Viewer
  // =========================================================
  app.get('/api/admin/audit-logs', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.adminContext!;
      if (!ctx.isSuperAdmin && !ctx.permissions.includes('view_reports')) {
        res.status(403).json({ error: 'لا تملك صلاحية استعراض سجل النشاطات.' });
        return;
      }

      const q = String(req.query.q || '').trim();
      const entityType = String(req.query.entityType || '').trim();
      const from = String(req.query.from || '').trim();
      const to = String(req.query.to || '').trim();

      const conds = [];
      if (q) {
        const pattern = `%${q}%`;
        conds.push(
          or(
            ilike(auditLogs.actorName, pattern),
            ilike(auditLogs.actionType, pattern),
            ilike(auditLogs.entityType, pattern),
            ilike(auditLogs.entityId, pattern)
          )
        );
      }
      if (entityType) {
        conds.push(eq(auditLogs.entityType, entityType));
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
        conds.push(gte(auditLogs.createdAt, new Date(`${from}T00:00:00.000Z`)));
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
        conds.push(lte(auditLogs.createdAt, new Date(`${to}T23:59:59.999Z`)));
      }

      const rows = await db
        .select()
        .from(auditLogs)
        .where(conds.length > 0 ? and(...conds) : undefined)
        .orderBy(desc(auditLogs.createdAt))
        .limit(200);

      res.json({
        logs: rows.map((row) => ({
          ...row,
          actionLabelAr: AUDIT_ACTION_AR[row.actionType] || row.actionType,
        })),
      });
    } catch (error) {
      console.error('Audit logs list error:', error);
      res.status(500).json({ error: 'تعذر تحميل سجل النشاطات.' });
    }
  });

  // =========================================================
  // Phase 6: Backup & Restore (Super Admin Only)
  // =========================================================
  app.get(
    '/api/admin/backup/export',
    requireAdminAuth,
    requireSuperAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const snapshot = await exportFullBackupSnapshot(req.adminContext!.email);

        await db.insert(auditLogs).values({
          actorProfileId: req.adminContext!.profileId,
          actorName: req.adminContext!.fullName,
          actionType: 'backup_exported',
          entityType: 'backup',
          entityId: snapshot.exportedAt,
          previousValues: null,
          newValues: {
            studentsCount: snapshot.tables.students.length,
            dutiesCount: snapshot.tables.duties.length,
          },
        });

        const filenameDate = snapshot.exportedAt.slice(0, 10);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="ugem-backup-${filenameDate}.json"`
        );
        res.send(JSON.stringify(snapshot, null, 2));
      } catch (error) {
        console.error('Backup export error:', error);
        res.status(500).json({ error: 'تعذر تصدير النسخة الاحتياطية.' });
      }
    }
  );

  app.post(
    '/api/admin/backup/restore',
    requireAdminAuth,
    requireSuperAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const confirmText = String(req.body?.confirmText || '').trim();
        if (confirmText !== 'استعادة النسخة الاحتياطية') {
          res.status(400).json({
            error: 'يرجى كتابة عبارة التأكيد «استعادة النسخة الاحتياطية» للمتابعة.',
          });
          return;
        }

        const validation = validateBackupPayload(req.body?.snapshot);
        if (!validation.valid || !validation.snapshot) {
          res.status(400).json({ error: validation.error || 'ملف النسخة الاحتياطية غير صالح.' });
          return;
        }

        const restoredSummary = await restoreBackupSnapshot(
          validation.snapshot,
          req.adminContext!.profileId,
          req.adminContext!.fullName
        );

        res.json({
          message: 'تمت استعادة النسخة الاحتياطية بنجاح وتوثيق العملية في سجل النشاطات.',
          restored: restoredSummary,
        });
      } catch (error) {
        console.error('Backup restore error:', error);
        res.status(500).json({
          error: 'فشلت عملية استعادة النسخة الاحتياطية ولم يطرأ أي تعديل جزئي على البيانات.',
        });
      }
    }
  );

  // =========================================================
  // Phase 6: System Settings (Super Admin Only)
  // =========================================================
  app.get(
    '/api/admin/settings',
    requireAdminAuth,
    requireSuperAdmin,
    async (_req, res) => {
      try {
        await ensureDefaultSystemSettings();
        const rows = await db.select().from(systemSettings).orderBy(systemSettings.id);
        res.json({ settings: rows });
      } catch (error) {
        console.error('Get system settings error:', error);
        res.status(500).json({ error: 'تعذر تحميل إعدادات النظام.' });
      }
    }
  );

  app.put(
    '/api/admin/settings',
    requireAdminAuth,
    requireSuperAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        await ensureDefaultSystemSettings();
        const incoming = Array.isArray(req.body?.settings) ? req.body.settings : [];
        if (incoming.length === 0) {
          res.status(400).json({ error: 'لم يتم إرسال أي إعدادات للتحديث.' });
          return;
        }

        const updates: Array<{ settingKey: string; settingValue: string }> = [];
        for (const item of incoming) {
          const key = String(item?.settingKey || '').trim();
          const val = String(item?.settingValue ?? '').trim();
          if (!key) continue;

          if (key === 'duty_reminder_hours_before') {
            const hrs = Number(val);
            if (!Number.isInteger(hrs) || hrs < 1 || hrs > 72) {
              res.status(400).json({
                error: 'ساعات التذكير المسبق يجب أن تكون عدداً صحيحاً بين 1 و 72.',
              });
              return;
            }
          }
          if (
            (key === 'default_duty_start_time' || key === 'default_duty_end_time') &&
            !isValidTimeHHMM(val)
          ) {
            res.status(400).json({ error: 'صيغة الوقت الافتراضي يجب أن تكون HH:MM.' });
            return;
          }
          if (
            key === 'allow_student_self_registration' &&
            val !== 'true' &&
            val !== 'false'
          ) {
            res.status(400).json({ error: 'قيمة السماح بالتسجيل الذاتي غير صالحة.' });
            return;
          }
          if (key === 'organization_name_ar' && val.length < 3) {
            res.status(400).json({ error: 'اسم الاتحاد لا يمكن أن يكون أقل من 3 أحرف.' });
            return;
          }
          updates.push({ settingKey: key, settingValue: val });
        }

        if (updates.length === 0) {
          res.status(400).json({ error: 'لا توجد قيم صالحة للتحديث.' });
          return;
        }

        const now = new Date();
        await db.transaction(async (tx) => {
          for (const u of updates) {
            await tx
              .update(systemSettings)
              .set({
                settingValue: u.settingValue,
                updatedByAdminId: req.adminContext!.adminId,
                updatedAt: now,
              })
              .where(eq(systemSettings.settingKey, u.settingKey));
          }

          await tx.insert(auditLogs).values({
            actorProfileId: req.adminContext!.profileId,
            actorName: req.adminContext!.fullName,
            actionType: 'system_settings_updated',
            entityType: 'system_settings',
            entityId: 'global',
            previousValues: null,
            newValues: Object.fromEntries(updates.map((u) => [u.settingKey, u.settingValue])),
          });
        });

        const updatedRows = await db.select().from(systemSettings).orderBy(systemSettings.id);
        res.json({ message: 'تم حفظ إعدادات النظام بنجاح.', settings: updatedRows });
      } catch (error) {
        console.error('Update system settings error:', error);
        res.status(500).json({ error: 'تعذر حفظ إعدادات النظام.' });
      }
    }
  );

  const httpServer = http.createServer(app);

  // =========================================================
  // Vite Dev Middleware or Static Production Assets
  // =========================================================
  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: hmrDisabled ? false : { server: httpServer },
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
      if (el.getAttribute('data-vite-dev-id') === id) el.remove();
    });
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return { data: {}, accept: noop, prune: noop, dispose: noop, decline: noop, invalidate: noop, on: noop, off: noop, send: noop };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay {}
`);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`U.G.E.M Duty Management Server listening on http://0.0.0.0:${port}`);

    let reminderJobRunning = false;
    const runReminderJob = async () => {
      if (reminderJobRunning) return;
      reminderJobRunning = true;
      try {
        await dispatchDueDutyReminders();
      } catch (err) {
        console.error('Background duty reminder job failed:', err);
      } finally {
        reminderJobRunning = false;
      }
    };

    // Run promptly after boot and every 30 seconds independently of open browser tabs
    setTimeout(() => {
      void runReminderJob();
    }, 3000);
    setInterval(() => {
      void runReminderJob();
    }, 30 * 1000);
  });
}

void startServer();
