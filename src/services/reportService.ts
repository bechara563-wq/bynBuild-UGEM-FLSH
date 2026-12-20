import { and, count, desc, eq, gte, inArray, lte, ne } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  administrators,
  announcements,
  attendance,
  auditLogs,
  duties,
  dutyAssignments,
  dutyConfirmations,
  dutySwapRequests,
  excuses,
  notifications,
  students,
} from '../db/schema.ts';

export type ReportType =
  | 'attendance'
  | 'absence'
  | 'lateness'
  | 'excuses'
  | 'confirmations'
  | 'unconfirmed'
  | 'student_history'
  | 'duties_by_date'
  | 'swaps'
  | 'audit_summary'
  | 'overall_statistics';

export interface ReportFilters {
  from?: string;
  to?: string;
  studentId?: number;
}

export interface ReportSummaryMetric {
  label: string;
  value: string | number;
}

export interface GeneratedReport {
  type: ReportType;
  titleAr: string;
  subtitleAr: string;
  generatedAt: string;
  filters: {
    from: string | null;
    to: string | null;
    studentId: number | null;
  };
  columns: Array<{ key: string; label: string; widthWeight?: number }>;
  rows: Array<Record<string, string | number>>;
  summary: ReportSummaryMetric[];
}

export const REPORT_CATALOG: Array<{ type: ReportType; titleAr: string; descriptionAr: string }> = [
  { type: 'attendance', titleAr: 'تقرير الحضور', descriptionAr: 'الطلبة المسجلون حاضرين في المداومات' },
  { type: 'absence', titleAr: 'تقرير الغياب', descriptionAr: 'حالات الغياب المسجلة فعلياً من الإدارة' },
  { type: 'lateness', titleAr: 'تقرير التأخر', descriptionAr: 'حالات التأخر المسجلة عن مواعيد المداومة' },
  { type: 'excuses', titleAr: 'تقرير الأعذار', descriptionAr: 'طلبات الاعتذار المقدمة وحالات قبولها أو رفضها' },
  { type: 'confirmations', titleAr: 'تقرير تأكيدات المداومة', descriptionAr: 'الطلبة الذين أكدوا حضورهم المسبق للمداومة' },
  { type: 'unconfirmed', titleAr: 'تقرير الطلبة غير المؤكدين', descriptionAr: 'المكلفون بمداومات لم يرسلوا التأكيد المسبق بعد' },
  { type: 'student_history', titleAr: 'تقرير سجل الطالب الكامل', descriptionAr: 'سجل الطالب التفصيلي عبر المداومات والتأكيد والحضور والأعذار' },
  { type: 'duties_by_date', titleAr: 'تقرير المداومات حسب التاريخ', descriptionAr: 'جدول المداومات وإحصائيات المكلفين والحضور حسب الفترة' },
  { type: 'swaps', titleAr: 'تقرير التبديلات', descriptionAr: 'طلبات تبديل المداومة بين الطلبة وقرارات المراجعة' },
  { type: 'audit_summary', titleAr: 'ملخص سجل العمليات', descriptionAr: 'سجل النشاطات الإدارية والتغييرات الموثقة بالنظام' },
  { type: 'overall_statistics', titleAr: 'تقرير الإحصائيات العامة', descriptionAr: 'المؤشرات الشاملة لأعداد الطلبة والمداومات والالتزام' },
];

const ATTENDANCE_LABELS: Record<string, string> = {
  present: 'حاضر',
  absent: 'غائب',
  late: 'متأخر',
  excused: 'معذور',
};

const CONFIRM_LABELS: Record<string, string> = {
  pending: 'بانتظار التأكيد',
  confirmed: 'مؤكد',
  excused: 'معذور',
};

const EXCUSE_LABELS: Record<string, string> = {
  pending: 'قيد المراجعة',
  approved: 'مقبول',
  rejected: 'مرفوض',
};

const SWAP_LABELS: Record<string, string> = {
  under_review: 'قيد المراجعة',
  approved: 'مقبول',
  rejected: 'مرفوض',
};

const DUTY_STATUS_LABELS: Record<string, string> = {
  scheduled: 'مجدولة',
  completed: 'مكتملة',
  cancelled: 'ملغاة',
};

