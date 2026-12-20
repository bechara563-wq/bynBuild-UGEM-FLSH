export type ThemeMode = 'light' | 'dark';

export type UserRole = 'super_admin' | 'admin' | 'student';

export type ConfirmationStatus = 'pending' | 'confirmed' | 'excused';

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export type SwapStatus = 'under_review' | 'approved' | 'rejected';

export type ArabicWeekday =
  | 'السبت'
  | 'الأحد'
  | 'الاثنين'
  | 'الثلاثاء'
  | 'الأربعاء'
  | 'الخميس'
  | 'الجمعة';

export interface StudentRegistrationInput {
  fullName: string;
  phone: string;
  universityId: string;
  faculty: string;
  major: string;
  academicLevel: string;
}

export interface StudentRecord {
  id: number;
  profileId?: number;
  fullName: string;
  phone: string;
  universityId: string;
  faculty: string;
  major: string;
  academicLevel: string;
  isActive: boolean;
  registeredAt: string;
}

export interface AdminUserProfile {
  adminId: number;
  profileId: number;
  email: string;
  fullName: string;
  titleAr: string;
  isSuperAdmin: boolean;
  permissions: string[];
}

export interface PermissionCatalogItem {
  id: number;
  code: string;
  nameAr: string;
  category: string;
}

export interface AdministratorItem {
  id: number;
  email: string;
  fullName: string;
  titleAr: string;
  isSuperAdmin: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  permissions: string[];
}

export interface MediaAssetStatus {
  path: string;
  label: string;
  available: boolean;
  checked: boolean;
}

export interface DashboardStatItem {
  id: string;
  label: string;
  value: number | string;
  subtitle: string;
  tone: 'green' | 'gold' | 'neutral' | 'crimson';
}

export interface StudentSelfDutyItem {
  id: number;
  studentId: number;
  date: string;
  weekdayAr: string;
  startTime: string;
  endTime: string;
  status: 'confirmed' | 'cancelled';
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  slotRegisteredCount?: number;
  maxCapacity?: number;
}

export interface AdminSelfDutyItem extends StudentSelfDutyItem {
  studentName: string;
  universityId: string;
  phone: string;
  faculty: string;
  major: string;
}

export interface DutySlotSummary {
  key: string;
  date: string;
  weekdayAr: string;
  startTime: string;
  endTime: string;
  count: number;
  capacity: number;
  students: Array<{
    dutyId: number;
    studentId: number;
    fullName: string;
    universityId: string;
  }>;
}
