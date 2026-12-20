import type { ArabicWeekday, MediaAssetStatus } from '../types';

export const FIXED_STUDENT_FACULTY = 'كلية الآداب والعلوم الإنسانية' as const;

export const UGEM_BRAND = {
  shortName: 'U.G.E.M',
  fullNameAr: 'الاتحاد العام للطلبة الموريتانيين',
  systemTitle: 'U.G.E.M – نظام إدارة المداومة',
  initialSuperAdminEmail: 'benlehbib1@gmail.com',
  officialLogoPath: '/assets/aistudio/image_8c77bc58.png',
  heroImagePath: '/assets/aistudio/IMG_20261209_190115_879df150.jpg',
} as const;

export const ARABIC_WEEKDAYS: ArabicWeekday[] = [
  'السبت',
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
];

export const EXPECTED_REFERENCE_ASSETS: Array<Pick<MediaAssetStatus, 'path' | 'label'>> = [
  {
    path: UGEM_BRAND.officialLogoPath,
    label: 'الشعار الرسمي المتحرك للاتحاد العام للطلبة الموريتانيين',
  },
  {
    path: UGEM_BRAND.heroImagePath,
    label: 'صورة الواجهة الرسمية المرفقة للاتحاد والطلبة الموريتانيين',
  },
];