export const AUDIT_ACTION_AR: Record<string, string> = {
  student_self_registered: 'تسجيل طالب ذاتي',
  student_created_by_admin: 'إضافة طالب من الإدارة',
  student_updated_by_admin: 'تحديث بيانات طالب',
  student_status_toggled: 'تغيير تفعيل طالب',
  admin_created: 'إضافة مسؤول جديد',
  admin_updated: 'تحديث بيانات وصلاحيات مسؤول',
  admin_email_updated: 'تغيير البريد الإلكتروني لمسؤول',
  admin_permissions_updated: 'تعديل صلاحيات مسؤول',
  admin_status_toggled: 'تغيير تفعيل مسؤول',
  admin_firebase_uid_linked: 'ربط هوية المصادقة لحساب مسؤول',
  admin_logged_in: 'تسجيل دخول إداري',
  admin_password_provisioned: 'إعداد كلمة مرور لحساب مسؤول',
  admin_password_reset_sent: 'إرسال رابط تعيين/استعادة كلمة مرور لمسؤول',
  admin_password_reset_requested: 'طلب استعادة كلمة مرور من شاشة الدخول',
  super_admin_email_changed: 'تغيير البريد الإلكتروني للرئيس الأعلى',
  super_admin_password_updated: 'تحديث كلمة مرور الرئيس الأعلى',
  president_secret_code_changed: 'تغيير الكود السري للرئيس',
  student_self_duty_created: 'تسجيل مداومة ذاتية من الطالب',
  student_self_duty_updated: 'تعديل مداومة ذاتية من الطالب',
  student_self_duty_deleted: 'حذف مداومة ذاتية من الطالب',
  admin_self_duty_updated: 'تعديل مداومة طالب من الإدارة',
  admin_self_duty_cancelled: 'إلغاء مداومة طالب من الإدارة',
  admin_self_duty_deleted: 'حذف مداومة طالب من الإدارة',
  duty_created: 'إنشاء مداومة',
  duty_updated: 'تعديل مداومة',
  duty_cancelled: 'إلغاء مداومة',
  duty_deleted: 'حذف مداومة',
  duty_confirmed_by_student: 'تأكيد مداومة من الطالب',
  excuse_submitted: 'تقديم طلب اعتذار',
  excuse_approved: 'قبول اعتذار',
  excuse_rejected: 'رفض اعتذار',
  attendance_status_recorded: 'تسجيل حالة حضور',
  attendance_absent_recorded: 'تسجيل حالة غياب',
  swap_requested: 'تقديم طلب تبديل',
  swap_approved: 'الموافقة على تبديل',
  swap_rejected: 'رفض طلب تبديل',
  announcement_created: 'نشر إعلان عام',
  announcement_updated: 'تحديث إعلان عام',
  announcement_deleted: 'حذف إعلان عام',
  admin_message_sent: 'إرسال رسالة إدارية',
  student_message_sent: 'رسالة من طالب للإدارة',
  student_card_revoke: 'إبطال بطاقة طالب',
  student_card_restore: 'إعادة تفعيل بطاقة طالب',
  student_card_reissue: 'إعادة إصدار بطاقة طالب',
  report_pdf_exported: 'تصدير تقرير PDF',
  backup_exported: 'تصدير نسخة احتياطية',
  backup_restored: 'استعادة نسخة احتياطية',
  system_settings_updated: 'تحديث إعدادات النظام',
};

