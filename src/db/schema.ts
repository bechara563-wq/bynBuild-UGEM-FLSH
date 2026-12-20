import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    userType: text('user_type').notNull(), // 'super_admin' | 'admin' | 'student'
    fullName: text('full_name').notNull(),
    email: text('email'),
    firebaseUid: text('firebase_uid'),
    phone: text('phone'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('profiles_firebase_uid_idx').on(table.firebaseUid),
    uniqueIndex('profiles_email_idx').on(table.email),
    uniqueIndex('profiles_phone_idx').on(table.phone),
  ]
);

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // 'super_admin' | 'admin' | 'student'
  nameAr: text('name_ar').notNull(),
  descriptionAr: text('description_ar'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  category: text('category').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const administrators = pgTable(
  'administrators',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' })
      .unique(),
    roleId: integer('role_id')
      .notNull()
      .references(() => roles.id),
    email: text('email').notNull().unique(),
    firebaseUid: text('firebase_uid').unique(),
    fullName: text('full_name').notNull(),
    titleAr: text('title_ar').notNull().default('مسؤول إداري'),
    isSuperAdmin: boolean('is_super_admin').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: timestamp('last_login_at'),
    createdByAdminId: integer('created_by_admin_id'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [index('administrators_email_idx').on(table.email)]
);

export const adminPermissions = pgTable(
  'admin_permissions',
  {
    id: serial('id').primaryKey(),
    adminId: integer('admin_id')
      .notNull()
      .references(() => administrators.id, { onDelete: 'cascade' }),
    permissionId: integer('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
    grantedByAdminId: integer('granted_by_admin_id'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [uniqueIndex('admin_perm_unique_idx').on(table.adminId, table.permissionId)]
);

export const students = pgTable(
  'students',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' })
      .unique(),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull().unique(), // Normalized +222XXXXXXXX
    universityId: text('university_id').notNull().unique(),
    faculty: text('faculty').notNull(),
    major: text('major').notNull(),
    academicLevel: text('academic_level').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    registeredAt: timestamp('registered_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('students_faculty_idx').on(table.faculty),
    index('students_major_idx').on(table.major),
    index('students_level_idx').on(table.academicLevel),
  ]
);

export const studentCards = pgTable('student_cards', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .notNull()
    .references(() => students.id, { onDelete: 'cascade' })
    .unique(),
  verificationToken: text('verification_token').notNull().unique(),
  issuedAt: timestamp('issued_at').notNull().defaultNow(),
  isRevoked: boolean('is_revoked').notNull().default(false),
});

export const duties = pgTable(
  'duties',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    dutyDate: text('duty_date').notNull(), // YYYY-MM-DD
    weekdayAr: text('weekday_ar').notNull(),
    startTime: text('start_time').notNull(), // HH:mm
    endTime: text('end_time').notNull(), // HH:mm
    notes: text('notes'),
    status: text('status').notNull().default('scheduled'), // 'scheduled' | 'completed' | 'cancelled'
    createdByAdminId: integer('created_by_admin_id').references(() => administrators.id),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [index('duties_date_idx').on(table.dutyDate)]
);

export const dutyAssignments = pgTable(
  'duty_assignments',
  {
    id: serial('id').primaryKey(),
    dutyId: integer('duty_id')
      .notNull()
      .references(() => duties.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    assignedByAdminId: integer('assigned_by_admin_id').references(() => administrators.id),
    assignedAt: timestamp('assigned_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('duty_assignment_unique_idx').on(table.dutyId, table.studentId),
    index('duty_assignments_student_idx').on(table.studentId),
  ]
);

export const dutyConfirmations = pgTable(
  'duty_confirmations',
  {
    id: serial('id').primaryKey(),
    dutyId: integer('duty_id')
      .notNull()
      .references(() => duties.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('pending'), // 'pending' | 'confirmed' | 'excused'
    confirmedAt: timestamp('confirmed_at'),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [uniqueIndex('duty_confirmation_unique_idx').on(table.dutyId, table.studentId)]
);

export const attendance = pgTable(
  'attendance',
  {
    id: serial('id').primaryKey(),
    dutyId: integer('duty_id')
      .notNull()
      .references(() => duties.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    status: text('status').notNull(), // 'present' | 'absent' | 'late' | 'excused'
    notes: text('notes'),
    recordedByAdminId: integer('recorded_by_admin_id')
      .notNull()
      .references(() => administrators.id),
    recordedAt: timestamp('recorded_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [uniqueIndex('attendance_duty_student_idx').on(table.dutyId, table.studentId)]
);

export const excuses = pgTable(
  'excuses',
  {
    id: serial('id').primaryKey(),
    dutyId: integer('duty_id')
      .notNull()
      .references(() => duties.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
    adminNote: text('admin_note'),
    reviewedByAdminId: integer('reviewed_by_admin_id').references(() => administrators.id),
    submittedAt: timestamp('submitted_at').notNull().defaultNow(),
    reviewedAt: timestamp('reviewed_at'),
  },
  (table) => [index('excuses_student_idx').on(table.studentId)]
);

export const dutySwapRequests = pgTable(
  'duty_swap_requests',
  {
    id: serial('id').primaryKey(),
    dutyId: integer('duty_id')
      .notNull()
      .references(() => duties.id, { onDelete: 'cascade' }),
    requesterStudentId: integer('requester_student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    substituteStudentId: integer('substitute_student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('under_review'), // 'under_review' | 'approved' | 'rejected'
    adminNote: text('admin_note'),
    reviewedByAdminId: integer('reviewed_by_admin_id').references(() => administrators.id),
    requestedAt: timestamp('requested_at').notNull().defaultNow(),
    reviewedAt: timestamp('reviewed_at'),
  },
  (table) => [index('swap_requests_status_idx').on(table.status)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    recipientProfileId: integer('recipient_profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    studentId: integer('student_id').references(() => students.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    relatedEntityType: text('related_entity_type'),
    relatedEntityId: integer('related_entity_id'),
    reminderKind: text('reminder_kind'), // 'before_24h' | 'before_1h' | 'before_15m'
    scheduleSignature: text('schedule_signature'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('notifications_recipient_idx').on(table.recipientProfileId),
    index('notifications_student_idx').on(table.studentId),
  ]
);

export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  isPublished: boolean('is_published').notNull().default(true),
  authorAdminId: integer('author_admin_id').references(() => administrators.id),
  publishedAt: timestamp('published_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    senderProfileId: integer('sender_profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    recipientProfileId: integer('recipient_profile_id').references(() => profiles.id, {
      onDelete: 'cascade',
    }),
    audienceScope: text('audience_scope').notNull().default('direct'), // 'direct' | 'group' | 'all_students' | 'to_admin'
    subject: text('subject').notNull(),
    body: text('body').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [index('messages_recipient_idx').on(table.recipientProfileId)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorProfileId: integer('actor_profile_id').references(() => profiles.id),
    actorName: text('actor_name').notNull(),
    actionType: text('action_type').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    previousValues: jsonb('previous_values'),
    newValues: jsonb('new_values'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)]
);

export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  settingValue: text('setting_value').notNull(),
  descriptionAr: text('description_ar'),
  updatedByAdminId: integer('updated_by_admin_id').references(() => administrators.id),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const presidentAccessCredentials = pgTable('president_access_credentials', {
  id: serial('id').primaryKey(),
  adminId: integer('admin_id')
    .notNull()
    .references(() => administrators.id, { onDelete: 'cascade' })
    .unique(),
  codeHash: text('code_hash').notNull(),
  tokenVersion: integer('token_version').notNull().default(1),
  updatedByAdminId: integer('updated_by_admin_id').references(() => administrators.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const studentDuties = pgTable(
  'student_duties',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    weekdayAr: text('weekday_ar').notNull(),
    startTime: text('start_time').notNull(), // HH:mm
    endTime: text('end_time').notNull(), // HH:mm
    status: text('status').notNull().default('confirmed'), // 'confirmed' | 'cancelled'
    notes: text('notes'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('student_duties_student_idx').on(table.studentId),
    index('student_duties_date_slot_idx').on(table.date, table.startTime, table.endTime),
    index('student_duties_status_idx').on(table.status),
    uniqueIndex('student_duties_student_slot_unique_idx')
      .on(table.studentId, table.date, table.startTime, table.endTime)
      .where(sql`${table.status} = 'confirmed'`),
    check('student_duties_time_order_chk', sql`${table.startTime} < ${table.endTime}`),
    check('student_duties_status_chk', sql`${table.status} IN ('confirmed', 'cancelled')`),
  ]
);

export const studentNotificationPreferences = pgTable('student_notification_preferences', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .notNull()
    .references(() => students.id, { onDelete: 'cascade' })
    .unique(),
  remind24h: boolean('remind_24h').notNull().default(true),
  remind1h: boolean('remind_1h').notNull().default(true),
  remind15m: boolean('remind_15m').notNull().default(true),
  pushEnabled: boolean('push_enabled').notNull().default(true),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    studentId: integer('student_id').references(() => students.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('push_subscriptions_profile_idx').on(table.profileId),
    index('push_subscriptions_student_idx').on(table.studentId),
  ]
);

export const pushVapidConfig = pgTable('push_vapid_config', {
  id: serial('id').primaryKey(),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  subject: text('subject').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const dutyReminderSchedules = pgTable(
  'duty_reminder_schedules',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    recipientProfileId: integer('recipient_profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    dutySource: text('duty_source').notNull(), // 'self_duty' | 'official_duty'
    sourceDutyId: integer('source_duty_id').notNull(),
    reminderKind: text('reminder_kind').notNull(), // 'before_24h' | 'before_1h' | 'before_15m'
    dutyDate: text('duty_date').notNull(),
    weekdayAr: text('weekday_ar').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    dutyTitle: text('duty_title').notNull(),
    dutyStartAt: timestamp('duty_start_at').notNull(),
    scheduledFor: timestamp('scheduled_for').notNull(),
    scheduleSignature: text('schedule_signature').notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'sent' | 'cancelled' | 'skipped'
    sentAt: timestamp('sent_at'),
    lastError: text('last_error'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('duty_reminder_unique_slot_idx').on(
      table.dutySource,
      table.sourceDutyId,
      table.studentId,
      table.reminderKind,
      table.scheduleSignature
    ),
    index('duty_reminder_due_idx').on(table.status, table.scheduledFor),
    index('duty_reminder_student_idx').on(table.studentId),
    check(
      'duty_reminder_kind_chk',
      sql`${table.reminderKind} IN ('before_24h', 'before_1h', 'before_15m')`
    ),
    check(
      'duty_reminder_status_chk',
      sql`${table.status} IN ('pending', 'sent', 'cancelled', 'skipped')`
    ),
  ]
);

export const administratorsRelations = relations(administrators, ({ one, many }) => ({
  profile: one(profiles, {
    fields: [administrators.profileId],
    references: [profiles.id],
  }),
  role: one(roles, {
    fields: [administrators.roleId],
    references: [roles.id],
  }),
  adminPermissions: many(adminPermissions),
}));

export const adminPermissionsRelations = relations(adminPermissions, ({ one }) => ({
  administrator: one(administrators, {
    fields: [adminPermissions.adminId],
    references: [administrators.id],
  }),
  permission: one(permissions, {
    fields: [adminPermissions.permissionId],
    references: [permissions.id],
  }),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  profile: one(profiles, {
    fields: [students.profileId],
    references: [profiles.id],
  }),
  card: one(studentCards, {
    fields: [students.id],
    references: [studentCards.studentId],
  }),
  notificationPreferences: one(studentNotificationPreferences, {
    fields: [students.id],
    references: [studentNotificationPreferences.studentId],
  }),
  selfDuties: many(studentDuties),
  reminderSchedules: many(dutyReminderSchedules),
}));

export const studentDutiesRelations = relations(studentDuties, ({ one }) => ({
  student: one(students, {
    fields: [studentDuties.studentId],
    references: [students.id],
  }),
}));

export const studentNotificationPreferencesRelations = relations(
  studentNotificationPreferences,
  ({ one }) => ({
    student: one(students, {
      fields: [studentNotificationPreferences.studentId],
      references: [students.id],
    }),
  })
);

export const dutyReminderSchedulesRelations = relations(dutyReminderSchedules, ({ one }) => ({
  student: one(students, {
    fields: [dutyReminderSchedules.studentId],
    references: [students.id],
  }),
}));
