import { and, eq, gt, gte, inArray, lte, ne } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  duties,
  dutyAssignments,
  dutyReminderSchedules,
  notifications,
  pushSubscriptions,
  studentDuties,
  studentNotificationPreferences,
  students,
  systemSettings,
} from '../db/schema.ts';
import { sendPushToProfile } from './pushService.ts';

export type ReminderKind = 'before_24h' | 'before_1h' | 'before_15m';

export interface StudentNotifPrefsDTO {
  remind24h: boolean;
  remind1h: boolean;
  remind15m: boolean;
  pushEnabled: boolean;
  activePushDevices: number;
}

const REMINDER_OFFSETS_MINUTES: Record<ReminderKind, number> = {
  before_24h: 24 * 60,
  before_1h: 60,
  before_15m: 15,
};

const ALL_REMINDER_KINDS: ReminderKind[] = ['before_24h', 'before_1h', 'before_15m'];
const DEFAULT_SYSTEM_TIMEZONE = 'Africa/Nouakchott';

export async function resolveSystemTimeZone(): Promise<string> {
  const envTz = process.env['SYSTEM_TIMEZONE']?.trim();
  if (envTz) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: envTz }).format(new Date());
      return envTz;
    } catch {
      // Fallback to DB setting / default
    }
  }
  const [row] = await db
    .select({ settingValue: systemSettings.settingValue })
    .from(systemSettings)
    .where(eq(systemSettings.settingKey, 'system_timezone'));
  const candidate = row?.settingValue?.trim();
  if (candidate) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
      return candidate;
    } catch {
      // Fallback to default
    }
  }
  return DEFAULT_SYSTEM_TIMEZONE;
}

function getTimeZoneOffsetMs(utcDate: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(utcDate);

  const val = (type: string) => Number(parts.find((p) => p.type === type)?.value || '0');
  const asUtcMs = Date.UTC(
    val('year'),
    val('month') - 1,
    val('day'),
    val('hour') === 24 ? 0 : val('hour'),
    val('minute'),
    val('second')
  );
  return asUtcMs - utcDate.getTime();
}

export function parseDutyStartInTimeZone(
  dutyDate: string,
  startTime: string,
  timeZone = DEFAULT_SYSTEM_TIMEZONE
): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dutyDate) || !/^\d{2}:\d{2}$/.test(startTime)) {
    return null;
  }
  const [year, month, day] = dutyDate.split('-').map(Number);
  const [hour, minute] = startTime.split(':').map(Number);

  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const firstOffset = getTimeZoneOffsetMs(new Date(naiveUtcMs), timeZone);
  const adjustedMs = naiveUtcMs - firstOffset;
  const secondOffset = getTimeZoneOffsetMs(new Date(adjustedMs), timeZone);
  return new Date(naiveUtcMs - secondOffset);
}

export function formatCalendarDateInTimeZone(
  date: Date,
  timeZone = DEFAULT_SYSTEM_TIMEZONE
): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function buildReminderMessage(params: {
  kind: ReminderKind;
  dutyDate: string;
  weekdayAr: string;
  startTime: string;
  endTime: string;
  dutyTitle: string;
  now: Date;
  timeZone: string;
}): { title: string; body: string } {
  const { kind, dutyDate, weekdayAr, startTime, endTime, dutyTitle, now, timeZone } = params;
  const todayInTz = formatCalendarDateInTimeZone(now, timeZone);
  const tomorrowInTz = formatCalendarDateInTimeZone(
    new Date(now.getTime() + 24 * 60 * 60 * 1000),
    timeZone
  );

  const whenLabel =
    dutyDate === tomorrowInTz
      ? 'غداً'
      : dutyDate === todayInTz
      ? 'اليوم'
      : `يوم ${weekdayAr} (${dutyDate})`;

  const dutyContext = dutyTitle && dutyTitle !== 'مداومة ذاتية' ? ` («${dutyTitle}»)` : '';

  if (kind === 'before_24h') {
    return {
      title: 'تذكير بالمداومة 📢',
      body: `مرحباً بك، موعد مداومتك${dutyContext} ${whenLabel} الساعة ${startTime} (إلى ${endTime}).\nيرجى الالتزام بالوقت المحدد.`,
    };
  }

  if (kind === 'before_1h') {
    return {
      title: 'تذكير بالمداومة ⏰',
      body: `مرحباً بك، موعد مداومتك${dutyContext} بعد ساعة واحدة (${whenLabel} الساعة ${startTime}).\nيرجى الاستعداد والالتزام بالوقت المحدد.`,
    };
  }

  return {
    title: 'تذكير عاجل بالمداومة ⏰',
    body: `⏰ موعد مداومتك${dutyContext} بعد 15 دقيقة (الساعة ${startTime}).\nيرجى الاستعداد للحضور.`,
  };
}

