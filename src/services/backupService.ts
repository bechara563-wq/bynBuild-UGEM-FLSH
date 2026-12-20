import { sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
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
  profiles,
  roles,
  studentCards,
  studentDuties,
  students,
  systemSettings,
} from '../db/schema.ts';

export const DEFAULT_SYSTEM_SETTINGS = [
  {
    settingKey: 'organization_name_ar',
    settingValue: 'الاتحاد العام للطلبة الموريتانيين',
    descriptionAr: 'الاسم الرسمي للاتحاد المستخدم في الواجهات والتقارير والبطاقة الرقمية',
  },
  {
    settingKey: 'duty_reminder_hours_before',
    settingValue: '2',
    descriptionAr: 'عدد الساعات قبل موعد المداومة لإرسال التذكير التلقائي للطلبة',
  },
  {
    settingKey: 'default_duty_start_time',
    settingValue: '08:00',
    descriptionAr: 'وقت بداية المداومة الافتراضي عند إنشاء مداومة جديدة',
  },
  {
    settingKey: 'default_duty_end_time',
    settingValue: '14:00',
    descriptionAr: 'وقت نهاية المداومة الافتراضي عند إنشاء مداومة جديدة',
  },
  {
    settingKey: 'allow_student_self_registration',
    settingValue: 'true',
    descriptionAr: 'السماح بإنشاء حسابات الطلبة الجدد وتفعيلها تلقائياً عبر صفحة التسجيل',
  },
  {
    settingKey: 'system_timezone',
    settingValue: 'Africa/Nouakchott',
    descriptionAr: 'التوقيت المحلي المعتمد للنظام لإرسال تذكيرات المداومة تلقائياً',
  },
] as const;

export async function ensureDefaultSystemSettings(): Promise<void> {
  for (const item of DEFAULT_SYSTEM_SETTINGS) {
    await db
      .insert(systemSettings)
      .values(item)
      .onConflictDoNothing({ target: systemSettings.settingKey });
  }
}

export interface BackupSnapshot {
  format: 'ugem-duty-backup';
  version: 1;
  exportedAt: string;
  exportedBy: string;
  tables: {
    roles: unknown[];
    permissions: unknown[];
    profiles: unknown[];
    administrators: unknown[];
    adminPermissions: unknown[];
    students: unknown[];
    studentCards: unknown[];
    duties: unknown[];
    dutyAssignments: unknown[];
    dutyConfirmations: unknown[];
    attendance: unknown[];
    excuses: unknown[];
    dutySwapRequests: unknown[];
    notifications: unknown[];
    announcements: unknown[];
    messages: unknown[];
    auditLogs: unknown[];
    systemSettings: unknown[];
    studentDuties?: unknown[];
  };
}

const REQUIRED_BACKUP_TABLES: Array<keyof BackupSnapshot['tables']> = [
  'roles',
  'permissions',
  'profiles',
  'administrators',
  'adminPermissions',
  'students',
  'studentCards',
  'duties',
  'dutyAssignments',
  'dutyConfirmations',
  'attendance',
  'excuses',
  'dutySwapRequests',
  'notifications',
  'announcements',
  'messages',
  'auditLogs',
  'systemSettings',
];

export async function exportFullBackupSnapshot(exportedBy: string): Promise<BackupSnapshot> {
  await ensureDefaultSystemSettings();

  const [
    rolesRows,
    permissionsRows,
    profilesRows,
    administratorsRows,
    adminPermissionsRows,
    studentsRows,
    studentCardsRows,
    dutiesRows,
    dutyAssignmentsRows,
    dutyConfirmationsRows,
    attendanceRows,
    excusesRows,
    dutySwapRequestsRows,
    notificationsRows,
    announcementsRows,
    messagesRows,
    auditLogsRows,
    systemSettingsRows,
    studentDutiesRows,
  ] = await Promise.all([
    db.select().from(roles),
    db.select().from(permissions),
    db.select().from(profiles),
    db.select().from(administrators),
    db.select().from(adminPermissions),
    db.select().from(students),
    db.select().from(studentCards),
    db.select().from(duties),
    db.select().from(dutyAssignments),
    db.select().from(dutyConfirmations),
    db.select().from(attendance),
    db.select().from(excuses),
    db.select().from(dutySwapRequests),
    db.select().from(notifications),
    db.select().from(announcements),
    db.select().from(messages),
    db.select().from(auditLogs),
    db.select().from(systemSettings),
    db.select().from(studentDuties),
  ]);

  return {
    format: 'ugem-duty-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    exportedBy,
    tables: {
      roles: rolesRows,
      permissions: permissionsRows,
      profiles: profilesRows,
      administrators: administratorsRows,
      adminPermissions: adminPermissionsRows,
      students: studentsRows,
      studentCards: studentCardsRows,
      duties: dutiesRows,
      dutyAssignments: dutyAssignmentsRows,
      dutyConfirmations: dutyConfirmationsRows,
      attendance: attendanceRows,
      excuses: excusesRows,
      dutySwapRequests: dutySwapRequestsRows,
      notifications: notificationsRows,
      announcements: announcementsRows,
      messages: messagesRows,
      auditLogs: auditLogsRows,
      systemSettings: systemSettingsRows,
      studentDuties: studentDutiesRows,
    },
  };
}

