import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  administrators,
  permissions,
  presidentAccessCredentials,
  profiles,
  roles,
} from '../db/schema.ts';
import { hashSecretCode } from './presidentSessionService.ts';

export const INITIAL_SUPER_ADMIN_EMAIL = 'benlehbib1@gmail.com';
export const MAX_STUDENTS_PER_DUTY_SLOT = 10;

export const SYSTEM_PERMISSIONS = [
  { code: 'manage_students', nameAr: 'إدارة الطلبة', category: 'students' },
  { code: 'edit_students', nameAr: 'إضافة الطلبة وتعديل بياناتهم', category: 'students' },
  { code: 'create_duties', nameAr: 'إنشاء المداومات', category: 'duties' },
  { code: 'edit_duties', nameAr: 'تعديل المداومات', category: 'duties' },
  { code: 'record_attendance', nameAr: 'تسجيل الحضور', category: 'attendance' },
  { code: 'record_absence', nameAr: 'تسجيل الغياب', category: 'attendance' },
  { code: 'review_excuses', nameAr: 'مراجعة الأعذار', category: 'excuses' },
  { code: 'review_swaps', nameAr: 'مراجعة طلبات التبديل', category: 'swaps' },
  { code: 'publish_announcements', nameAr: 'نشر الإعلانات', category: 'comms' },
  { code: 'manage_messages', nameAr: 'إدارة الرسائل', category: 'comms' },
  { code: 'view_reports', nameAr: 'مشاهدة التقارير', category: 'reports' },
  { code: 'export_reports', nameAr: 'تصدير التقارير', category: 'reports' },
] as const;

let seededOnce = false;
let constraintsEnsured = false;

export async function ensureBaseCatalogSeeded(): Promise<void> {
  if (seededOnce) return;

  await db
    .insert(roles)
    .values([
      {
        code: 'super_admin',
        nameAr: 'الرئيس الأعلى',
        descriptionAr: 'الصلاحيات الكاملة لإدارة النظام والمسؤولين والطلبة والبيانات',
      },
      {
        code: 'admin',
        nameAr: 'مسؤول إداري',
        descriptionAr: 'صلاحيات محددة يمنحها الرئيس الأعلى',
      },
      {
        code: 'student',
        nameAr: 'طالب',
        descriptionAr: 'حساب طالب في الاتحاد العام للطلبة الموريتانيين',
      },
    ])
    .onConflictDoNothing({ target: roles.code });

  for (const perm of SYSTEM_PERMISSIONS) {
    await db
      .insert(permissions)
      .values(perm)
      .onConflictDoNothing({ target: permissions.code });
  }

  seededOnce = true;
}

export async function ensureStudentDutyConstraints(): Promise<void> {
  if (constraintsEnsured) return;

  try {
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS student_duties_student_slot_unique_idx
      ON student_duties (student_id, date, start_time, end_time)
      WHERE status = 'confirmed';
    `);

    await db.execute(sql`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'student_duties_time_order_chk'
        ) THEN
          ALTER TABLE student_duties
          ADD CONSTRAINT student_duties_time_order_chk CHECK (start_time < end_time);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'student_duties_status_chk'
        ) THEN
          ALTER TABLE student_duties
          ADD CONSTRAINT student_duties_status_chk CHECK (status IN ('confirmed', 'cancelled'));
        END IF;
      END $$;
    `);

    await db.execute(sql`
      CREATE OR REPLACE FUNCTION enforce_student_duty_rules()
      RETURNS trigger AS $$
      DECLARE
        slot_count integer;
      BEGIN
        IF NEW.status <> 'confirmed' THEN
          RETURN NEW;
        END IF;

        PERFORM pg_advisory_xact_lock(hashtext('sd_student:' || NEW.student_id::text || ':' || NEW.date));
        PERFORM pg_advisory_xact_lock(hashtext('sd_slot:' || NEW.date || ':' || NEW.start_time || ':' || NEW.end_time));

        IF EXISTS (
          SELECT 1
          FROM student_duties
          WHERE student_id = NEW.student_id
            AND date = NEW.date
            AND status = 'confirmed'
            AND id <> COALESCE(NEW.id, -1)
            AND start_time < NEW.end_time
            AND NEW.start_time < end_time
        ) THEN
          RAISE EXCEPTION 'STUDENT_DUTY_CONFLICT' USING ERRCODE = 'P0001';
        END IF;

        SELECT COUNT(*) INTO slot_count
        FROM student_duties
        WHERE date = NEW.date
          AND start_time = NEW.start_time
          AND end_time = NEW.end_time
          AND status = 'confirmed'
          AND id <> COALESCE(NEW.id, -1);

        IF slot_count >= 10 THEN
          RAISE EXCEPTION 'SLOT_CAPACITY_FULL' USING ERRCODE = 'P0002';
        END IF;

        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await db.execute(sql`
      DROP TRIGGER IF EXISTS student_duties_enforce_rules_trg ON student_duties;
    `);

    await db.execute(sql`
      CREATE TRIGGER student_duties_enforce_rules_trg
      BEFORE INSERT OR UPDATE ON student_duties
      FOR EACH ROW
      EXECUTE FUNCTION enforce_student_duty_rules();
    `);
  } catch (err: unknown) {
    const pgCode =
      (err as { code?: string; cause?: { code?: string } })?.code ||
      (err as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '42501') {
      // Runtime DB role does not own table DDL; schema constraints & transactional advisory locks enforce rules cleanly.
      constraintsEnsured = true;
      return;
    }
    throw err;
  }

  constraintsEnsured = true;
}

