import type { StudentRegistrationInput } from '../types';

export function normalizeMauritanianPhone(raw: string): string {
  const digitsOnly = raw.replace(/\D/g, '');
  if (digitsOnly.startsWith('222') && digitsOnly.length === 11) {
    return digitsOnly.slice(3);
  }
  return digitsOnly;
}

export function formatMauritanianPhone(localDigits: string): string {
  const clean = normalizeMauritanianPhone(localDigits);
  if (clean.length !== 8) {
    return `+222 ${clean}`;
  }
  return `+222 ${clean.slice(0, 2)} ${clean.slice(2, 4)} ${clean.slice(4, 6)} ${clean.slice(6, 8)}`;
}

export function validateMauritanianPhone(localDigits: string): string | null {
  const clean = normalizeMauritanianPhone(localDigits);
  if (!clean) {
    return 'يرجى إدخال رقم الهاتف الموريتاني.';
  }
  if (!/^[234]\d{7}$/.test(clean)) {
    return 'رقم الهاتف الموريتاني يجب أن يتكون من 8 أرقام تبدأ بـ 2 أو 3 أو 4 بعد المفتاح +222.';
  }
  return null;
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'يرجى إدخال البريد الإلكتروني.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'صيغة البريد الإلكتروني غير صحيحة.';
  }
  return null;
}

export function validateStudentRegistration(
  input: StudentRegistrationInput
): Partial<Record<keyof StudentRegistrationInput, string>> {
  const errors: Partial<Record<keyof StudentRegistrationInput, string>> = {};

  if (!input.fullName.trim() || input.fullName.trim().length < 4) {
    errors.fullName = 'يرجى كتابة الاسم الكامل للطالب (4 أحرف على الأقل).';
  }

  const phoneError = validateMauritanianPhone(input.phone);
  if (phoneError) {
    errors.phone = phoneError;
  }

  if (!input.universityId.trim() || input.universityId.trim().length < 3) {
    errors.universityId = 'يرجى إدخال الرقم الجامعي بشكل صحيح.';
  }

  if (!input.major.trim()) {
    errors.major = 'يرجى كتابة اسم التخصص.';
  }

  if (!input.academicLevel.trim()) {
    errors.academicLevel = 'يرجى كتابة المستوى الدراسي.';
  }

  return errors;
}