export async function getOrCreateStudentNotificationPreferences(
  studentId: number
): Promise<StudentNotifPrefsDTO> {
  const [existing] = await db
    .select()
    .from(studentNotificationPreferences)
    .where(eq(studentNotificationPreferences.studentId, studentId));

  let pref = existing;
  if (!pref) {
    const [inserted] = await db
      .insert(studentNotificationPreferences)
      .values({
        studentId,
        remind24h: true,
        remind1h: true,
        remind15m: true,
        pushEnabled: true,
      })
      .onConflictDoNothing({ target: studentNotificationPreferences.studentId })
      .returning();

    if (inserted) {
      pref = inserted;
    } else {
      const [refetched] = await db
        .select()
        .from(studentNotificationPreferences)
        .where(eq(studentNotificationPreferences.studentId, studentId));
      pref = refetched;
    }
  }

  const activeSubs = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(
      and(eq(pushSubscriptions.studentId, studentId), eq(pushSubscriptions.isActive, true))
    );

  return {
    remind24h: pref?.remind24h ?? true,
    remind1h: pref?.remind1h ?? true,
    remind15m: pref?.remind15m ?? true,
    pushEnabled: pref?.pushEnabled ?? true,
    activePushDevices: activeSubs.length,
  };
}

function isKindEnabledInPrefs(
  kind: ReminderKind,
  prefs: { remind24h: boolean; remind1h: boolean; remind15m: boolean }
): boolean {
  if (kind === 'before_24h') return prefs.remind24h;
  if (kind === 'before_1h') return prefs.remind1h;
  return prefs.remind15m;
}

export async function updateStudentNotificationPreferences(
  studentId: number,
  updates: Partial<{
    remind24h: boolean;
    remind1h: boolean;
    remind15m: boolean;
    pushEnabled: boolean;
  }>
): Promise<StudentNotifPrefsDTO> {
  const current = await getOrCreateStudentNotificationPreferences(studentId);
  const nextValues = {
    remind24h: typeof updates.remind24h === 'boolean' ? updates.remind24h : current.remind24h,
    remind1h: typeof updates.remind1h === 'boolean' ? updates.remind1h : current.remind1h,
    remind15m: typeof updates.remind15m === 'boolean' ? updates.remind15m : current.remind15m,
    pushEnabled:
      typeof updates.pushEnabled === 'boolean' ? updates.pushEnabled : current.pushEnabled,
    updatedAt: new Date(),
  };

  await db
    .update(studentNotificationPreferences)
    .set(nextValues)
    .where(eq(studentNotificationPreferences.studentId, studentId));

  // Cancel any pending reminders of disabled kinds; re-sync active duties for enabled kinds
  const disabledKinds: ReminderKind[] = [];
  if (!nextValues.remind24h) disabledKinds.push('before_24h');
  if (!nextValues.remind1h) disabledKinds.push('before_1h');
  if (!nextValues.remind15m) disabledKinds.push('before_15m');

  if (disabledKinds.length > 0) {
    await db
      .update(dutyReminderSchedules)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(
        and(
          eq(dutyReminderSchedules.studentId, studentId),
          eq(dutyReminderSchedules.status, 'pending'),
          inArray(dutyReminderSchedules.reminderKind, disabledKinds)
        )
      );
  }

  // Re-sync upcoming confirmed self-duties and assigned duties for this student
  const activeSelfDuties = await db
    .select({ id: studentDuties.id })
    .from(studentDuties)
    .where(and(eq(studentDuties.studentId, studentId), eq(studentDuties.status, 'confirmed')));

  for (const row of activeSelfDuties) {
    await syncSchedulesForSelfDuty(row.id);
  }

  const activeAssigned = await db
    .select({ dutyId: dutyAssignments.dutyId })
    .from(dutyAssignments)
    .innerJoin(duties, eq(dutyAssignments.dutyId, duties.id))
    .where(and(eq(dutyAssignments.studentId, studentId), eq(duties.status, 'scheduled')));

  for (const row of activeAssigned) {
    await syncSchedulesForOfficialDuty(row.dutyId);
  }

  return getOrCreateStudentNotificationPreferences(studentId);
}

