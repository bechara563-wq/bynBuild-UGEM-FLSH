export interface TutorialBeat {
  id: string;
  atProgress: number; // 0..1 within scene
  caption: string;
  highlightLabel?: string;
}

export interface TutorialScene {
  id: number;
  slug: string;
  chapterLabel: string;
  title: string;
  subtitle: string;
  durationMs: number;
  voiceover: string;
  beats: TutorialBeat[];
}

export const TUTORIAL_SCENES: TutorialScene[] = [
  {
    id: 1,
    slug: 'welcome',
    chapterLabel: 'الترحيب',
    title: 'مرحباً بك في نظام المداومات U.G.E.M.',
    subtitle: 'نظم مداومتك، وتابع نشاطك الطلابي بسهولة',
    durationMs: 7500,
    voiceover:
      'مرحباً بك في نظام المداومات التابع للاتحاد العام للطلبة الموريتانيين. من هنا تنظم مداومتك الجامعية، وتتابع نشاطك الطلابي بكل سهولة ووضوح.',
    beats: [
      {
        id: 'logo',
        atProgress: 0,
        caption: 'الاتحاد العام للطلبة الموريتانيين U.G.E.M يرحب بك في بوابة المداومات.',
        highlightLabel: 'الشعار الرسمي للاتحاد',
      },
      {
        id: 'character',
        atProgress: 0.35,
        caption: 'دليلك التفاعلي السريع للتسجيل وإضافة المداومات ومتابعة التنبيهات.',
        highlightLabel: 'رفيقك الجامعي',
      },
      {
        id: 'tagline',
        atProgress: 0.68,
        caption: 'نظم مداومتك، وتابع نشاطك الطلابي بسهولة وفي ثوانٍ معدودة.',
        highlightLabel: 'واجهة النظام',
      },
    ],
  },
  {
    id: 2,
    slug: 'site-entry',
    chapterLabel: 'الدخول للموقع',
    title: 'كيف تبدأ؟',
    subtitle: 'افتح رابط النظام الرسمي وانتقل مباشرة إلى بوابة دخول الطلبة',
    durationMs: 8000,
    voiceover:
      'كيف تبدأ؟ افتح متصفحك على رابط موقع النظام المعتمد، ثم توجه مباشرة إلى زر تسجيل دخول الطالب، أو أنشئ حسابك الجديد إن كانت هذه زيارتك الأولى.',
    beats: [
      {
        id: 'browser',
        atProgress: 0,
        caption: 'افتح متصفح الإنترنت على الهاتف أو الحاسوب واكتب رابط النظام المعتمد.',
        highlightLabel: 'شريط العنوان',
      },
      {
        id: 'zoom',
        atProgress: 0.42,
        caption: 'تظهر لك الواجهة الرسمية للاتحاد العام للطلبة الموريتانيين.',
        highlightLabel: 'الصفحة الرئيسية',
      },
      {
        id: 'portal',
        atProgress: 0.72,
        caption: 'اضغط على بوابة «تسجيل دخول الطالب» للانتقال إلى صفحة الدخول.',
        highlightLabel: 'بوابة دخول الطالب',
      },
    ],
  },
  {
    id: 3,
    slug: 'student-login',
    chapterLabel: 'تسجيل الدخول',
    title: 'كيف تدخل إلى حسابك؟',
    subtitle: 'دخول مباشر وآمن برقم الهاتف الموريتاني المسجل (+222)',
    durationMs: 8500,
    voiceover:
      'كيف تدخل إلى حسابك؟ في بوابة الطالب أدخل رقم هاتفك الموريتاني المكون من ثمانية أرقام بعد الرمز 222، ثم اضغط دخول برقم الهاتف لتنتقل فوراً إلى لوحتك.',
    beats: [
      {
        id: 'focus-phone',
        atProgress: 0,
        caption: 'حرّك المؤشر إلى خانة رقم الهاتف الموريتاني (+222) المسجل في حسابك.',
        highlightLabel: 'خانة رقم الهاتف',
      },
      {
        id: 'type-demo',
        atProgress: 0.32,
        caption: 'اكتب رقمك الموريتاني المكون من 8 أرقام (مثال توضيحي: 20000000) دون الحاجة لكلمة مرور.',
        highlightLabel: 'إدخال الرقم',
      },
      {
        id: 'submit-login',
        atProgress: 0.65,
        caption: 'اضغط على زر «دخول برقم الهاتف» للانتقال المباشر إلى لوحة تحكم الطالب.',
        highlightLabel: 'الانتقال للوحة الطالب',
      },
    ],
  },
  {
    id: 4,
    slug: 'dashboard-tour',
    chapterLabel: 'لوحة الطالب',
    title: 'تعرف على حسابك.',
    subtitle: 'كل أدواتك في شاشة واحدة منظمة وسهلة الوصول',
    durationMs: 9500,
    voiceover:
      'تعرّف على حسابك. من لوحة الطالب تتابع مداوماتك المسجلة والمكلف بها، وتطلع على ملفك الشخصي وكلية الآداب والعلوم الإنسانية، وسجل الإشعارات، وبطاقتك الطلابية الرقمية.',
    beats: [
      {
        id: 'duties',
        atProgress: 0,
        caption: 'أولاً: قسم المداومات لإضافة مداومتك الذاتية أو تأكيد المناوبات المسندة إليك.',
        highlightLabel: 'المداومات',
      },
      {
        id: 'profile',
        atProgress: 0.28,
        caption: 'ثانياً: ملفك الشخصي ويظهر رقمك الجامعي وهاتفك والكلية المعتمدة تلقائياً.',
        highlightLabel: 'الملف الشخصي',
      },
      {
        id: 'notifications',
        atProgress: 0.54,
        caption: 'ثالثاً: جرس الإشعارات والتنبيهات لمتابعة التذكيرات وإعلانات الاتحاد.',
        highlightLabel: 'الإشعارات',
      },
      {
        id: 'card',
        atProgress: 0.78,
        caption: 'رابعاً: بطاقتك الطلابية الرقمية مع رمز التحقق السريع QR وخيار الطباعة PDF.',
        highlightLabel: 'البطاقة الطلابية',
      },
    ],
  },
  {
    id: 5,
    slug: 'add-duty',
    chapterLabel: 'إضافة مداومة',
    title: 'كيف تضيف مداومتك؟',
    subtitle: 'اختيار اليوم والفترة الزمنية والتحقق التلقائي من المقاعد والتعارضات',
    durationMs: 11000,
    voiceover:
      'كيف تضيف مداومتك؟ اضغط على إضافة مداومة، اختر اليوم والتوقيت المناسب من الفترات المتاحة مع التحقق التلقائي من عدم التعارض وتوفر المقاعد، ثم اضغط حفظ واعتماد لتُعتمد فوراً في جدولك.',
    beats: [
      {
        id: 'open-modal',
        atProgress: 0,
        caption: '1. اضغط على زر «إضافة مداومة» من أعلى لوحة الطالب أو قسم مداوماتي.',
        highlightLabel: 'فتح نافذة الإضافة',
      },
      {
        id: 'pick-day',
        atProgress: 0.2,
        caption: '2. يظهر التقويم لاختيار تاريخ المداومة واليوم الموافق له.',
        highlightLabel: 'اختيار اليوم',
      },
      {
        id: 'pick-shift',
        atProgress: 0.42,
        caption: '3. اختر الفترة المناسبة (مثل الصباحية 08:00 - 12:00) وتأكد من توفر المقعد ومنع التعارض.',
        highlightLabel: 'اختيار الساعة والفحص',
      },
      {
        id: 'save-confirm',
        atProgress: 0.65,
        caption: '4. اضغط «حفظ واعتماد المداومة» لتظهر رسالة النجاح التلقائي فوراً.',
        highlightLabel: 'اعتماد فوري',
      },
      {
        id: 'table-appear',
        atProgress: 0.84,
        caption: '5. تُدرج المداومة الجديدة مباشرة في جدول مداوماتي بحالة «مؤكدة».',
        highlightLabel: 'الظهور في الجدول',
      },
    ],
  },
  {
    id: 6,
    slug: 'follow-up',
    chapterLabel: 'متابعة المداومة',
    title: 'تابع مداومتك بسهولة.',
    subtitle: 'معاينة الحالة وتفاصيل الموعد وتنبيهات التذكير التلقائية',
    durationMs: 9000,
    voiceover:
      'تابع مداومتك بسهولة. من جدول المداومات تستطيع معاينة تفاصيل كل موعد وحالته، وتصلك تنبيهات تذكيرية قبل الموعد بأربع وعشرين ساعة، وساعة واحدة، وخمس عشرة دقيقة.',
    beats: [
      {
        id: 'select-duty',
        atProgress: 0,
        caption: 'اضغط على أي مداومة في الجدول أو التقويم لإبراز تفاصيل اليوم والساعة والسعة.',
        highlightLabel: 'تفاصيل الموعد',
      },
      {
        id: 'alerts',
        atProgress: 0.36,
        caption: 'فعّل الإشعارات لتصلك تذكيرات تلقائية قبل المداومة بـ 24 ساعة و1 ساعة و15 دقيقة.',
        highlightLabel: 'التنبيهات والتذكيرات',
      },
      {
        id: 'statuses',
        atProgress: 0.7,
        caption: 'تابع حالة المداومة بوضوح: مؤكدة باللون الأخضر، أو بانتظار التأكيد، أو ملغاة.',
        highlightLabel: 'معرفة حالة المداومة',
      },
    ],
  },
  {
    id: 7,
    slug: 'finale',
    chapterLabel: 'النهاية',
    title: 'أنت الآن جاهز!',
    subtitle: 'معاً من أجل جامعة أفضل',
    durationMs: 6500,
    voiceover:
      'أنت الآن جاهز لاستخدام نظام المداومات للاتحاد العام للطلبة الموريتانيين. معاً من أجل جامعة أفضل. ابدأ استخدام النظام الآن.',
    beats: [
      {
        id: 'ready',
        atProgress: 0,
        caption: 'أتممت بنجاح جميع خطوات استخدام نظام المداومات U.G.E.M.',
        highlightLabel: 'جاهز للانطلاق',
      },
      {
        id: 'motto',
        atProgress: 0.45,
        caption: 'معاً من أجل جامعة أفضل — يمكنك الآن البدء مباشرة أو إعادة مشاهدة الشرح في أي وقت.',
        highlightLabel: 'معاً من أجل جامعة أفضل',
      },
    ],
  },
];

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

export function getLivePortalDisplayUrl(): string {
  if (typeof window !== 'undefined' && window.location?.host) {
    return `${window.location.protocol}//${window.location.host}`;
  }
  return 'https://ais-pre-upn3rbu3kkn2geswncodco-577046001771.europe-west2.run.app';
}