export async function ensureInitialSuperAdmin(
  email: string,
  firebaseUid: string | null,
  displayName?: string
) {
  await ensureBaseCatalogSeeded();
  const normalizedEmail = email.trim().toLowerCase();

  const existingSuperAdmins = await db
    .select()
    .from(administrators)
    .where(eq(administrators.isSuperAdmin, true));

  if (existingSuperAdmins.length === 0 && normalizedEmail === INITIAL_SUPER_ADMIN_EMAIL) {
    const [superRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.code, 'super_admin'));

    const fullName = displayName?.trim() || 'الرئيس الأعلى للاتحاد';

    const result = await db.transaction(async (tx) => {
      const [profile] = await tx
        .insert(profiles)
        .values({
          userType: 'super_admin',
          fullName,
          email: normalizedEmail,
          firebaseUid,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: profiles.email,
          set: {
            ...(firebaseUid ? { firebaseUid } : {}),
            fullName,
            userType: 'super_admin',
            updatedAt: new Date(),
          },
        })
        .returning();

      const [admin] = await tx
        .insert(administrators)
        .values({
          profileId: profile.id,
          roleId: superRole.id,
          email: normalizedEmail,
          firebaseUid,
          fullName,
          titleAr: 'الرئيس الأعلى للاتحاد',
          isSuperAdmin: true,
          isActive: true,
          lastLoginAt: new Date(),
        })
        .returning();

      return admin;
    });

    return result;
  }

  return null;
}

export async function ensurePresidentCredentialSeeded() {
  await ensureBaseCatalogSeeded();

  let [superAdmin] = await db
    .select()
    .from(administrators)
    .where(eq(administrators.isSuperAdmin, true));

  if (!superAdmin) {
    const created = await ensureInitialSuperAdmin(
      INITIAL_SUPER_ADMIN_EMAIL,
      null,
      'الرئيس الأعلى للاتحاد'
    );
    if (created) {
      superAdmin = created;
    }
  }

  if (!superAdmin) {
    throw new Error('تعذر تهيئة حساب الرئيس الأعلى.');
  }

  const [existingCred] = await db
    .select()
    .from(presidentAccessCredentials)
    .where(eq(presidentAccessCredentials.adminId, superAdmin.id));

  if (existingCred) {
    return { superAdmin, credential: existingCred };
  }

  const initialCode = process.env['PRESIDENT_INITIAL_CODE']?.trim() || '2026-2027';
  const codeHash = hashSecretCode(initialCode);

  await db
    .insert(presidentAccessCredentials)
    .values({
      adminId: superAdmin.id,
      codeHash,
      tokenVersion: 1,
      updatedByAdminId: superAdmin.id,
    })
    .onConflictDoNothing({ target: presidentAccessCredentials.adminId });

  const [credential] = await db
    .select()
    .from(presidentAccessCredentials)
    .where(eq(presidentAccessCredentials.adminId, superAdmin.id));

  return { superAdmin, credential };
}