export async function cancelSchedulesForDuty(
  dutySource: 'self_duty' | 'official_duty',
  sourceDutyId: number
) {
  await db
    .update(dutyReminderSchedules)
    .set({ status: 'cancelled', updatedAt: new Date() })
    .where(
      and(
        eq(dutyReminderSchedules.dutySource, dutySource),
        eq(dutyReminderSchedules.sourceDutyId, sourceDutyId),
        eq(dutyReminderSchedules.status, 'pending')
      )
    );
}

async function upsertStudentDutyScheduleSet(params: {
  studentId: number;
  recipientProfileId: number;
  dutySource: 'self_duty' | 'official_duty';
  sourceDutyId: number;
  dutyDate: string;
  weekdayAr: string;
  startTime: string;
  endTime: string;
  dutyTitle: string;
  timeZone: string;
  now: Date;
}) {
  const {
    studentId,
    recipientProfileId,
    dutySource,
    sourceDutyId,
    dutyDate,
    weekdayAr,
    startTime,
    endTime,
    dutyTitle,
    timeZone,
    now,
  } = params;

  const scheduleSignature = `${dutyDate}|${startTime}|${endTime}`;
  const dutyStartAt = parseDutyStartInTimeZone(dutyDate, startTime, timeZone);
  if (!dutyStartAt) return;

  // Cancel any outdated pending schedules for this student+duty (e.g. if date/time changed)
  await db
    .update(dutyReminderSchedules)
    .set({ status: 'cancelled', updatedAt: now })
    .where(
      and(
        eq(dutyReminderSchedules.dutySource, dutySource),
        eq(dutyReminderSchedules.sourceDutyId, sourceDutyId),
        eq(dutyReminderSchedules.studentId, studentId),
        eq(dutyReminderSchedules.status, 'pending'),
        ne(dutyReminderSchedules.scheduleSignature, scheduleSignature)
      )
    );

  // If the duty has already started or passed, do not schedule future reminders
  if (dutyStartAt.getTime() <= now.getTime()) {
    return;
  }

  const prefs = await getOrCreateStudentNotificationPreferences(studentId);

  for (const kind of ALL_REMINDER_KINDS) {
    if (!isKindEnabledInPrefs(kind, prefs)) {
      continue;
    }

    const offsetMs = REMINDER_OFFSETS_MINUTES[kind] * 60 * 1000;
    let scheduledFor = new Date(dutyStartAt.getTime() - offsetMs);
    const diffFromNowMs = dutyStartAt.getTime() - now.getTime();
    let initialStatus: 'pending' | 'skipped' = 'pending';

    if (scheduledFor.getTime() < now.getTime() - 2 * 60 * 1000) {
      // Milestone already passed before creation/reschedule
      if (kind === 'before_15m' && diffFromNowMs > 0 && diffFromNowMs <= 16 * 60 * 1000) {
        // Duty was registered within 15 minutes of starting -> trigger urgent reminder
        scheduledFor = now;
        initialStatus = 'pending';
      } else {
        initialStatus = 'skipped';
      }
    }

    await db
      .insert(dutyReminderSchedules)
      .values({
        studentId,
        recipientProfileId,
        dutySource,
        sourceDutyId,
        reminderKind: kind,
        dutyDate,
        weekdayAr,
        startTime,
        endTime,
        dutyTitle,
        dutyStartAt,
        scheduledFor,
        scheduleSignature,
        status: initialStatus,
        updatedAt: now,
      })
      .onConflictDoNothing({
        target: [
          dutyReminderSchedules.dutySource,
          dutyReminderSchedules.sourceDutyId,
          dutyReminderSchedules.studentId,
          dutyReminderSchedules.reminderKind,
          dutyReminderSchedules.scheduleSignature,
        ],
      });
  }
}