function reviveDates<T>(rows: unknown[], dateKeys: string[]): T[] {
  return rows.map((raw) => {
    const copy: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
    for (const key of dateKeys) {
      const val = copy[key];
      if (typeof val === 'string') {
        const parsed = new Date(val);
        if (!Number.isNaN(parsed.getTime())) {
          copy[key] = parsed;
        }
      }
    }
    return copy as T;
  });
}

export function validateBackupPayload(payload: unknown): {
  valid: boolean;
  error?: string;
  snapshot?: BackupSnapshot;
} {
  if (!payload || typeof payload !== 'object') {
    return { valid: false, error: 'محتوى النسخة الاحتياطية غير صالح (ليس كائن JSON).' };
  }
  const obj = payload as Record<string, unknown>;
  if (obj.format !== 'ugem-duty-backup' || obj.version !== 1) {
    return { valid: false, error: 'صيغة ملف النسخة الاحتياطية أو رقم الإصدار غير مدعوم.' };
  }
  if (!obj.tables || typeof obj.tables !== 'object') {
    return { valid: false, error: 'ملف النسخة الاحتياطية يفتقد إلى قسم الجداول.' };
  }
  const tables = obj.tables as Record<string, unknown>;
  for (const key of REQUIRED_BACKUP_TABLES) {
    if (!Array.isArray(tables[key])) {
      return {
        valid: false,
        error: `الجدول «${key}» مفقود أو غير صالح في ملف النسخة الاحتياطية.`,
      };
    }
  }
  if ((tables.roles as unknown[]).length === 0 || (tables.administrators as unknown[]).length === 0) {
    return {
      valid: false,
      error: 'لا يمكن استعادة نسخة خالية من الأدوار أو المسؤولين حفاظاً على صلاحية الوصول.',
    };
  }
  return { valid: true, snapshot: payload as BackupSnapshot };
}