function sanitizeDateFilter(value?: string): string | null {
  const trimmed = String(value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function formatDateTimeAr(val: Date | string | null | undefined): string {
  if (!val) return '—';
  const d = typeof val === 'string' ? new Date(val) : val;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

export function isValidReportType(type: string): type is ReportType {
  return REPORT_CATALOG.some((item) => item.type === type);
}

export async function generateReportData(
  type: ReportType,
  rawFilters: ReportFilters
): Promise<GeneratedReport> {
  const from = sanitizeDateFilter(rawFilters.from);
  const to = sanitizeDateFilter(rawFilters.to);
  const studentId =
    rawFilters.studentId && Number.isInteger(rawFilters.studentId) && rawFilters.studentId > 0
      ? rawFilters.studentId
      : null;

  const meta = REPORT_CATALOG.find((r) => r.type === type)!;
  const base: Omit<GeneratedReport, 'columns' | 'rows' | 'summary'> = {
    type,
    titleAr: meta.titleAr,
    subtitleAr: meta.descriptionAr,
    generatedAt: new Date().toISOString(),
    filters: { from, to, studentId },
  };

  const dutyDateConds = [];
  if (from) dutyDateConds.push(gte(duties.dutyDate, from));
  if (to) dutyDateConds.push(lte(duties.dutyDate, to));

  if (type === 'attendance' || type === 'absence' || type === 'lateness') {
    const targetStatus =
      type === 'attendance' ? 'present' : type === 'absence' ? 'absent' : 'late';
    const conds = [eq(attendance.status, targetStatus), ...dutyDateConds];
    if (studentId) conds.push(eq(attendance.studentId, studentId));

    const rows = await db
      .select({
        dutyDate: duties.dutyDate,
        dutyTitle: duties.title,
        studentName: students.fullName,
        universityId: students.universityId,
        faculty: students.faculty,
        recordedBy: administrators.fullName,
        recordedAt: attendance.recordedAt,
        notes: attendance.notes,
      })
      .from(attendance)
      .innerJoin(duties, eq(attendance.dutyId, duties.id))
      .innerJoin(students, eq(attendance.studentId, students.id))
      .leftJoin(administrators, eq(attendance.recordedByAdminId, administrators.id))
      .where(and(...conds))
      .orderBy(desc(duties.dutyDate), students.fullName);

    return {
      ...base,
      columns: [
        { key: 'dutyDate', label: 'التاريخ', widthWeight: 1.1 },
        { key: 'dutyTitle', label: 'المداومة', widthWeight: 1.5 },
        { key: 'studentName', label: 'اسم الطالب', widthWeight: 1.6 },
        { key: 'universityId', label: 'الرقم الجامعي', widthWeight: 1.1 },
        { key: 'faculty', label: 'الكلية', widthWeight: 1.3 },
        { key: 'recordedBy', label: 'سجّلها', widthWeight: 1.2 },
        { key: 'notes', label: 'ملاحظات', widthWeight: 1.2 },
      ],
      rows: rows.map((r) => ({
        dutyDate: r.dutyDate,
        dutyTitle: r.dutyTitle,
        studentName: r.studentName,
        universityId: r.universityId,
        faculty: r.faculty,
        recordedBy: r.recordedBy || 'الإدارة',
        notes: r.notes || '—',
      })),
      summary: [
        { label: 'إجمالي السجلات', value: rows.length },
        { label: 'عدد الطلبة الفريدين', value: new Set(rows.map((r) => r.universityId)).size },
      ],
    };
  }

  if (type === 'excuses') {
    const conds = [...dutyDateConds];
    if (studentId) conds.push(eq(excuses.studentId, studentId));

    const rows = await db
      .select({
        dutyDate: duties.dutyDate,
        dutyTitle: duties.title,
        studentName: students.fullName,
        universityId: students.universityId,
        reason: excuses.reason,
        status: excuses.status,
        adminNote: excuses.adminNote,
        submittedAt: excuses.submittedAt,
      })
      .from(excuses)
      .innerJoin(duties, eq(excuses.dutyId, duties.id))
      .innerJoin(students, eq(excuses.studentId, students.id))
      .where(conds.length > 0 ? and(...conds) : undefined)
      .orderBy(desc(excuses.submittedAt));

    const approvedCount = rows.filter((r) => r.status === 'approved').length;
    const pendingCount = rows.filter((r) => r.status === 'pending').length;

    return {
      ...base,
      columns: [
        { key: 'dutyDate', label: 'تاريخ المداومة', widthWeight: 1.0 },
        { key: 'dutyTitle', label: 'المداومة', widthWeight: 1.4 },
        { key: 'studentName', label: 'الطالب', widthWeight: 1.5 },
        { key: 'reason', label: 'سبب الاعتذار', widthWeight: 1.8 },
        { key: 'statusAr', label: 'الحالة', widthWeight: 1.0 },
        { key: 'adminNote', label: 'ملاحظة الإدارة', widthWeight: 1.3 },
      ],
      rows: rows.map((r) => ({
        dutyDate: r.dutyDate,
        dutyTitle: r.dutyTitle,
        studentName: r.studentName,
        reason: r.reason,
        statusAr: EXCUSE_LABELS[r.status] || r.status,
        adminNote: r.adminNote || '—',
      })),
      summary: [
        { label: 'إجمالي الأعذار', value: rows.length },
        { label: 'المقبولة', value: approvedCount },
        { label: 'قيد المراجعة', value: pendingCount },
      ],
    };
  }

  if (type === 'confirmations') {
    const conds = [eq(dutyConfirmations.status, 'confirmed'), ...dutyDateConds];
    if (studentId) conds.push(eq(dutyConfirmations.studentId, studentId));

    const rows = await db
      .select({
        dutyDate: duties.dutyDate,
        dutyTitle: duties.title,
        startTime: duties.startTime,
        endTime: duties.endTime,
        studentName: students.fullName,
        universityId: students.universityId,
        faculty: students.faculty,
        confirmedAt: dutyConfirmations.confirmedAt,
      })
      .from(dutyConfirmations)
      .innerJoin(duties, eq(dutyConfirmations.dutyId, duties.id))
      .innerJoin(students, eq(dutyConfirmations.studentId, students.id))
      .where(and(...conds))
      .orderBy(desc(duties.dutyDate), students.fullName);

    return {
      ...base,
      columns: [
        { key: 'dutyDate', label: 'التاريخ', widthWeight: 1.0 },
        { key: 'dutyTitle', label: 'المداومة', widthWeight: 1.5 },
        { key: 'timeRange', label: 'التوقيت', widthWeight: 1.1 },
        { key: 'studentName', label: 'اسم الطالب', widthWeight: 1.6 },
        { key: 'universityId', label: 'الرقم الجامعي', widthWeight: 1.1 },
        { key: 'confirmedAtAr', label: 'وقت التأكيد', widthWeight: 1.3 },
      ],
      rows: rows.map((r) => ({
        dutyDate: r.dutyDate,
        dutyTitle: r.dutyTitle,
        timeRange: `${r.startTime} - ${r.endTime}`,
        studentName: r.studentName,
        universityId: r.universityId,
        confirmedAtAr: formatDateTimeAr(r.confirmedAt),
      })),
      summary: [{ label: 'إجمالي التأكيدات', value: rows.length }],
    };
  }

  if (type === 'unconfirmed') {
    const conds = [ne(duties.status, 'cancelled'), ...dutyDateConds];
    if (studentId) conds.push(eq(dutyAssignments.studentId, studentId));

    const allAssigned = await db
      .select({
        dutyDate: duties.dutyDate,
        weekdayAr: duties.weekdayAr,
        dutyTitle: duties.title,
        startTime: duties.startTime,
        endTime: duties.endTime,
        studentName: students.fullName,
        universityId: students.universityId,
        faculty: students.faculty,
        confirmStatus: dutyConfirmations.status,
      })
      .from(dutyAssignments)
      .innerJoin(duties, eq(dutyAssignments.dutyId, duties.id))
      .innerJoin(students, eq(dutyAssignments.studentId, students.id))
      .leftJoin(
        dutyConfirmations,
        and(
          eq(dutyConfirmations.dutyId, dutyAssignments.dutyId),
          eq(dutyConfirmations.studentId, dutyAssignments.studentId)
        )
      )
      .where(and(...conds))
      .orderBy(duties.dutyDate, duties.startTime);

    const pendingRows = allAssigned.filter(
      (r) => !r.confirmStatus || r.confirmStatus === 'pending'
    );

    return {
      ...base,
      columns: [
        { key: 'dutyDate', label: 'التاريخ', widthWeight: 1.0 },
        { key: 'weekdayAr', label: 'اليوم', widthWeight: 0.9 },
        { key: 'dutyTitle', label: 'المداومة', widthWeight: 1.5 },
        { key: 'timeRange', label: 'الوقت', widthWeight: 1.1 },
        { key: 'studentName', label: 'الطالب', widthWeight: 1.6 },
        { key: 'universityId', label: 'الرقم الجامعي', widthWeight: 1.1 },
        { key: 'faculty', label: 'الكلية', widthWeight: 1.3 },
      ],
      rows: pendingRows.map((r) => ({
        dutyDate: r.dutyDate,
        weekdayAr: r.weekdayAr,
        dutyTitle: r.dutyTitle,
        timeRange: `${r.startTime} - ${r.endTime}`,
        studentName: r.studentName,
        universityId: r.universityId,
        faculty: r.faculty,
      })),
      summary: [
        { label: 'غير المؤكدين', value: pendingRows.length },
        { label: 'إجمالي التكليفات في الفترة', value: allAssigned.length },
      ],
    };
  }

  if (type === 'student_history') {
    const conds = [...dutyDateConds];
    if (studentId) conds.push(eq(dutyAssignments.studentId, studentId));

    const rows = await db
      .select({
        studentName: students.fullName,
        universityId: students.universityId,
        dutyDate: duties.dutyDate,
        dutyTitle: duties.title,
        timeRangeStart: duties.startTime,
        timeRangeEnd: duties.endTime,
        dutyStatus: duties.status,
        confirmStatus: dutyConfirmations.status,
        attendanceStatus: attendance.status,
      })
      .from(dutyAssignments)
      .innerJoin(duties, eq(dutyAssignments.dutyId, duties.id))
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
      .where(conds.length > 0 ? and(...conds) : undefined)
      .orderBy(desc(duties.dutyDate), students.fullName);

    const presentCnt = rows.filter((r) => r.attendanceStatus === 'present').length;
    const absentCnt = rows.filter((r) => r.attendanceStatus === 'absent').length;

    return {
      ...base,
      columns: [
        { key: 'studentName', label: 'الطالب', widthWeight: 1.5 },
        { key: 'universityId', label: 'الرقم الجامعي', widthWeight: 1.0 },
        { key: 'dutyDate', label: 'التاريخ', widthWeight: 1.0 },
        { key: 'dutyTitle', label: 'المداومة', widthWeight: 1.5 },
        { key: 'confirmAr', label: 'التأكيد', widthWeight: 1.1 },
        { key: 'attendanceAr', label: 'الحضور الفعلي', widthWeight: 1.1 },
      ],
      rows: rows.map((r) => ({
        studentName: r.studentName,
        universityId: r.universityId,
        dutyDate: r.dutyDate,
        dutyTitle: r.dutyTitle,
        confirmAr: CONFIRM_LABELS[r.confirmStatus || 'pending'] || 'بانتظار التأكيد',
        attendanceAr: r.attendanceStatus
          ? ATTENDANCE_LABELS[r.attendanceStatus] || r.attendanceStatus
          : r.dutyStatus === 'cancelled'
          ? 'ملغاة'
          : 'غير مسجل',
      })),
      summary: [
        { label: 'إجمالي المداومات', value: rows.length },
        { label: 'حضور', value: presentCnt },
        { label: 'غياب', value: absentCnt },
      ],
    };
  }

  if (type === 'duties_by_date') {
    const dutyRows = await db
      .select()
      .from(duties)
      .where(dutyDateConds.length > 0 ? and(...dutyDateConds) : undefined)
      .orderBy(desc(duties.dutyDate), duties.startTime);

    const dutyIds = dutyRows.map((d) => d.id);
    const assignRows =
      dutyIds.length > 0
        ? await db
            .select({ dutyId: dutyAssignments.dutyId })
            .from(dutyAssignments)
            .where(inArray(dutyAssignments.dutyId, dutyIds))
        : [];
    const confirmRows =
      dutyIds.length > 0
        ? await db
            .select({ dutyId: dutyConfirmations.dutyId, status: dutyConfirmations.status })
            .from(dutyConfirmations)
            .where(inArray(dutyConfirmations.dutyId, dutyIds))
        : [];
    const attendRows =
      dutyIds.length > 0
        ? await db
            .select({ dutyId: attendance.dutyId, status: attendance.status })
            .from(attendance)
            .where(inArray(attendance.dutyId, dutyIds))
        : [];

    return {
      ...base,
      columns: [
        { key: 'dutyDate', label: 'التاريخ', widthWeight: 1.0 },
        { key: 'weekdayAr', label: 'اليوم', widthWeight: 0.9 },
        { key: 'title', label: 'عنوان المداومة', widthWeight: 1.6 },
        { key: 'timeRange', label: 'الوقت', widthWeight: 1.1 },
        { key: 'assignedCount', label: 'المكلفون', widthWeight: 0.8 },
        { key: 'confirmedCount', label: 'المؤكدون', widthWeight: 0.8 },
        { key: 'presentCount', label: 'الحضور', widthWeight: 0.8 },
        { key: 'statusAr', label: 'الحالة', widthWeight: 0.9 },
      ],
      rows: dutyRows.map((d) => ({
        dutyDate: d.dutyDate,
        weekdayAr: d.weekdayAr,
        title: d.title,
        timeRange: `${d.startTime} - ${d.endTime}`,
        assignedCount: assignRows.filter((a) => a.dutyId === d.id).length,
        confirmedCount: confirmRows.filter((c) => c.dutyId === d.id && c.status === 'confirmed')
          .length,
        presentCount: attendRows.filter((a) => a.dutyId === d.id && a.status === 'present').length,
        statusAr: DUTY_STATUS_LABELS[d.status] || d.status,
      })),
      summary: [
        { label: 'عدد المداومات', value: dutyRows.length },
        {
          label: 'المداومات النشطة',
          value: dutyRows.filter((d) => d.status !== 'cancelled').length,
        },
      ],
    };
  }

  if (type === 'swaps') {
    const conds = [...dutyDateConds];
    if (studentId) {
      conds.push(eq(dutySwapRequests.requesterStudentId, studentId));
    }

    const rows = await db
      .select({
        id: dutySwapRequests.id,
        dutyDate: duties.dutyDate,
        dutyTitle: duties.title,
        requesterStudentId: dutySwapRequests.requesterStudentId,
        substituteStudentId: dutySwapRequests.substituteStudentId,
        reason: dutySwapRequests.reason,
        status: dutySwapRequests.status,
        requestedAt: dutySwapRequests.requestedAt,
      })
      .from(dutySwapRequests)
      .innerJoin(duties, eq(dutySwapRequests.dutyId, duties.id))
      .where(conds.length > 0 ? and(...conds) : undefined)
      .orderBy(desc(dutySwapRequests.requestedAt));

    const studentIds = Array.from(
      new Set(rows.flatMap((r) => [r.requesterStudentId, r.substituteStudentId]))
    );
    const stRows =
      studentIds.length > 0
        ? await db
            .select({ id: students.id, fullName: students.fullName })
            .from(students)
            .where(inArray(students.id, studentIds))
        : [];
    const stMap = new Map(stRows.map((s) => [s.id, s.fullName]));

    return {
      ...base,
      columns: [
        { key: 'dutyDate', label: 'تاريخ المداومة', widthWeight: 1.0 },
        { key: 'dutyTitle', label: 'المداومة', widthWeight: 1.4 },
        { key: 'requesterName', label: 'الطالب الأصلي', widthWeight: 1.4 },
        { key: 'substituteName', label: 'الطالب البديل', widthWeight: 1.4 },
        { key: 'reason', label: 'السبب', widthWeight: 1.5 },
        { key: 'statusAr', label: 'الحالة', widthWeight: 1.0 },
      ],
      rows: rows.map((r) => ({
        dutyDate: r.dutyDate,
        dutyTitle: r.dutyTitle,
        requesterName: stMap.get(r.requesterStudentId) || 'طالب',
        substituteName: stMap.get(r.substituteStudentId) || 'طالب',
        reason: r.reason,
        statusAr: SWAP_LABELS[r.status] || r.status,
      })),
      summary: [
        { label: 'إجمالي الطلبات', value: rows.length },
        { label: 'المقبولة', value: rows.filter((r) => r.status === 'approved').length },
      ],
    };
  }

  if (type === 'audit_summary') {
    const conds = [];
    if (from) conds.push(gte(auditLogs.createdAt, new Date(`${from}T00:00:00.000Z`)));
    if (to) conds.push(lte(auditLogs.createdAt, new Date(`${to}T23:59:59.999Z`)));

    const rows = await db
      .select()
      .from(auditLogs)
      .where(conds.length > 0 ? and(...conds) : undefined)
      .orderBy(desc(auditLogs.createdAt))
      .limit(200);

    return {
      ...base,
      columns: [
        { key: 'createdAtAr', label: 'التاريخ والوقت', widthWeight: 1.2 },
        { key: 'actorName', label: 'المنفّذ', widthWeight: 1.4 },
        { key: 'actionAr', label: 'نوع العملية', widthWeight: 1.6 },
        { key: 'entityType', label: 'الكيان', widthWeight: 1.0 },
        { key: 'entityId', label: 'المعرف', widthWeight: 0.8 },
      ],
      rows: rows.map((r) => ({
        createdAtAr: formatDateTimeAr(r.createdAt),
        actorName: r.actorName,
        actionAr: AUDIT_ACTION_AR[r.actionType] || r.actionType,
        entityType: r.entityType,
        entityId: r.entityId,
      })),
      summary: [{ label: 'إجمالي العمليات المعروضة', value: rows.length }],
    };
  }

  // overall_statistics
  const [totalStudentsRow] = await db.select({ value: count() }).from(students);
  const [activeStudentsRow] = await db
    .select({ value: count() })
    .from(students)
    .where(eq(students.isActive, true));
  const [adminsRow] = await db
    .select({ value: count() })
    .from(administrators)
    .where(eq(administrators.isActive, true));
  const [dutiesRow] = await db
    .select({ value: count() })
    .from(duties)
    .where(dutyDateConds.length > 0 ? and(...dutyDateConds) : undefined);
  const [confirmedRow] = await db
    .select({ value: count() })
    .from(dutyConfirmations)
    .innerJoin(duties, eq(dutyConfirmations.dutyId, duties.id))
    .where(and(eq(dutyConfirmations.status, 'confirmed'), ...dutyDateConds));
  const [presentRow] = await db
    .select({ value: count() })
    .from(attendance)
    .innerJoin(duties, eq(attendance.dutyId, duties.id))
    .where(and(eq(attendance.status, 'present'), ...dutyDateConds));
  const [absentRow] = await db
    .select({ value: count() })
    .from(attendance)
    .innerJoin(duties, eq(attendance.dutyId, duties.id))
    .where(and(eq(attendance.status, 'absent'), ...dutyDateConds));
  const [lateRow] = await db
    .select({ value: count() })
    .from(attendance)
    .innerJoin(duties, eq(attendance.dutyId, duties.id))
    .where(and(eq(attendance.status, 'late'), ...dutyDateConds));
  const [excusesRow] = await db.select({ value: count() }).from(excuses);
  const [swapsRow] = await db.select({ value: count() }).from(dutySwapRequests);
  const [announcementsRow] = await db.select({ value: count() }).from(announcements);
  const [notificationsRow] = await db.select({ value: count() }).from(notifications);

  const metricRows = [
    { metric: 'إجمالي الطلبة المسجلين', count: Number(totalStudentsRow?.value || 0), category: 'العضوية' },
    { metric: 'الطلبة النشطون', count: Number(activeStudentsRow?.value || 0), category: 'العضوية' },
    { metric: 'المسؤولون النشطون', count: Number(adminsRow?.value || 0), category: 'الإدارة' },
    { metric: 'المداومات في الفترة المحددة', count: Number(dutiesRow?.value || 0), category: 'المداومة' },
    { metric: 'تأكيدات الحضور المسبقة', count: Number(confirmedRow?.value || 0), category: 'الالتزام' },
    { metric: 'حالات الحضور الفعلي', count: Number(presentRow?.value || 0), category: 'الحضور' },
    { metric: 'حالات الغياب الفعلي', count: Number(absentRow?.value || 0), category: 'الحضور' },
    { metric: 'حالات التأخر الفعلي', count: Number(lateRow?.value || 0), category: 'الحضور' },
    { metric: 'إجمالي طلبات الاعتذار', count: Number(excusesRow?.value || 0), category: 'الطلبات' },
    { metric: 'إجمالي طلبات التبديل', count: Number(swapsRow?.value || 0), category: 'الطلبات' },
    { metric: 'الإعلانات المنشورة', count: Number(announcementsRow?.value || 0), category: 'التواصل' },
    { metric: 'الإشعارات الصادرة', count: Number(notificationsRow?.value || 0), category: 'التواصل' },
  ];

  return {
    ...base,
    columns: [
      { key: 'category', label: 'المجال', widthWeight: 1.0 },
      { key: 'metric', label: 'المؤشر الإحصائي', widthWeight: 2.2 },
      { key: 'count', label: 'القيمة المسجلة', widthWeight: 1.0 },
    ],
    rows: metricRows,
    summary: [
      { label: 'الطلبة النشطون', value: Number(activeStudentsRow?.value || 0) },
      { label: 'المداومات', value: Number(dutiesRow?.value || 0) },
      { label: 'الحاضرون', value: Number(presentRow?.value || 0) },
    ],
  };
}

export async function getReportAnalytics(fromRaw?: string, toRaw?: string) {
  const from = sanitizeDateFilter(fromRaw);
  const to = sanitizeDateFilter(toRaw);
  const dutyDateConds = [];
  if (from) dutyDateConds.push(gte(duties.dutyDate, from));
  if (to) dutyDateConds.push(lte(duties.dutyDate, to));

  const attendRows = await db
    .select({
      status: attendance.status,
      dutyDate: duties.dutyDate,
    })
    .from(attendance)
    .innerJoin(duties, eq(attendance.dutyId, duties.id))
    .where(dutyDateConds.length > 0 ? and(...dutyDateConds) : undefined);

  const attendanceBreakdown = {
    present: attendRows.filter((r) => r.status === 'present').length,
    absent: attendRows.filter((r) => r.status === 'absent').length,
    late: attendRows.filter((r) => r.status === 'late').length,
    excused: attendRows.filter((r) => r.status === 'excused').length,
  };

  const confirmRows = await db
    .select({ status: dutyConfirmations.status })
    .from(dutyConfirmations)
    .innerJoin(duties, eq(dutyConfirmations.dutyId, duties.id))
    .where(dutyDateConds.length > 0 ? and(...dutyDateConds) : undefined);

  const confirmationsBreakdown = {
    confirmed: confirmRows.filter((r) => r.status === 'confirmed').length,
    pending: confirmRows.filter((r) => r.status === 'pending').length,
    excused: confirmRows.filter((r) => r.status === 'excused').length,
  };

  const studentFaculties = await db
    .select({ faculty: students.faculty })
    .from(students)
    .where(eq(students.isActive, true));

  const facultyCounts = new Map<string, number>();
  for (const row of studentFaculties) {
    const key = row.faculty.trim() || 'غير محدد';
    facultyCounts.set(key, (facultyCounts.get(key) || 0) + 1);
  }
  const facultyBreakdown = Array.from(facultyCounts.entries())
    .map(([label, total]) => ({ label, count: total }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const dutyList = await db
    .select({ id: duties.id, dutyDate: duties.dutyDate })
    .from(duties)
    .where(dutyDateConds.length > 0 ? and(...dutyDateConds) : undefined)
    .orderBy(duties.dutyDate);

  const trendMap = new Map<string, { duties: number; present: number; absent: number }>();
  for (const d of dutyList) {
    const entry = trendMap.get(d.dutyDate) || { duties: 0, present: 0, absent: 0 };
    entry.duties += 1;
    trendMap.set(d.dutyDate, entry);
  }
  for (const a of attendRows) {
    const entry = trendMap.get(a.dutyDate) || { duties: 0, present: 0, absent: 0 };
    if (a.status === 'present') entry.present += 1;
    if (a.status === 'absent') entry.absent += 1;
    trendMap.set(a.dutyDate, entry);
  }

  const dailyTrend = Array.from(trendMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-10)
    .map(([date, stats]) => ({ date, ...stats }));

  return {
    attendanceBreakdown,
    confirmationsBreakdown,
    facultyBreakdown,
    dailyTrend,
  };
}