export async function syncSchedulesForSelfDuty(
  selfDutyId: number,
  nowInput = new Date(),
  preloadedTimeZone?: string
) {
  const [duty] = await db
    .select({
      id: studentDuties.id,
      studentId: studentDuties.studentId,
      date: studentDuties.date,
      weekdayAr: studentDuties.weekdayAr,
      startTime: studentDuties.startTime,
      endTime: studentDuties.endTime,
      status: studentDuties.status,
      profileId: students.profileId,
      studentActive: students.isActive,
    })
    .from(studentDuties)
    .innerJoin(students, eq(studentDuties.studentId, students.id))
    .where(eq(studentDuties.id, selfDutyId));

  if (!duty || duty.status !== 'confirmed' || !duty.studentActive) {
    await cancelSchedulesForDuty('self_duty', selfDutyId);
    return;
  }

  const timeZone = preloadedTimeZone || (await resolveSystemTimeZone());
  await upsertStudentDutyScheduleSet({
    studentId: duty.studentId,
    recipientProfileId: duty.profileId,
    dutySource: 'self_duty',
    sourceDutyId: duty.id,
    dutyDate: duty.date,
    weekdayAr: duty.weekdayAr,
    startTime: duty.startTime,
    endTime: duty.endTime,
    dutyTitle: 'مداومة ذاتية',
    timeZone,
    now: nowInput,
  });
}

export async function syncSchedulesForOfficialDuty(
  dutyId: number,
  nowInput = new Date(),
  preloadedTimeZone?: string
) {
  const [duty] = await db.select().from(duties).where(eq(duties.id, dutyId));
  if (!duty || duty.status !== 'scheduled') {
    await cancelSchedulesForDuty('official_duty', dutyId);
    return;
  }

  const assignees = await db
    .select({
      studentId: students.id,
      profileId: students.profileId,
      isActive: students.isActive,
    })
    .from(dutyAssignments)
    .innerJoin(students, eq(dutyAssignments.studentId, students.id))
    .where(eq(dutyAssignments.dutyId, dutyId));

  const activeIds = assignees.filter((a) => a.isActive).map((a) => a.studentId);

  // Cancel pending reminders for any student removed from this duty or deactivated
  const pendingForDuty = await db
    .select({ id: dutyReminderSchedules.id, studentId: dutyReminderSchedules.studentId })
    .from(dutyReminderSchedules)
    .where(
      and(
        eq(dutyReminderSchedules.dutySource, 'official_duty'),
        eq(dutyReminderSchedules.sourceDutyId, dutyId),
        eq(dutyReminderSchedules.status, 'pending')
      )
    );

  const removedScheduleIds = pendingForDuty
    .filter((p) => !activeIds.includes(p.studentId))
    .map((p) => p.id);

  if (removedScheduleIds.length > 0) {
    await db
      .update(dutyReminderSchedules)
      .set({ status: 'cancelled', updatedAt: nowInput })
      .where(inArray(dutyReminderSchedules.id, removedScheduleIds));
  }

  const timeZone = preloadedTimeZone || (await resolveSystemTimeZone());

  for (const assignee of assignees) {
    if (!assignee.isActive) continue;
    await upsertStudentDutyScheduleSet({
      studentId: assignee.studentId,
      recipientProfileId: assignee.profileId,
      dutySource: 'official_duty',
      sourceDutyId: duty.id,
      dutyDate: duty.dutyDate,
      weekdayAr: duty.weekdayAr,
      startTime: duty.startTime,
      endTime: duty.endTime,
      dutyTitle: duty.title,
      timeZone,
      now: nowInput,
    });
  }
}