export async function restoreBackupSnapshot(
  snapshot: BackupSnapshot,
  actorProfileId: number,
  actorName: string
): Promise<Record<string, number>> {
  const t = snapshot.tables;

  await db.transaction(async (tx) => {
    // Delete in strict child-to-parent order
    await tx.delete(systemSettings);
    await tx.delete(auditLogs);
    await tx.delete(messages);
    await tx.delete(announcements);
    await tx.delete(notifications);
    await tx.delete(dutySwapRequests);
    await tx.delete(excuses);
    await tx.delete(attendance);
    await tx.delete(dutyConfirmations);
    await tx.delete(dutyAssignments);
    await tx.delete(duties);
    await tx.delete(studentDuties);
    await tx.delete(studentCards);
    await tx.delete(students);
    await tx.delete(adminPermissions);
    await tx.delete(administrators);
    await tx.delete(profiles);
    await tx.delete(permissions);
    await tx.delete(roles);

    if (t.roles.length > 0) {
      await tx.insert(roles).values(reviveDates<typeof roles.$inferInsert>(t.roles, ['createdAt']));
    }
    if (t.permissions.length > 0) {
      await tx
        .insert(permissions)
        .values(reviveDates<typeof permissions.$inferInsert>(t.permissions, ['createdAt']));
    }
    if (t.profiles.length > 0) {
      await tx
        .insert(profiles)
        .values(reviveDates<typeof profiles.$inferInsert>(t.profiles, ['createdAt', 'updatedAt']));
    }
    if (t.administrators.length > 0) {
      await tx
        .insert(administrators)
        .values(
          reviveDates<typeof administrators.$inferInsert>(t.administrators, [
            'lastLoginAt',
            'createdAt',
            'updatedAt',
          ])
        );
    }
    if (t.adminPermissions.length > 0) {
      await tx
        .insert(adminPermissions)
        .values(
          reviveDates<typeof adminPermissions.$inferInsert>(t.adminPermissions, ['createdAt'])
        );
    }
    if (t.students.length > 0) {
      await tx
        .insert(students)
        .values(
          reviveDates<typeof students.$inferInsert>(t.students, ['registeredAt', 'updatedAt'])
        );
    }
    if (t.studentCards.length > 0) {
      await tx
        .insert(studentCards)
        .values(reviveDates<typeof studentCards.$inferInsert>(t.studentCards, ['issuedAt']));
    }
    if (t.duties.length > 0) {
      await tx
        .insert(duties)
        .values(reviveDates<typeof duties.$inferInsert>(t.duties, ['createdAt', 'updatedAt']));
    }
    if (t.dutyAssignments.length > 0) {
      await tx
        .insert(dutyAssignments)
        .values(reviveDates<typeof dutyAssignments.$inferInsert>(t.dutyAssignments, ['assignedAt']));
    }
    if (t.dutyConfirmations.length > 0) {
      await tx
        .insert(dutyConfirmations)
        .values(
          reviveDates<typeof dutyConfirmations.$inferInsert>(t.dutyConfirmations, [
            'confirmedAt',
            'updatedAt',
          ])
        );
    }
    if (t.attendance.length > 0) {
      await tx
        .insert(attendance)
        .values(
          reviveDates<typeof attendance.$inferInsert>(t.attendance, ['recordedAt', 'updatedAt'])
        );
    }
    if (t.excuses.length > 0) {
      await tx
        .insert(excuses)
        .values(reviveDates<typeof excuses.$inferInsert>(t.excuses, ['submittedAt', 'reviewedAt']));
    }
    if (t.dutySwapRequests.length > 0) {
      await tx
        .insert(dutySwapRequests)
        .values(
          reviveDates<typeof dutySwapRequests.$inferInsert>(t.dutySwapRequests, [
            'requestedAt',
            'reviewedAt',
          ])
        );
    }
    if (t.notifications.length > 0) {
      await tx
        .insert(notifications)
        .values(reviveDates<typeof notifications.$inferInsert>(t.notifications, ['createdAt']));
    }
    if (t.announcements.length > 0) {
      await tx
        .insert(announcements)
        .values(
          reviveDates<typeof announcements.$inferInsert>(t.announcements, [
            'publishedAt',
            'updatedAt',
          ])
        );
    }
    if (t.messages.length > 0) {
      await tx
        .insert(messages)
        .values(reviveDates<typeof messages.$inferInsert>(t.messages, ['createdAt']));
    }
    if (t.auditLogs.length > 0) {
      await tx
        .insert(auditLogs)
        .values(reviveDates<typeof auditLogs.$inferInsert>(t.auditLogs, ['createdAt']));
    }
    if (t.systemSettings.length > 0) {
      await tx
        .insert(systemSettings)
        .values(reviveDates<typeof systemSettings.$inferInsert>(t.systemSettings, ['updatedAt']));
    }

    if (Array.isArray(t.studentDuties) && t.studentDuties.length > 0) {
      await tx
        .insert(studentDuties)
        .values(
          reviveDates<typeof studentDuties.$inferInsert>(t.studentDuties, ['createdAt', 'updatedAt'])
        );
    }

    // Reset PostgreSQL serial sequences safely
    const tablesWithSerialId = [
      'roles',
      'permissions',
      'profiles',
      'administrators',
      'admin_permissions',
      'students',
      'student_cards',
      'student_duties',
      'duties',
      'duty_assignments',
      'duty_confirmations',
      'attendance',
      'excuses',
      'duty_swap_requests',
      'notifications',
      'announcements',
      'messages',
      'audit_logs',
      'system_settings',
    ];
    for (const tbl of tablesWithSerialId) {
      await tx.execute(
        sql.raw(
          `SELECT setval(pg_get_serial_sequence('${tbl}', 'id'), COALESCE((SELECT MAX(id) FROM ${tbl}), 1), true)`
        )
      );
    }

    await tx.insert(auditLogs).values({
      actorProfileId,
      actorName,
      actionType: 'backup_restored',
      entityType: 'backup',
      entityId: snapshot.exportedAt,
      previousValues: null,
      newValues: {
        exportedAt: snapshot.exportedAt,
        studentsRestored: t.students.length,
        dutiesRestored: t.duties.length,
      },
    });
  });

  return {
    students: t.students.length,
    duties: t.duties.length,
    attendance: t.attendance.length,
    excuses: t.excuses.length,
    swaps: t.dutySwapRequests.length,
  };
}
