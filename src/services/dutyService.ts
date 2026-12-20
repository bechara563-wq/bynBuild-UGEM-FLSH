import { and, eq, inArray, ne } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { administrators, duties, dutyAssignments, notifications, students } from '../db/schema.ts';
import type { ArabicWeekday } from '../types/index.ts';

const WEEKDAYS_FROM_SUNDAY: ArabicWeekday[] = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

export function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(utcDate.getTime())) {
    return false;
  }
  return utcDate.toISOString().slice(0, 10) === dateStr;
}

export function getArabicWeekdayFromDate(dateStr: string): ArabicWeekday | null {
  if (!isValidCalendarDate(dateStr)) {
    return null;
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return WEEKDAYS_FROM_SUNDAY[utcDate.getUTCDay()];
}

export function isValidTimeHHMM(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function timesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA < endB && startB < endA;
}

export interface DutyConflictDetail {
  studentId: number;
  studentName: string;
  conflictingDutyId: number;
  conflictingDutyTitle: string;
  dutyDate: string;
  startTime: string;
  endTime: string;
}

export async function findStudentDutyConflicts(
  studentIds: number[],
  dutyDate: string,
  startTime: string,
  endTime: string,
  excludeDutyId?: number
): Promise<DutyConflictDetail[]> {
  if (studentIds.length === 0) return [];

  const conditions = [
    inArray(dutyAssignments.studentId, studentIds),
    eq(duties.dutyDate, dutyDate),
    ne(duties.status, 'cancelled'),
  ];

  if (excludeDutyId !== undefined) {
    conditions.push(ne(duties.id, excludeDutyId));
  }

  const rows = await db
    .select({
      studentId: students.id,
      studentName: students.fullName,
      conflictingDutyId: duties.id,
      conflictingDutyTitle: duties.title,
      dutyDate: duties.dutyDate,
      startTime: duties.startTime,
      endTime: duties.endTime,
    })
    .from(dutyAssignments)
    .innerJoin(duties, eq(dutyAssignments.dutyId, duties.id))
    .innerJoin(students, eq(dutyAssignments.studentId, students.id))
    .where(and(...conditions));

  return rows.filter((row) => timesOverlap(startTime, endTime, row.startTime, row.endTime));
}

export async function notifyActiveAdmins(params: {
  type: string;
  title: string;
  body: string;
  relatedEntityType?: string;
  relatedEntityId?: number;
}): Promise<void> {
  const activeAdmins = await db
    .select({ profileId: administrators.profileId })
    .from(administrators)
    .where(eq(administrators.isActive, true));

  if (activeAdmins.length === 0) return;

  await db.insert(notifications).values(
    activeAdmins.map((a) => ({
      recipientProfileId: a.profileId,
      type: params.type,
      title: params.title,
      body: params.body,
      relatedEntityType: params.relatedEntityType ?? null,
      relatedEntityId: params.relatedEntityId ?? null,
      isRead: false,
    }))
  );
}