let inFlightReminderDispatch: Promise<{
  remindersCreated: number;
  pushSent: number;
  timeZone: string;
}> | null = null;

export async function dispatchDueDutyReminders(nowInput = new Date()): Promise<{
  remindersCreated: number;
  pushSent: number;
  timeZone: string;
}> {
  if (inFlightReminderDispatch) {
    return inFlightReminderDispatch;
  }

  inFlightReminderDispatch = runDispatchDueDutyReminders(nowInput);
  try {
    return await inFlightReminderDispatch;
  } finally {
    inFlightReminderDispatch = null;
  }
}

async function runDispatchDueDutyReminders(nowInput = new Date()): Promise<{
  remindersCreated: number;
  pushSent: number;
  timeZone: string;
}> {
  const timeZone = await resolveSystemTimeZone();
  const minRelevantDate = formatCalendarDateInTimeZone(
    new Date(nowInput.getTime() - 24 * 60 * 60 * 1000),
    timeZone
  );

  // 1. Reconcile schedules for all active upcoming duties & self-duties
  const upcomingSelf = await db
    .select({ id: studentDuties.id })
    .from(studentDuties)
    .where(and(eq(studentDuties.status, 'confirmed'), gte(studentDuties.date, minRelevantDate)));

  for (const sd of upcomingSelf) {
    await syncSchedulesForSelfDuty(sd.id, nowInput, timeZone);
  }

  const upcomingOfficial = await db
    .select({ id: duties.id })
    .from(duties)
    .where(and(eq(duties.status, 'scheduled'), gte(duties.dutyDate, minRelevantDate)));

  for (const od of upcomingOfficial) {
    await syncSchedulesForOfficialDuty(od.id, nowInput, timeZone);
  }

  // 2. Skip expired pending schedules whose duty start time has already passed
  await db
    .update(dutyReminderSchedules)
    .set({ status: 'skipped', updatedAt: nowInput })
    .where(
      and(
        eq(dutyReminderSchedules.status, 'pending'),
        lte(dutyReminderSchedules.dutyStartAt, nowInput)
      )
    );

  // 3. Query due pending schedules
  const dueSchedules = await db
    .select()
    .from(dutyReminderSchedules)
    .where(
      and(
        eq(dutyReminderSchedules.status, 'pending'),
        lte(dutyReminderSchedules.scheduledFor, nowInput),
        gt(dutyReminderSchedules.dutyStartAt, nowInput)
      )
    );

  if (dueSchedules.length === 0) {
    return { remindersCreated: 0, pushSent: 0, timeZone };
  }

  let remindersCreated = 0;
  let pushSent = 0;

  for (const sched of dueSchedules) {
    // Re-verify live duty ownership, active status, and exact date/time signature
    let stillValid = false;
    if (sched.dutySource === 'self_duty') {
      const [sd] = await db
        .select({
          id: studentDuties.id,
          status: studentDuties.status,
          date: studentDuties.date,
          startTime: studentDuties.startTime,
          endTime: studentDuties.endTime,
          studentActive: students.isActive,
        })
        .from(studentDuties)
        .innerJoin(students, eq(studentDuties.studentId, students.id))
        .where(
          and(
            eq(studentDuties.id, sched.sourceDutyId),
            eq(studentDuties.studentId, sched.studentId)
          )
        );
      stillValid = Boolean(
        sd &&
          sd.status === 'confirmed' &&
          sd.studentActive &&
          `${sd.date}|${sd.startTime}|${sd.endTime}` === sched.scheduleSignature
      );
    } else {
      const [od] = await db
        .select({
          id: duties.id,
          status: duties.status,
          dutyDate: duties.dutyDate,
          startTime: duties.startTime,
          endTime: duties.endTime,
          studentActive: students.isActive,
        })
        .from(dutyAssignments)
        .innerJoin(duties, eq(dutyAssignments.dutyId, duties.id))
        .innerJoin(students, eq(dutyAssignments.studentId, students.id))
        .where(
          and(
            eq(dutyAssignments.dutyId, sched.sourceDutyId),
            eq(dutyAssignments.studentId, sched.studentId)
          )
        );
      stillValid = Boolean(
        od &&
          od.status === 'scheduled' &&
          od.studentActive &&
          `${od.dutyDate}|${od.startTime}|${od.endTime}` === sched.scheduleSignature
      );
    }

    if (!stillValid) {
      await db
        .update(dutyReminderSchedules)
        .set({ status: 'cancelled', updatedAt: nowInput })
        .where(eq(dutyReminderSchedules.id, sched.id));
      continue;
    }

    const prefs = await getOrCreateStudentNotificationPreferences(sched.studentId);
    const kind = sched.reminderKind as ReminderKind;
    if (!isKindEnabledInPrefs(kind, prefs)) {
      await db
        .update(dutyReminderSchedules)
        .set({ status: 'cancelled', updatedAt: nowInput })
        .where(eq(dutyReminderSchedules.id, sched.id));
      continue;
    }

    const message = buildReminderMessage({
      kind,
      dutyDate: sched.dutyDate,
      weekdayAr: sched.weekdayAr,
      startTime: sched.startTime,
      endTime: sched.endTime,
      dutyTitle: sched.dutyTitle,
      now: nowInput,
      timeZone,
    });

    // Atomic claim inside DB transaction prevents duplicate notifications under concurrent workers
    const claimed = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(dutyReminderSchedules)
        .set({
          status: 'sent',
          sentAt: nowInput,
          updatedAt: nowInput,
        })
        .where(
          and(
            eq(dutyReminderSchedules.id, sched.id),
            eq(dutyReminderSchedules.status, 'pending')
          )
        )
        .returning({ id: dutyReminderSchedules.id });

      if (!updated) {
        return false;
      }

      // Secondary deduplication guard in notifications table
      const [dupNotif] = await tx
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.recipientProfileId, sched.recipientProfileId),
            eq(notifications.type, 'duty_reminder'),
            eq(notifications.relatedEntityType, sched.dutySource),
            eq(notifications.relatedEntityId, sched.sourceDutyId),
            eq(notifications.reminderKind, kind),
            eq(notifications.scheduleSignature, sched.scheduleSignature)
          )
        )
        .limit(1);

      if (dupNotif) {
        return false;
      }

      await tx.insert(notifications).values({
        recipientProfileId: sched.recipientProfileId,
        studentId: sched.studentId,
        type: 'duty_reminder',
        title: message.title,
        body: message.body,
        relatedEntityType: sched.dutySource,
        relatedEntityId: sched.sourceDutyId,
        reminderKind: kind,
        scheduleSignature: sched.scheduleSignature,
        isRead: false,
      });

      return true;
    });

    if (claimed) {
      remindersCreated += 1;
      if (prefs.pushEnabled) {
        const tag = `ugem-${sched.dutySource}-${sched.sourceDutyId}-${kind}-${sched.scheduleSignature}`;
        try {
          const pushRes = await sendPushToProfile(sched.recipientProfileId, {
            title: message.title,
            body: message.body,
            url: '/student/notifications',
            tag,
            dedupeKey: tag,
          });
          pushSent += pushRes.sent;
        } catch (pushErr) {
          console.warn(
            `[Reminders] Push send skipped for schedule #${sched.id}:`,
            pushErr instanceof Error ? pushErr.message : String(pushErr)
          );
        }
      }
    }
  }

  return { remindersCreated, pushSent, timeZone };
}
